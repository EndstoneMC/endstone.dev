import { createOpenAPI } from 'fumadocs-openapi/server';
import { z } from 'zod';
import { checked, getPluginUrl, type Plugin, plugins } from './index';
import {
  entrySchema,
  fileSchema,
  languageSchema,
  pluginStatusSchema,
  serverNameSchema,
  storedVersionSchema,
} from './schema';
import { siteUrl } from '../shared';

const registry = z.registry<{ id: string }>();
fileSchema.register(registry, { id: 'File' });

const endstone = z
  .array(z.string())
  .nullable()
  .describe('The Endstone versions that load it, newest first. Null when not known');
const checkedSchema = z.iso.datetime().describe('When PyPI and GitHub were last read');
const { id, name, description, categories } = entrySchema.shape;

const summarySchema = z
  .object({
    id,
    slug: z.string().describe('The name in the addresses'),
    name,
    description,
    categories,
    authors: z.array(z.string()).describe('As the plugin names them, else the repository owner'),
    claimed: z.boolean().describe('Whether its author has claimed the entry'),
    repository: z.url(),
    license: z.string().nullable().describe('An SPDX identifier'),
    stars: z.int().describe('On GitHub'),
    status: pluginStatusSchema,
    languages: z.array(languageSchema),
    systems: z.array(z.enum(['linux', 'windows'])),
    version: z.string().describe('The newest version'),
    published: z.iso.datetime(),
    endstone,
    page: z.url(),
    api: z.url().describe('The address of the full plugin'),
  })
  .register(registry, { id: 'PluginSummary' });

const pluginListSchema = z
  .object({ checked: checkedSchema, plugins: z.array(summarySchema) })
  .register(registry, { id: 'PluginList' });

const versionSchema = z
  .object({ ...storedVersionSchema.shape, endstone })
  .register(registry, { id: 'Version' });

const pluginSchema = summarySchema
  .extend({
    checked: checkedSchema,
    plugin: serverNameSchema,
    versions: z.array(versionSchema).describe('Newest first'),
  })
  .register(registry, { id: 'Plugin' });

const answerOf = (plugin: Plugin) => ({
  ...plugin,
  claimed: plugin.owner !== undefined,
  repository: `https://github.com/${plugin.repository}`,
  version: plugin.latest.version,
  published: plugin.latest.published,
  endstone: plugin.latest.endstone,
  page: `${siteUrl}${getPluginUrl(plugin.slug)}/`,
  api: `${siteUrl}/api/v1/plugins/${plugin.slug}`,
});

export const getPluginList = () =>
  pluginListSchema.parse({ checked, plugins: plugins.map(answerOf) });

export const getPlugin = (name: string) =>
  pluginSchema.parse(answerOf(plugins.find(({ slug }) => slug === name)!));

const list = getPluginList();
const example = getPlugin(list.plugins[0].slug);

const { schemas } = z.toJSONSchema(registry, {
  uri: (id) => `#/components/schemas/${id}`,
  override({ jsonSchema }) {
    delete jsonSchema.additionalProperties;
    if (jsonSchema.format) delete jsonSchema.pattern;
    if (jsonSchema.maximum === Number.MAX_SAFE_INTEGER) delete jsonSchema.maximum;
    if (jsonSchema.minimum === Number.MIN_SAFE_INTEGER) delete jsonSchema.minimum;
  },
});
for (const schema of Object.values(schemas)) {
  delete schema.$id;
  delete schema.$schema;
}

const answer = (name: string, description: string, value: object) => ({
  description,
  content: { 'application/json': { schema: { $ref: `#/components/schemas/${name}` }, example: value } },
});

export const openapiDocument = {
  openapi: '3.1.1',
  info: {
    title: 'Plugin API',
    version: '1',
    description: `Read which plugins exist for Endstone, which Endstone versions load them and where their files are.
The data is a set of static files, renewed about every 3 days. No key is needed.

To install a plugin:

1. Pick the newest version whose \`endstone\` holds the major and minor version of the server, such as \`0.11\`. \`requiresEndstone\` can ask for a later patch of it, such as \`>=0.11.18\`. When \`endstone\` is null, the plugin does not say what it works with.
2. Pick the file for the system. \`any\` in \`os\` runs on both. For a wheel, \`tag\` starts with the Python version: \`py3\` and \`py2.py3\` are every Python 3, \`cp312\` only 3.12, \`cp312-abi3\` 3.12 or later.
3. Install the plugins in \`depends\` the same way.
4. Download \`url\` and compare the file with \`sha256\`.
5. Stop the server and delete the old file of the plugin from \`plugins/\`.
6. Save the file as \`plugins/<filename>\` and start the server. A server installs the Python packages of a plugin from PyPI when it starts.

Keep \`id\` to find a plugin again, because its name can change. New fields can appear in version 1 at any time.

The [OpenAPI file](/api/v1/openapi.json) describes the same.`,
  },
  servers: [{ url: siteUrl }],
  paths: {
    '/api/v1/plugins': {
      get: {
        operationId: 'listPlugins',
        summary: 'List all plugins',
        responses: {
          200: answer('PluginList', 'Every plugin with its newest version', {
            ...list,
            plugins: list.plugins.slice(0, 1),
          }),
        },
      },
    },
    '/api/v1/plugins/{name}': {
      get: {
        operationId: 'getPlugin',
        summary: 'Get one plugin',
        parameters: [
          {
            name: 'name',
            in: 'path',
            required: true,
            description: 'The `slug` of the plugin',
            schema: { type: 'string' },
            example: example.slug,
          },
        ],
        responses: {
          200: answer('Plugin', 'The plugin with its versions and files', {
            ...example,
            versions: example.versions
              .slice(0, 1)
              .map((version) => ({ ...version, files: version.files.slice(0, 2) })),
          }),
          404: { description: 'No plugin has this name' },
        },
      },
    },
  },
  components: { schemas },
};

export const openapi = createOpenAPI({
  input: { api: () => openapiDocument as never },
});

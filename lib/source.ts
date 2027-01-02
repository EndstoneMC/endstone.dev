import { type InferPageType, llms, loader } from 'fumadocs-core/source';
import { codeThemes, docsRoute } from './shared';
import { applyMdxPreset } from 'fumadocs-mdx/config';
import { defineCollections, defineDocs } from 'fumadocs-mdx/macro';
import remarkGithub from 'remark-github';
import { createApiSource } from './api-reference/source';
import type { Language } from './api-reference/types';
import { openapi } from './plugins/openapi';
import { metaSchema, pageSchema } from 'fumadocs-core/source/schema';
import { z } from 'zod';
import { type BlogAuthor, blogPageSchema } from './blog';
import { latestVersion, referenceVersions } from './version';

const mdxOptions = applyMdxPreset({
  remarkPlugins: [
    [remarkGithub, { repository: 'EndstoneMC/endstone', mentionStrong: false }],
  ],
  rehypeCodeOptions: { themes: codeThemes },
});

const docs = defineDocs({
  dir: 'content/docs',
  docs: {
    schema: pageSchema.extend({
      lastModified: z.coerce.date().optional(),
    }),
    mdxOptions,
  },
  meta: {
    schema: metaSchema,
  },
});

const blog = defineCollections({
  type: 'doc',
  dir: 'content/blog',
  schema: blogPageSchema.extend({
    description: z.string(),
    date: z.iso.date().or(z.date()),
    authors: z.array(z.string()).nonempty(),
  }),
  mdxOptions,
});

export const blogSource = loader(blog.toFumadocsSource(), { baseUrl: '/blog' });

export const blogAuthors: Record<string, BlogAuthor> = {
  vincent: { name: 'Vincent', url: 'https://github.com/wu-vincent' },
};

// See https://fumadocs.dev/docs/headless/source-api for more info
const loaderOptions = {
  baseUrl: docsRoute,
  pageTree: { generateFallback: false },
  plugins: [],
};

const references: Record<`${Language}-${string}`, Awaited<ReturnType<typeof createApiSource>>> = {};
for (const version of referenceVersions) {
  for (const lang of ['cpp', 'python'] as const) {
    references[`${lang}-${version}`] = await createApiSource({
      file: `content/generated/${lang}/${version}.json`,
      baseDir: `${lang}/${version}/reference`,
      baseSlugs: [version, 'reference', lang],
      lang,
    });
  }
}

export const source = loader(
  {
    docs: docs.toFumadocsSource(),
    cpp: await createApiSource({ file: 'content/generated/cpp/dev.json', baseDir: 'cpp/dev/reference', lang: 'cpp' }),
    python: await createApiSource({
      file: 'content/generated/python/dev.json',
      baseDir: 'python/dev/reference',
      lang: 'python',
    }),
    ...references,
    openapi: await openapi.staticSource({ baseDir: 'plugins', per: 'file' }),
  },
  loaderOptions,
);

export const guides = source.getPages().filter((page) => page.type === 'docs');

const llmsOptions = {
  renderPage: async (page: InferPageType<typeof source>) => {
    if (page.type === 'openapi') return JSON.stringify(page.data.getSchema().bundled, null, 2);
    return `# ${page.data.title} (${page.url})

${await page.data.getText('processed')}`;
  },
  // link to the files under `/llms.mdx`
  renderUrl: (item: { url: string }) => (/^\/.*\.(md|txt)$/.test(item.url) ? `/llms.mdx${item.url}` : item.url),
};

export const docsLlms = llms(source, llmsOptions);

// `/llms.txt` and `/llms-full.txt` leave out the development pages
const guideSource = docs.toFumadocsSource();
// the references of the other versions are left out
const released = {
  ...guideSource,
  files: guideSource.files.filter((file) => !/^(cpp|python)\/(?!v0\.11\/).+\//.test(file.path)),
};
export const releasedLlms = llms(
  loader(
    {
      docs: released,
      cpp: references[`cpp-${latestVersion}`],
      python: references[`python-${latestVersion}`],
    },
    loaderOptions,
  ),
  llmsOptions,
);

import { z } from 'zod';
import { categories, type Category } from './labels.ts';

const categorySchema = z.enum(Object.keys(categories) as [Category, ...Category[]]);

const repository = z
  .string()
  .regex(/^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/, 'must be a GitHub repository, as owner/name');

export const slugSchema = z
  .string()
  .max(40)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'must be lower-case letters, digits and single hyphens');

const common = {
  id: z.uuid().describe('Never changes, unlike the name'),
  name: z.string().trim().min(1).max(64),
  description: z.string().trim().min(10).max(255).describe('One sentence'),
  categories: z.array(categorySchema).min(1, 'choose one to three categories').max(3),
};

export const entrySchema = z
  .strictObject({
    ...common,
    repository: repository.describe('The GitHub repository, as owner/name'),
    package: z
      .string()
      .regex(/^endstone-[a-z0-9]+(-[a-z0-9]+)*$/)
      .optional()
      .describe('The PyPI project, when versions are published there'),
    owner: z.string().optional().describe('The GitHub account that claimed the entry'),
  });

export const languageSchema = z.enum(['python', 'cpp']);

export const fileSchema = z
  .strictObject({
    filename: z.string().describe('Keep this name, pip refuses a renamed wheel'),
    url: z.url(),
    size: z.int().describe('In bytes'),
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
    language: languageSchema,
    os: z.enum(['any', 'linux', 'windows']),
    tag: z
      .string()
      .nullable()
      .describe('The compatibility tag of a wheel, such as py3-none-any. Null for C++'),
  });

export const storedVersionSchema = z.strictObject({
  version: z.string(),
  published: z.iso.datetime(),
  url: z.url().describe('The page of the release'),
  apiVersion: z
    .string()
    .nullable()
    .describe('The Endstone API version the plugin states. Null when it states none'),
  requiresEndstone: z
    .string()
    .nullable()
    .describe('The Endstone releases its Python package asks for, as a PEP 440 specifier'),
  requiresPython: z.string().nullable().describe('A PEP 440 specifier'),
  depends: z
    .array(z.string())
    .nullable()
    .describe('Plugins that must be installed too, by plugin name. Null when not known'),
  files: z.array(fileSchema).min(1),
});

export const pluginStatusSchema = z
  .enum(['active', 'archived', 'unavailable'])
  .describe('Archived: the repository is read-only. Unavailable: it was not found');
export const serverNameSchema = z
  .string()
  .nullable()
  .describe('The name the server uses for the plugin. Null when not known');

export const recordSchema = z.strictObject({
  plugin: serverNameSchema,
  repositoryId: z.int(),
  repository,
  listedRepository: repository,
  status: pluginStatusSchema,
  stars: z.int(),
  license: z.string().nullable(),
  readme: z.url().nullable(),
  authors: z.array(z.string()),
  versions: z.array(storedVersionSchema.extend({ changed: z.iso.date().optional() })),
});

export const statusSchema = z.strictObject({
  checked: z.iso.datetime(),
  failed: z.record(z.string(), z.iso.datetime()),
});

export type Entry = z.infer<typeof entrySchema>;
export type PluginFile = z.infer<typeof fileSchema>;
export type StoredVersion = z.infer<typeof storedVersionSchema>;
export type Record = z.infer<typeof recordSchema>;
export type Status = z.infer<typeof statusSchema>;

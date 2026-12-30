import { type InferPageType, llms, loader } from 'fumadocs-core/source';
import { codeThemes, docsRoute } from './shared';
import { applyMdxPreset } from 'fumadocs-mdx/config';
import { defineCollections, defineDocs } from 'fumadocs-mdx/macro';
import remarkGithub from 'remark-github';
import { createApiSource } from './api-reference/source';
import { metaSchema, pageSchema } from 'fumadocs-core/source/schema';
import { z } from 'zod';
import { type BlogAuthor, blogPageSchema } from './blog';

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

const cppV011 = await createApiSource({
  file: 'content/generated/cpp/v0.11.json',
  baseDir: 'cpp/v0.11/reference',
  baseSlugs: ['v0.11', 'reference', 'cpp'],
  lang: 'cpp',
});
const pythonV011 = await createApiSource({
  file: 'content/generated/python/v0.11.json',
  baseDir: 'python/v0.11/reference',
  baseSlugs: ['v0.11', 'reference', 'python'],
  lang: 'python',
});

export const source = loader(
  {
    docs: docs.toFumadocsSource(),
    cpp: await createApiSource({ file: 'content/generated/cpp/dev.json', baseDir: 'cpp/dev/reference', lang: 'cpp' }),
    python: await createApiSource({
      file: 'content/generated/python/dev.json',
      baseDir: 'python/dev/reference',
      lang: 'python',
    }),
    cppV011,
    pythonV011,
  },
  loaderOptions,
);

export const guides = source.getPages().filter((page) => page.type === 'docs');

const llmsOptions = {
  renderPage: async (page: InferPageType<typeof source>) => {
    return `# ${page.data.title} (${page.url})

${await page.data.getText('processed')}`;
  },
  // link to the files under `/llms.mdx`
  renderUrl: (item: { url: string }) => (/^\/.*\.(md|txt)$/.test(item.url) ? `/llms.mdx${item.url}` : item.url),
};

export const docsLlms = llms(source, llmsOptions);

// `/llms.txt` and `/llms-full.txt` leave out the development pages
const guideSource = docs.toFumadocsSource();
// the other versions have only a link to their guides here
const released = {
  ...guideSource,
  files: guideSource.files.filter((file) => !/^(cpp|python)\/(?!v0\.11\/).+\//.test(file.path)),
};
export const releasedLlms = llms(loader({ docs: released, cppV011, pythonV011 }, loaderOptions), llmsOptions);

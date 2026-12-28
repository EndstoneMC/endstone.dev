import { type InferPageType, llms, loader } from 'fumadocs-core/source';
import { reference } from './reference';
import { docsRoute } from './shared';
import { applyMdxPreset } from 'fumadocs-mdx/config';
import { defineDocs } from 'fumadocs-mdx/macro';
import { gitChangelogSchema } from 'fumadocs-page-history/schema';
import remarkGithub from 'remark-github';
import { createApiSource } from './api-reference/source';
import { metaSchema, pageSchema } from 'fumadocs-core/source/schema';
import { z } from 'zod';

const docs = defineDocs({
  dir: 'content/docs',
  docs: {
    schema: pageSchema.extend({
      authors: gitChangelogSchema.shape.authors,
      comments: z.boolean().optional(),
      lastModified: z.coerce.date().optional(),
    }),
    mdxOptions: applyMdxPreset({
      remarkPlugins: [
        [remarkGithub, { repository: 'EndstoneMC/endstone', mentionStrong: false }],
      ],
    }),
  },
  meta: {
    schema: metaSchema,
  },
});

// See https://fumadocs.dev/docs/headless/source-api for more info
const loaderOptions = {
  baseUrl: docsRoute,
  pageTree: { generateFallback: false },
  plugins: [],
};

export const source = loader(
  {
    docs: docs.toFumadocsSource(),
    reference,
    cpp: await createApiSource({ file: 'content/generated/cpp/dev.json', baseDir: 'cpp/dev/reference', lang: 'cpp' }),
    python: await createApiSource({
      file: 'content/generated/python/dev.json',
      baseDir: 'python/dev/reference',
      lang: 'python',
    }),
  },
  loaderOptions,
);

export const guides = source.getPages().filter((page) => page.type === 'docs');

const llmsOptions = {
  // the old reference is HTML and has no Markdown
  filter: (page: InferPageType<typeof source>) => page.type !== 'reference',
  renderPage: async (page: InferPageType<typeof source>) => {
    if (page.type === 'reference') throw new Error(page.url);
    return `# ${page.data.title} (${page.url})

${await page.data.getText('processed')}`;
  },
  // link to the files under `/llms.mdx`
  renderUrl: (item: { url: string }) => (/^\/.*\.(md|txt)$/.test(item.url) ? `/llms.mdx${item.url}` : item.url),
};

export const docsLlms = llms(source, llmsOptions);

// `/llms.txt` and `/llms-full.txt` leave out the development pages, all of them API references
const guideSource = docs.toFumadocsSource();
// without their meta files, the reference folders would be listed as empty ones
const released = { ...guideSource, files: guideSource.files.filter((file) => !/^(cpp|python)\//.test(file.path)) };
export const releasedLlms = llms(loader({ docs: released, reference }, loaderOptions), llmsOptions);

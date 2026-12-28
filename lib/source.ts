import { llms, loader } from 'fumadocs-core/source';
import { reference } from './reference';
import { docsRoute } from './shared';
import { applyMdxPreset } from 'fumadocs-mdx/config';
import { defineDocs } from 'fumadocs-mdx/macro';
import { gitChangelogSchema } from 'fumadocs-page-history/schema';
import remarkGithub from 'remark-github';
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
export const source = loader(
  { docs: docs.toFumadocsSource(), reference },
  {
    baseUrl: docsRoute,
    pageTree: { generateFallback: false },
    plugins: [],
  },
);

export const guides = source.getPages().filter((page) => page.type === 'docs');

export const docsLlms = llms(source, {
  filter: (page) => page.type === 'docs',
  renderPage: async (page) => {
    if (page.type !== 'docs') throw new Error(page.url);
    return `# ${page.data.title} (${page.url})

${await page.data.getText('processed')}`;
  },
  // link to the files under `/llms.mdx`
  renderUrl: (item) => (/^\/.*\.(md|txt)$/.test(item.url) ? `/llms.mdx${item.url}` : item.url),
});

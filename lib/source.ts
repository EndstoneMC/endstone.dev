import { type InferPageType, llms, loader } from 'fumadocs-core/source';
import { docsRoute } from './shared';
import { applyMdxPreset } from 'fumadocs-mdx/config';
import { defineDocs } from 'fumadocs-mdx/macro';
import { gitChangelogSchema } from 'fumadocs-page-history/schema';
import remarkGithub from 'remark-github';
import { createCpp } from './fumadocs-cpp/source';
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
  {
    docs: docs.toFumadocsSource(),
    cpp: await createCpp({ file: 'content/generated/cpp/dev.json', baseDir: 'cpp/dev/reference' }),
  },
  {
    baseUrl: docsRoute,
    plugins: [],
  },
);

const llmsOptions = {
  renderPage: async (page: InferPageType<typeof source>) => `# ${page.data.title} (${page.url})

${await page.data.getText('processed')}`,
  // link to the files under `/llms.mdx`
  renderUrl: (item: { url: string }) => (/^\/.*\.(md|txt)$/.test(item.url) ? `/llms.mdx${item.url}` : item.url),
};

export const docsLlms = llms(source, llmsOptions);

// the files that name every page leave out the develop ones, which are all in the c++ reference
const guides = docs.toFumadocsSource();
// without its meta files, content/docs/cpp would be listed as an empty folder
const released = { ...guides, files: guides.files.filter((file) => !file.path.startsWith('cpp/')) };
export const releasedLlms = llms(loader({ docs: released }, { baseUrl: docsRoute }), llmsOptions);

import { readFile } from 'node:fs/promises';
import { createCompiler } from '@fumadocs/mdx-remote';
import { remarkGfm } from 'fumadocs-core/mdx-plugins/remark-gfm';
import { remarkStructure, type StructuredData } from 'fumadocs-core/mdx-plugins/remark-structure';
import { getSlugs, type MetaData, type PageData, type StaticSource } from 'fumadocs-core/source';
import { renderToMarkdown } from 'fumadocs-core/server';
import { remark } from 'remark';
import remarkMdx from 'remark-mdx';
import { buildPages, type BuiltPage } from './build.mts';
import { qualifiedName } from './links.ts';
import { apiComponents } from './components.tsx';
import { linkNames } from '../link-names';
import { codeThemes } from '../shared';
import { remarkMemberRecords } from './search.ts';
import type { Api, Language } from './types.ts';

const linksIn = (meta: string) =>
  new Map(
    meta.split(' ').filter(Boolean).map((pair) => {
      const at = pair.indexOf('=');
      const url = pair.slice(at + 1);
      return [pair.slice(0, at), { href: url, title: qualifiedName(url) }] as const;
    }),
  );

const mdx = remark().use(remarkMdx).use(remarkGfm);
const compiler = createCompiler({
  remarkPlugins: [remarkMemberRecords, remarkStructure],
  // the Markdown of a page reads a code block's text and language from its elements
  rehypeCodeOptions: {
    themes: codeThemes,
    tokens: 'jsx',
    addLanguageClass: true,
    // "Location=/a Player=/b" after the language of a code block links its words
    parseMetaString: (meta) => ({ __links: linksIn(meta) }),
    transformers: [
      {
        name: 'links',
        code(node) {
          linkNames(node, this.options.meta!.__links);
        },
      },
    ],
  },
  remarkImageOptions: false,
});

export interface ApiPage extends PageData {
  title: string;
  lang: Language;
  load: () => Promise<Awaited<ReturnType<typeof compiler.compile>>>;
  structuredData: () => Promise<StructuredData>;
  getText: (type: 'processed') => Promise<string>;
}

// the loader lists folders after pages, so the meta file of each folder lists both by name
function folderMetas(paths: string[]) {
  const folders = new Map<string, Set<string>>();
  for (const path of paths) {
    const names = path.replace(/\.mdx$/, '').split('/');
    for (let depth = 1; depth < names.length; depth++) {
      if (names[depth] === 'index') continue;
      const folder = names.slice(0, depth).join('/');
      folders.set(folder, (folders.get(folder) ?? new Set()).add(names[depth]));
    }
  }
  return [...folders].map(([folder, names]) => ({
    type: 'meta' as const,
    path: `${folder}/meta.json`,
    data: { pages: [...names].sort() },
  }));
}

export async function createApiSource({
  file,
  baseDir,
  baseSlugs = baseDir.split('/'),
  lang,
}: {
  file: string;
  baseDir: string;
  baseSlugs?: string[];
  lang: Language;
}) {
  let resolvePage: ((path: string) => string | undefined) | undefined;
  const href = (path: string) => {
    const url = resolvePage?.(path);
    if (!url) throw new Error(`cannot resolve the URL of ${path}`);
    return url;
  };
  const pages = buildPages(JSON.parse(await readFile(file, 'utf8')) as Api, lang);

  async function compile(page: BuiltPage) {
    return compiler.compile({ source: mdx.stringify({ type: 'root', children: page.build(href) }) });
  }

  const source: StaticSource<{ pageData: ApiPage; metaData: MetaData }> = {
    baseDir,
    configureStatic({ loader }) {
      resolvePage = (path) => loader.getPageByHref(`./${path}`, { dir: baseDir })?.page.url;
    },
    files: [
      ...folderMetas(pages.map((page) => page.path)),
      ...pages.map((page) => {
        let compiled: ReturnType<typeof compile> | undefined;
        const load = () => (compiled ??= compile(page));
        return {
          type: 'page' as const,
          path: page.path,
          slugs: [...baseSlugs, ...getSlugs(page.path)],
          data: {
            title: page.title,
            lang,
            load,
            structuredData: async () => (await load()).vfile.data.structuredData!,
            // the body is called, not rendered: a component without asMarkdown() stays JSX
            getText: async () => renderToMarkdown(await (await load()).body({ components: apiComponents })),
          },
        };
      }),
    ],
  };
  return source;
}

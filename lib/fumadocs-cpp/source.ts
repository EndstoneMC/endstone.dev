import { readFile } from 'node:fs/promises';
import { createCompiler } from '@fumadocs/mdx-remote';
import { remarkGfm } from 'fumadocs-core/mdx-plugins/remark-gfm';
import { remarkStructure, type StructuredData } from 'fumadocs-core/mdx-plugins/remark-structure';
import type { PageData, StaticSource } from 'fumadocs-core/source';
import { renderToMarkdown } from 'fumadocs-core/server';
import type { TOCItemType } from 'fumadocs-core/toc';
import { remark } from 'remark';
import remarkMdx from 'remark-mdx';
import { buildPages, type BuiltPage } from './build.mts';
import { cppComponents } from './components.tsx';
import { propsOf } from './jsx.mts';
import { remarkMemberRecords } from './search.ts';
import type { Api } from './types.ts';

const mdx = remark().use(remarkMdx).use(remarkGfm);
const compiler = createCompiler({
  remarkPlugins: [remarkMemberRecords, remarkStructure],
  // the Markdown of a page reads a code block's text and language from its elements
  rehypeCodeOptions: { tokens: 'jsx', addLanguageClass: true },
  remarkImageOptions: false,
});

export interface CppPage extends PageData {
  title: string;
  load: () => Promise<Awaited<ReturnType<typeof compiler.compile>>>;
  structuredData: () => Promise<StructuredData>;
  getText: (type: 'processed') => Promise<string>;
}

// each class followed by its members, and free declarations at the classes' level
function membersToc(nodes: any[], sections: TOCItemType[]): TOCItemType[] {
  return nodes.flatMap((node): TOCItemType[] => {
    if (node.type === 'heading') {
      const section = sections.shift()!;
      return node.data?.group ? [] : [section];
    }
    if (node.name === 'CppAttributes') return membersToc(node.children, sections);
    if (node.name !== 'CppFunction' && node.name !== 'CppAttribute') return [];
    const props = propsOf(node);
    if (props.kind === 'enumerator') return [];
    return [{ title: props.name, url: `#${props.id}`, depth: props.id.includes('::') ? 3 : 2 }];
  });
}

export async function createCpp({ file, baseDir }: { file: string; baseDir: string }) {
  let resolvePage: ((path: string) => string | undefined) | undefined;
  const href = (path: string) => {
    const url = resolvePage?.(path);
    if (!url) throw new Error(`cannot resolve the URL of ${path}`);
    return url;
  };
  const pages = buildPages(JSON.parse(await readFile(file, 'utf8')) as Api);

  async function compile(page: BuiltPage) {
    const content = page.build(href);
    const compiled = await compiler.compile({
      source: mdx.stringify({ type: 'root', children: content }),
    });
    return { ...compiled, toc: membersToc(content, [...compiled.toc]) };
  }

  const source: StaticSource<{ pageData: CppPage; metaData: never }> = {
    baseDir,
    configureStatic({ loader }) {
      resolvePage = (path) => loader.getPageByHref(`./${path}`, { dir: baseDir })?.page.url;
    },
    files: pages.map((page) => {
      let compiled: ReturnType<typeof compile> | undefined;
      const load = () => (compiled ??= compile(page));
      return {
        type: 'page' as const,
        path: page.path,
        data: {
          title: page.title,
          load,
          structuredData: async () => (await load()).vfile.data.structuredData!,
          // the body is called, not rendered: a component without asMarkdown() stays JSX
          getText: async () => renderToMarkdown(await (await load()).body({ components: cppComponents })),
        },
      };
    }),
  };
  return source;
}

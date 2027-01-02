import { createCompiler } from '@fumadocs/mdx-remote';
import type { Element, Root } from 'hast';
import { codeThemes } from '../shared';

function resolve(address: string, base: string) {
  if (address.startsWith('#')) return address.replace('#', '#readme-');
  const root = base.match(/^https:\/\/[^/]+\/[^/]+\/[^/]+\/(blob\/)?[^/]+/)![0];
  const url = URL.parse(address.replace(/^\/(?!\/)/, `${root}/`), base);
  return url && ['https:', 'http:', 'mailto:'].includes(url.protocol) ? url.href : undefined;
}

function rehypeReadme(address: string) {
  const page = address.replace(
    /^https:\/\/raw\.githubusercontent\.com\/([^/]+\/[^/]+)\//,
    'https://github.com/$1/blob/',
  );
  const change = (element: Element) => {
    const { properties, tagName } = element;
    if (tagName === 'a') {
      properties.rel = ['ugc'];
      properties.href = resolve(String(properties.href), page);
    } else if (tagName === 'img') {
      properties.src = resolve(String(properties.src), address)?.replace(
        /^(https:\/\/github\.com\/[^/]+\/[^/]+)\/blob\//, '$1/raw/');
    }
    if (properties.id) properties.id = `readme-${properties.id}`;
    if (properties.ariaDescribedBy) properties.ariaDescribedBy = ['readme-footnote-label'];
    if (/^h[1-5]$/.test(tagName)) {
      element.tagName = `h${Number(tagName[1]) + 1}`;
    }
  };
  const walk = (parent: Pick<Element, 'children'>, inHeading = false) => {
    parent.children = parent.children.flatMap((child) => {
      if (child.type !== 'element') return child;
      const { properties, tagName } = child;
      walk(child, inHeading || /^h[1-6]$/.test(tagName));
      if (tagName === 'a' && (inHeading || properties.href === '#')) return child.children;
      change(child);
      return child;
    });
  };
  return (tree: Root) => {
    const title = tree.children.find((child) => child.type === 'element');
    if (title?.tagName === 'h1') tree.children.splice(tree.children.indexOf(title), 1);
    walk(tree as Pick<Element, 'children'>);
  };
}

export async function loadReadme(address: string) {
  const compiler = createCompiler({
    format: 'md',
    rehypePlugins: [[rehypeReadme, address]],
    rehypeCodeOptions: { themes: codeThemes, fallbackLanguage: 'text' },
    rehypeTocOptions: false,
    remarkImageOptions: false,
  });
  try {
    const response = await fetch(address, { signal: AbortSignal.timeout(30_000) });
    if (!response.ok) throw new Error(`answered ${response.status}`);
    return (await compiler.compile({ source: await response.text() })).body;
  } catch (error) {
    console.warn(`${address}: ${error}`);
  }
}

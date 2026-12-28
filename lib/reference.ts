import { localHtml } from '@fumadocs/local-html';
import type { RehypeCodeOptions } from 'fumadocs-core/mdx-plugins/rehype-code';
import type { Element, Root, Text } from 'hast';
import { matches, select, selectAll } from 'hast-util-select';
import { remove } from 'unist-util-remove';
import { linkNames } from '@/lib/link-names';
import { referenceVersions } from '@/lib/version';
import wrangler from '@/wrangler.json';

const symbols = {
  attribute: 'attr',
  class: 'class',
  function: 'func',
  method: 'meth',
  module: 'mod',
};

function selectArticle(root: Root) {
  const article = select('article', root)!;
  remove(article, (node) =>
    matches('.headerlink, .md-content__button, [id^=__codelineno]', node as Element),
  );
  for (const [kind, value] of Object.entries(symbols)) {
    for (const symbol of selectAll(`.doc-symbol-${kind}`, article)) {
      symbol.children = [{ type: 'text', value }];
    }
  }
  for (const block of selectAll('.highlight', article)) {
    const pre = select('pre', block)!;
    pre.children = [select('code', pre)!];
    pre.properties.className = block.properties.className;
  }
  return article;
}

function getLinks(pre: Element) {
  return new Map(
    selectAll('a', pre).map((link) => [(link.children[0] as Text).value, link.properties]),
  );
}

const rehypeCodeOptions: Partial<RehypeCodeOptions> = {
  parseMetaString: (_, pre) => ({ __links: getLinks(pre as Element) }),
  transformers: [
    {
      name: 'links',
      code(code) {
        linkNames(code, this.options.meta!.__links);
      },
    },
  ],
};

const pages = localHtml({
  dir: wrangler.assets.directory,
  include: referenceVersions.map((version) => `${version}/reference/*/**/index.html`),
  exclude: ['aside'],
  selectContent: selectArticle,
  rehypeCodeOptions,
});

export const reference = await pages.staticSource();
for (const file of reference.files) {
  if (file.type === 'page') file.data.title = file.data.title.replace(/ - Endstone$/, '');
}

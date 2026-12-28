import type { RootContent } from 'mdast';

export function jsx(name: string, props: Record<string, string | undefined>, children: RootContent[] = []): RootContent {
  const attributes = Object.entries(props)
    .filter(([, value]) => value)
    .map(([name, value]) => ({ type: 'mdxJsxAttribute', name, value }));
  return { type: 'mdxJsxFlowElement', name, attributes, children } as unknown as RootContent;
}

export const label = (value: string): RootContent => ({
  type: 'paragraph',
  children: [{ type: 'strong', children: [{ type: 'text', value }] }],
});

export const propsOf = (node: any): Record<string, string> =>
  Object.fromEntries(node.attributes.map((attribute: any) => [attribute.name, attribute.value]));

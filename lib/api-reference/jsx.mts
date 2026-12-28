import type { RootContent } from 'mdast';

export function jsx(name: string, props: Record<string, string | undefined>, children: RootContent[] = []): RootContent {
  const attributes = Object.entries(props)
    .filter(([, value]) => value)
    .map(([name, value]) => ({ type: 'mdxJsxAttribute', name, value }));
  return { type: 'mdxJsxFlowElement', name, attributes, children } as unknown as RootContent;
}

// the titles and Fumadocs types of the boxes a docstring can ask for
const callouts: Record<string, [title: string, type: string]> = {
  note: ['Note', 'info'],
  warning: ['Warning', 'warn'],
  attention: ['Warning', 'warn'],
  deprecated: ['Deprecated', 'warn'],
  see: ['See also', 'info'],
  remark: ['Remarks', 'info'],
};

// a box of a known kind, or one with the title the source gives it
export function callout(kind: string, body: RootContent[], title?: string): RootContent {
  const [known, type] = callouts[kind.toLowerCase()] ?? [undefined, 'info'];
  return jsx('Callout', { title: title ?? known ?? kind, type }, body);
}

import type { Root } from 'mdast';

const textOf = (node: any): string => node.value ?? (node.children ?? []).map(textOf).join('');
const idOf = (node: any): string | undefined => node.attributes?.find((attribute: any) => attribute.name === 'id')?.value;

// what a search finds of a node; a record with an `id` is a heading that the text after it belongs to
const record = (node: any, contents: { id?: string; heading?: string; content: string }[]) => {
  node.data = { ...node.data, structuredData: { contents } };
};

// a member is found by its qualified name, without the kind its heading shows
export function remarkMemberRecords() {
  return (tree: Root) => {
    for (const [i, node] of (tree.children as any[]).entries()) {
      const id: string | undefined = node.type === 'heading' ? node.data.hProperties.id : idOf(node);
      if (node.data?.hProperties?.['data-fd-toc'] === 'only') {
        // the twin of a heading that "On this page" lists
        record(node, []);
      } else if (idOf(node) && node.attributes.some((attribute: any) => attribute.name === 'data-constructor')) {
        // a search for a constructor finds its class, which its text belongs to
        record(node, []);
      } else if (node.attributes?.some((attribute: any) => attribute.name === 'data-inherited')) {
        // an inherited name is found at its declaration: no record for the list or the line that titles it
        record(node, []);
        record(tree.children[i - 1], []);
      } else if (node.type === 'heading' && node.depth === 2) {
        record(node, [{ id, content: textOf({ children: node.children.filter((child: any) => child.type === 'text') }).trim() }]);
      } else if (id) {
        // an overload shows the name its anchor numbers
        record(node, [{ id, content: id.replace(/-\d+$/, '') }]);
      } else if (node.type === 'table') {
        // the values of an enumeration have ids, the other tables repeat what their entries say
        const values = node.children.filter((row: any) => idOf(row.children[0].children[0] ?? {}));
        record(node, values.flatMap((row: any) => {
          const heading = idOf(row.children[0].children[0]);
          return [{ heading, content: heading }, { heading, content: textOf(row.children.at(-1)) }];
        }));
      }
    }
  };
}

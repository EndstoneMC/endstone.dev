import type { Root } from 'mdast';
import { propsOf } from './jsx.mts';

const textOf = (node: any): string => node.value ?? (node.children ?? []).map(textOf).join('');

// a member is one search record at its anchor, its qualified name first, so a search for the name opens it
export function remarkMemberRecords() {
  return (tree: Root) => {
    const visit = (node: any) => {
      if (node.name !== 'CppFunction' && node.name !== 'CppAttribute') {
        node.children?.forEach(visit);
        return;
      }
      const props = propsOf(node);
      const description = node.children.filter((child: any) => child.type === 'paragraph').map(textOf);
      // an overload shows the name its anchor numbers
      // a constructor goes by its class's name, which should find the class first
      const names = props.kind === 'constructor' ? [] : [props.id.replace(/-\d+$/, '')];
      const contents = [...names, ...description].map((content) => ({ heading: props.id, content }));
      node.data = { ...node.data, structuredData: { contents } };
    };
    visit(tree);
  };
}

import type { Element, ElementContent, Properties, Root } from 'hast';

export function linkNames(node: Root | Element, links: Map<string, Properties>) {
  node.children = node.children.flatMap((child): ElementContent[] => {
    if (child.type === 'element') linkNames(child, links);
    if (child.type !== 'text') return [child as ElementContent];
    return child.value.split(/(\w+)/).map((value): ElementContent => {
      const text = { type: 'text' as const, value };
      const link = links.get(value);
      if (!link) return text;
      return {
        type: 'element',
        tagName: 'a',
        properties: { ...link, className: ['underline'] },
        children: [text],
      };
    });
  });
}

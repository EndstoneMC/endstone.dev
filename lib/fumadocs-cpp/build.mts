import type { RootContent } from 'mdast';
import { jsx, label } from './jsx.mts';
import type { Api, Attribute, Class, Func, Links, Parameter } from './types.ts';

export interface BuiltPage {
  path: string;
  title: string;
  build: (href: (path: string) => string) => RootContent[];
}

const fileOf = (folder: string) => (folder.includes('/') ? `${folder}.mdx` : `${folder}/index.mdx`);

export function buildPages(api: Api): BuiltPage[] {
  const classes = new Map<string, Class>();
  const targets = new Map<string, { folder: string; anchor: string }>();
  for (const [folder, page] of Object.entries(api)) {
    for (const cls of page.classes) {
      classes.set(cls.path, cls);
      targets.set(cls.path, { folder, anchor: cls.anchor });
    }
    for (const item of page.attributes) targets.set(`endstone#${item.name}`, { folder, anchor: item.name });
  }

  // every ancestor, following a base that is a template argument, as in Cancellable<PlayerEvent>
  function ancestors(cls: Class) {
    const found: Class[] = [];
    const queue = cls.bases.map((base) => base.name);
    for (const base of queue) {
      const args = base.endsWith('>') ? base.slice(base.indexOf('<') + 1, -1).split(',') : [];
      const path = base.replace(/<.*>/, '').replaceAll('::', '/');
      const parent = classes.get(path) ?? classes.get(`endstone/${path}`);
      if (!parent || found.includes(parent)) continue;
      found.push(parent);
      const params = parent.templateParameters.map((param) => param.name);
      queue.push(...parent.bases.map(({ name }) => args[params.indexOf(name)]?.trim() ?? name));
    }
    return found;
  }

  // the names an ancestor declares and the class does not, each linked to where it is documented
  function inherited(cls: Class): RootContent[] {
    const seen = new Set([...cls.functions, ...cls.attributes].map((member) => member.name));
    return ancestors(cls).flatMap((parent): RootContent[] => {
      const functions = parent.functions.filter(
        (func) => func.kind !== 'constructor' && !func.name.startsWith('~') && func.name !== 'operator=',
      );
      const declared = [...functions, ...parent.attributes].map((member) => member.name);
      const names = [...new Set(declared)].filter((name) => !seen.has(name));
      if (names.length === 0) return [];
      names.forEach((name) => seen.add(name));
      const links = names.flatMap((name, i): any[] => {
        const link = { type: 'link', url: `ref:${parent.path}#${name}`, children: [{ type: 'inlineCode', value: name }] };
        return i ? [{ type: 'text', value: ', ' }, link] : [link];
      });
      const from: RootContent = { type: 'text', value: `From ${parent.name}: ` };
      return [{ type: 'paragraph', children: [from, ...links] }];
    });
  }


  function classSection(cls: Class): RootContent[] {
    const { anchor } = cls;
    const bases = cls.bases.flatMap(({ name, path }, i): any[] => {
      const value = { type: 'inlineCode', value: name };
      const base = path ? { type: 'link', url: `ref:${path}`, children: [value] } : value;
      return [{ type: 'text', value: i ? ', ' : 'Bases: ' }, base];
    });
    const templates = cls.templateParameters.length > 0 ? [jsx('div', {}, cls.templateParameters.map(parameter))] : [];
    return [
      heading(anchor),
      code(`#include <${cls.include}>\n\n${cls.declaration}`),
      ...cls.description,
      ...(bases.length > 0 ? [{ type: 'paragraph' as const, children: bases }] : []),
      ...section(label('Template parameters'), templates),
      ...members(label, `${anchor}::`, cls.attributes, cls.functions),
      ...section(label('Inherited members'), inherited(cls)),
    ];
  }

  return Object.entries(api).map(([key, page]) => ({
    path: fileOf(key),
    title: key,
    build(href) {
      const classes = [...page.classes].sort((a, b) => a.anchor.localeCompare(b.anchor));
      const content: RootContent[] = [
        ...(classes.length > 1 ? [summaryTable(classes)] : []),
        ...classes.flatMap(classSection),
        // a free function can share a class's name, as overloaded does
        ...members(group, '', page.attributes, page.functions, classes.map((cls) => cls.anchor)),
        ...section(
          group('Macros'),
          functionIds(page.macros.sort((a, b) => a.name.localeCompare(b.name)), '').map(([func, id]) => method(func, id)),
        ),
      ];
      return resolveRefs(content, (ref) => {
        // a member of a class is anchored under its class
        let target = targets.get(ref);
        if (!target) {
          const [path, member] = ref.split('#');
          const owner = targets.get(path)!;
          target = { folder: owner.folder, anchor: member ? `${owner.anchor}::${member}` : owner.anchor };
        }
        return `${href(fileOf(target.folder))}${target.anchor && `#${target.anchor}`}`;
      });
    },
  }));
}

// "ref:endstone/Player" becomes the address of that entry, without changing the extracted tree
function resolveRefs(nodes: any[], href: (ref: string) => string): any[] {
  return nodes.map((node) => ({
    ...node,
    ...(node.url?.startsWith('ref:') && { url: href(node.url.slice(4)) }),
    ...(node.attributes && {
      attributes: node.attributes.map((attribute: any) =>
        attribute.name === 'links'
          ? { ...attribute, value: attribute.value.replace(/ref:([\w/#]+)/g, (_: string, ref: string) => href(ref)) }
          : attribute,
      ),
    }),
    ...(node.children && { children: resolveRefs(node.children, href) }),
  }));
}

function summaryTable(classes: Class[]): RootContent {
  const row = (...cells: any[]) => ({
    type: 'tableRow' as const,
    children: cells.map((cell) => ({ type: 'tableCell' as const, children: [cell] })),
  });
  const text = (value: string) => ({ type: 'text' as const, value });
  return {
    type: 'table',
    children: [
      row(text('Name'), text('Summary')),
      ...classes.map(({ anchor, summary }) =>
        row({ type: 'link', url: `#${anchor}`, children: [{ type: 'inlineCode', value: anchor }] }, text(summary)),
      ),
    ],
  };
}

const section = (title: RootContent, content: RootContent[]) => (content.length > 0 ? [title, ...content] : []);
// the explicit id keeps the case of the name
const heading = (value: string): RootContent => ({
  type: 'heading',
  depth: 2,
  children: [{ type: 'text', value: `${value} [#${value}]` }],
});
// a heading over free declarations, which "On this page" lists without it
const group = (value: string): RootContent => ({ ...heading(value), data: { group: true } as object });
const code = (value: string): RootContent => ({ type: 'code', lang: 'cpp', value });

// public members first, then the protected ones under their own titles
function members(
  title: (value: string) => RootContent,
  scope: string,
  attributes: Attribute[],
  functions: Func[],
  taken: string[] = [],
) {
  const ids = functionIds(functions, scope, taken);
  return [false, true].flatMap((isProtected) => {
    const named = (name: string) => title(isProtected ? `Protected ${name.toLowerCase()}` : name);
    const own = attributes.filter((item) => item.isProtected === isProtected);
    const aliases = own.filter((item) => item.kind === 'alias');
    const variables = own.filter((item) => item.kind !== 'alias');
    return [
      ...section(named('Aliases'), attributeList(aliases, scope)),
      ...section(named(variables[0]?.kind === 'enumerator' ? 'Values' : 'Variables'), attributeList(variables, scope)),
      ...section(
        named('Functions'),
        ids.filter(([func]) => func.isProtected === isProtected).map(([func, id]) => method(func, id)),
      ),
    ];
  });
}

function attributeList(items: Attribute[], scope: string) {
  if (items.length === 0) return [];
  const attribute = (item: Attribute) =>
    jsx(
      'CppAttribute',
      {
        id: `${scope}${item.name}`,
        name: item.name,
        kind: item.kind,
        type: item.annotation,
        value: item.value,
        links: linked(item.links),
      },
      item.description,
    );
  return [jsx('CppAttributes', {}, items.map(attribute))];
}

// overloads of a name are numbered from 2 in declaration order
function functionIds(items: Func[], scope: string, taken: string[] = []) {
  const seen = new Map(taken.map((name) => [name, 1]));
  return items.map((func) => {
    const count = seen.get(func.name) ?? 0;
    seen.set(func.name, count + 1);
    return [func, `${scope}${func.name}${count === 0 ? '' : `-${count + 1}`}`] as const;
  });
}

function method(func: Func, id: string) {
  const content = [...func.description];
  if (func.kind === 'macro') content.unshift(code(`#include <${func.include}>`));
  if (func.parameters.length > 0) content.push(jsx('div', {}, func.parameters.map(parameter)));
  if (func.returns) {
    const { annotation, links, description } = func.returns;
    content.push(jsx('CppReturn', { type: annotation, links: linked(links) }, description));
  }
  const props = { id, name: func.name, kind: func.kind, type: func.signature, links: linked(func.links) };
  return jsx('CppFunction', props, content);
}

const parameter = (item: Parameter) =>
  jsx(
    'CppParameter',
    { name: item.name, type: item.annotation, value: item.value, links: linked(item.links) },
    item.description,
  );

// "Name=ref:path" pairs, resolved to page addresses with the other references
const linked = (links: Links) =>
  Object.entries(links)
    .map(([name, path]) => `${name}=ref:${path}`)
    .join(' ');

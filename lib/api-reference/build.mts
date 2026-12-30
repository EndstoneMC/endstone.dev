import type { RootContent } from 'mdast';
import { jsx } from './jsx.mts';
import { qualifiedName } from './links.ts';
import type { Api, Attribute, Class, Func, Language, Links, Parameter, Typed } from './types.ts';

export interface BuiltPage {
  path: string;
  title: string;
  build: (href: (path: string) => string) => RootContent[];
}

const languages = {
  cpp: {
    separator: '::',
    variables: 'Variables',
    children: 'Directories',
    throws: 'Throws',
  },
  python: {
    separator: '.',
    variables: 'Attributes',
    children: 'Modules',
    throws: 'Raises',
  },
};

export function buildPages(api: Api, lang: Language): BuiltPage[] {
  const {
    separator,
    variables: variablesTitle,
    children: childrenTitle,
    throws: throwsTitle,
  } = languages[lang];

  // a page's parent is the nearest one above it
  const parentOf = (path: string): string | undefined => {
    if (!path.includes('/')) return;
    const folder = path.slice(0, path.lastIndexOf('/'));
    return folder in api ? folder : parentOf(folder);
  };
  // the menus match pages by file, and a module can be a folder in one language only
  const fileOf = (path: string) => `${path}/index.mdx`;

  const classes = new Map<string, Class>();
  const targets = new Map<string, { folder: string; anchor: string }>();
  for (const [folder, page] of Object.entries(api)) {
    for (const cls of page.classes) {
      classes.set(cls.path, cls);
      targets.set(cls.path, { folder, anchor: cls.anchor });
    }
    for (const item of page.attributes) targets.set(`#${item.name}`, { folder, anchor: `${page.scope ?? ''}${item.name}` });
  }

  // the members an ancestor declares and the class does not, in one block per ancestor, nearest first
  function inherited(cls: Class): RootContent[] {
    const seen = new Set([...cls.functions, ...cls.attributes].map((member) => member.name));
    return cls.ancestors.flatMap((path): RootContent[] => {
      const parent = classes.get(path)!;
      const functions = parent.functions.filter(
        (func) => func.kind !== 'constructor' && !func.name.startsWith('~') && func.name !== 'operator=',
      );
      // a name is listed once: the filter keeps the first overload, whose id is the name
      const members = [
        ...parent.attributes.map(({ name, declaration }) => ({ name, title: declaration })),
        ...functions.map(({ name, signature }) => ({ name, title: signature })),
      ].filter(({ name }) => !seen.has(name) && seen.add(name));
      if (members.length === 0) return [];
      const url = `ref:${parent.path}`;
      const links = members.sort(byName).flatMap((member, i): any[] => [
        ...(i ? [text(', ')] : []),
        { type: 'link', url: `${url}#${member.name}`, title: member.title, children: [plainCode(member.name)] },
      ]);
      const from = { type: 'link', url, children: [code(parent.name)] };
      // the box and text of Fumadocs' code block
      const className =
        'my-4 rounded-xl border bg-fd-card px-4 py-3.5 font-mono text-[0.8125rem]/(--text-sm--line-height) prose-no-margin';
      const block = jsx('div', { className, 'data-inherited': 'true' }, [paragraph(...links)]);
      return [paragraph(text('Inherited from '), from, text(':')), block];
    });
  }

  function classSection(cls: Class, scope: string, siblings: Class[]): RootContent[] {
    const { anchor } = cls;
    const bases = cls.bases.flatMap(({ name, url, title }, i): any[] => {
      // a base without a page shows where it is from on hover
      const base = url ? { type: 'link', url, children: [code(name)] } : inJsx('span', { title }, [code(name)]);
      return [text(i ? ', ' : 'Bases: '), base];
    });
    const scopeOfMembers = `${anchor}${separator}`;
    // a class shows the signatures of its constructors, as mkdocstrings' `merge_init_into_class`
    const constructors = functionIds(
      cls.functions.filter((func) => func.kind === 'constructor'),
      scopeOfMembers,
    );
    const [shown, hidden] = [false, true].map((isProtected) =>
      overloadBlocks(
        constructors.filter(([func]) => func.isProtected === isProtected),
        (signature, id) => jsx('div', { id, className: 'scroll-m-28', 'data-constructor': 'true' }, [signature]),
      ),
    );
    const [first = [], ...others] = shown;
    const nested = siblings.filter(
      (item) => item.anchor.startsWith(scopeOfMembers) && !item.anchor.slice(scopeOfMembers.length).includes(separator),
    );
    const functions = cls.functions.filter((func) => func.kind !== 'constructor');
    const { summary, details } = members(scopeOfMembers, cls.attributes, functions);
    return [
      ...heading(2, cls.kind, anchor.slice(scope.length), anchor),
      ...cls.description,
      ...(cls.declaration ? [{ type: 'code' as const, lang, value: cls.declaration }] : []),
      // the bases follow the first signature
      ...first.slice(0, 1),
      ...(bases.length > 0 ? [paragraph(...bases)] : []),
      ...first.slice(1),
      ...others.flat(),
      ...section(paragraph(text('Protected constructors:')), hidden.flat()),
      ...templateTable(cls.templateParameters),
      ...(nested.length > 0 ? [paragraph(text('Classes:')), summaryTable(nested, scopeOfMembers)] : []),
      ...summary,
      ...inherited(cls),
      ...details,
    ];
  }

  // the summary tables of a scope and the entries they link to: public members first, each kind by name
  function members(scope: string, attributes: Attribute[], functions: Func[], taken: string[] = [], free = false) {
    for (const item of [...attributes, ...functions]) {
      if (!kinds.has(item.kind)) throw new Error(`api reference: no place for the ${item.kind} ${scope}${item.name}`);
    }
    const ids = functionIds(functions, scope, taken);
    const summary: RootContent[] = [];
    const details: RootContent[] = [];
    const link = (name: string, id: string) => ({ type: 'link', url: `#${id}`, children: [code(name)] });
    for (const isProtected of [false, true]) {
      const titled = (name: string) => paragraph(text(isProtected ? `Protected ${name.toLowerCase()}:` : `${name}:`));
      const labels = isProtected ? ['protected'] : [];
      const own = attributes.filter((item) => item.isProtected === isProtected);
      const enumerators = own.filter((item) => item.kind === 'enumerator');
      if (enumerators.length > 0) summary.push(titled('Values'), enumeratorTable(enumerators, scope));

      const addAttributes = (name: string, items: Attribute[]) => {
        if (items.length === 0) return;
        items.sort(byName);
        const rows = items.map((item) => [
          [link(item.name, `${scope}${item.name}`)],
          typeCell(typeOf(item), item.links),
          firstLine(item.description),
        ]);
        summary.push(titled(name), table(['Name', 'Type', 'Description'], rows));
        details.push(...items.flatMap((item) => attributeEntry(item, `${scope}${item.name}`, labels)));
      };
      const addFunctions = (name: string) => {
        const overloads = new Map<string, (typeof ids)[number][]>();
        for (const item of ids) {
          if (item[0].isProtected !== isProtected || (functionTitles[item[0].kind] ?? 'Functions') !== name) continue;
          overloads.set(item[0].name, [...(overloads.get(item[0].name) ?? []), item]);
        }
        if (overloads.size === 0) return;
        const groups = [...overloads.values()].sort(([[a]], [[b]]) => byName(a, b));
        const rows = groups.map((group) => [
          [link(group[0][0].name, group[0][1])],
          firstLine(group.map(([func]) => [...func.description, ...(func.returns?.description ?? [])]).find((blocks) => blocks.length > 0)),
        ]);
        // a table with no text repeats the contents of a class, but the top of a page lists everything
        if (free || rows.some(([, description]) => description.length > 0)) {
          summary.push(titled(name), table(['Name', 'Description'], rows));
        }
        details.push(...groups.flatMap((group) => functionEntry(group, labels)));
      };

      addAttributes(variablesTitle, own.filter((item) => item.kind === 'variable' || item.kind === 'attribute'));
      addAttributes('Aliases', own.filter((item) => item.kind === 'alias'));
      addFunctions('Functions');
      addFunctions('Macros');
    }
    return { summary, details };
  }

  // the declarations outside a class: their tables go to the top of the page, their entries under a heading
  function freeSection(name: string, scope: string, attributes: Attribute[], functions: Func[], taken: string[] = []) {
    const { summary, details } = members(scope, attributes, functions, taken, true);
    return { summary, details: details.length > 0 ? [...heading(2, '', name, name), ...details] : [] };
  }

  // the signatures of one name, each followed by its text; text that overloads in a row share comes once
  function overloadBlocks(
    overloads: (readonly [Func, string])[],
    anchored: (signature: RootContent, anchor: string, index: number) => RootContent,
  ): RootContent[][] {
    const texts = overloads.map(([func]) => functionText(func));
    const same = texts.map((value) => JSON.stringify(value));
    return overloads.map(([func, anchor], i) => [
      anchored(codeBlock(func.signature, func.links), anchor, i),
      ...(same[i] === same[i + 1] ? [] : texts[i]),
    ]);
  }

  function functionEntry(overloads: (readonly [Func, string])[], labels: string[]): RootContent[] {
    const [[first, id]] = overloads;
    return [
      ...heading(3, first.kind, first.name, id, [...labels, ...(first.labels ?? [])]),
      // the heading has the id of the first one
      ...overloadBlocks(overloads, (signature, anchor, i) =>
        i === 0 ? signature : jsx('div', { id: anchor, className: 'scroll-m-28' }, [signature]),
      ).flat(),
    ];
  }

  // the sections of a docstring, in the order Google's style gives them
  function functionText({ description, templateParameters = [], parameters, returns, throws }: Func): RootContent[] {
    return [
      ...description,
      ...templateTable(templateParameters),
      ...parameterTable(parameters),
      ...returnsTable(returns ?? undefined),
      ...throwsTable(throws),
    ];
  }

  function attributeEntry(item: Attribute, id: string, labels: string[]): RootContent[] {
    return [
      ...heading(3, item.kind, item.name, id, [...labels, ...(item.labels ?? [])]),
      codeBlock(item.declaration, item.links),
      ...item.description,
      ...returnsTable(item.returns),
      ...throwsTable(item.throws),
    ];
  }

  const codeBlock = (value: string, links: Links): RootContent => ({ type: 'code', lang, value, meta: linked(links) || undefined });

  const titledTable = (title: string, columns: string[], rows: any[][][]): RootContent[] =>
    rows.length > 0 ? [paragraph(text(`${title}:`)), table(columns, rows)] : [];

  // only what the docstring describes is listed, as in mkdocstrings
  const describedTable = (title: string, typeColumn: string, items: Parameter[]) =>
    titledTable(
      title,
      ['Name', typeColumn, 'Description', 'Default'],
      items
        .filter((item) => item.description.length > 0)
        .map((item) => [
          [code(item.name)],
          typeCell(item.annotation, item.links),
          inline(item.description),
          item.value ? [code(item.value)] : [{ type: 'emphasis', children: [text('required')] }],
        ]),
    );
  const parameterTable = (items: Parameter[]) => describedTable('Parameters', 'Type', items);
  const templateTable = (items: Parameter[]) => describedTable('Template parameters', 'Bound or Constraints', items);

  const typedTable = (title: string, items: Typed[]) =>
    titledTable(
      title,
      ['Type', 'Description'],
      items.map((item) => [typeCell(item.annotation, item.links), inline(item.description)]),
    );
  const returnsTable = (returns?: Typed) => typedTable('Returns', returns?.description.length ? [returns] : []);
  const throwsTable = (throws: Typed[] = []) => typedTable(throwsTitle, throws);

  return Object.entries(api).map(([key, page]) => ({
    path: fileOf(key),
    title: page.title,
    build(href) {
      const scope = page.scope ?? '';
      const below = Object.keys(api)
        .filter((path) => parentOf(path) === key)
        .sort()
        .map((path) => [
          [{ type: 'link', url: href(fileOf(path)), children: [code(path.slice(key.length + 1))] }],
          firstLine(api[path].description),
        ]);
      // as with the member tables, a list without a single description is left out
      const children = below.some(([, description]) => description.length > 0) ? below : [];
      const classes = [...page.classes].sort((a, b) => a.anchor.localeCompare(b.anchor));
      const taken = classes.map((cls) => cls.anchor.slice(scope.length));
      const free = [
        freeSection(variablesTitle, scope, page.attributes.filter((item) => item.kind !== 'alias'), []),
        freeSection('Aliases', scope, page.attributes.filter((item) => item.kind === 'alias'), []),
        // a free function can share a class's name, as overloaded does
        freeSection('Functions', scope, [], page.functions, taken),
        freeSection('Macros', '', [], page.macros),
      ];
      const summaries = free.flatMap((item) => item.summary);
      const content: RootContent[] = [
        ...(page.description ?? []),
        ...titledTable(childrenTitle, ['Name', 'Description'], children),
        ...(classes.length > 1 || (classes.length > 0 && summaries.length > 0)
          ? [paragraph(text('Classes:')), summaryTable(classes, scope)]
          : []),
        ...summaries,
        ...classes.flatMap((cls) => classSection(cls, scope, classes)),
        ...free.flatMap((item) => item.details),
      ];
      return resolveRefs(content, (ref) => {
        // a member of a class is anchored under its class
        let target = targets.get(ref);
        if (!target) {
          const [path, member] = ref.split('#');
          const owner = targets.get(path)!;
          target = { folder: owner.folder, anchor: member ? `${owner.anchor}${separator}${member}` : owner.anchor };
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
    ...(node.type === 'link' &&
      !node.url.startsWith('#') &&
      withTitle(node.url.startsWith('ref:') ? href(node.url.slice(4)) : node.url, node.title)),
    ...(node.meta && { meta: node.meta.replace(/ref:(\S+)/g, (_: string, ref: string) => href(ref)) }),
    ...(node.children && { children: resolveRefs(node.children, href) }),
  }));
}

const withTitle = (url: string, title = qualifiedName(url)) => ({ url, title });

// an element inside a line of text
const inJsx = (name: string, props: Record<string, string | undefined>, children: any[]): any => ({
  ...jsx(name, props, children),
  type: 'mdxJsxTextElement',
});

const text = (value: string) => ({ type: 'text' as const, value });
const code = (value: string) => ({ type: 'inlineCode' as const, value });
const plainCode = (value: string) => inJsx('code', { className: 'not-prose font-normal' }, [text(value)]);
const paragraph = (...children: any[]): RootContent => ({ type: 'paragraph', children });
const section = (title: RootContent, content: RootContent[]) => (content.length > 0 ? [title, ...content] : []);

const kinds = new Set(['alias', 'variable', 'enumerator', 'attribute', 'function', 'macro']);
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

// the tables of a class that hold its functions, by kind
const functionTitles: Record<string, string> = { macro: 'Macros' };
const keywords: Record<string, string> = { function: 'func', variable: 'var', attribute: 'attr' };

const small = (children: any[]) =>
  inJsx('small', { className: 'not-prose font-mono text-[0.8125rem] font-normal text-fd-muted-foreground' }, children);

// the explicit id keeps the case of the name
function heading(depth: 2 | 3, kind: string, name: string, id: string, labels: string[] = []): RootContent[] {
  const of = (shown: string[], marker: string): RootContent => ({
    type: 'heading',
    depth,
    children: [
      ...(kind ? [small([code(keywords[kind] ?? kind), text(' ')])] : []),
      text(name),
      ...(shown.length > 0 ? [small(shown.flatMap((value) => [text(' '), code(value)]))] : []),
      text(` [#${id}]${marker}`),
    ],
  });
  // "On this page" lists the kind and the name only, so a heading with labels has a second one for it
  return labels.length > 0 ? [of(labels, ' [!toc]'), of([], ' [toc]')] : [of([], '')];
}

function table(titles: string[], rows: any[][][]): RootContent {
  const row = (cells: any[][]) => ({
    type: 'tableRow' as const,
    children: cells.map((children) => ({ type: 'tableCell' as const, children })),
  });
  return { type: 'table', children: [row(titles.map((title) => [text(title)])), ...rows.map(row)] };
}

const summaryTable = (classes: Class[], scope: string) =>
  table(
    ['Name', 'Description'],
    classes.map(({ anchor, summary }) => [
      [{ type: 'link', url: `#${anchor}`, children: [code(anchor.slice(scope.length))] }],
      [text(summary)],
    ]),
  );

function enumeratorTable(items: Attribute[], scope: string) {
  const hasValues = items.some((item) => item.value);
  return table(
    ['Name', ...(hasValues ? ['Value'] : []), 'Description'],
    items.map((item) => [
      [inJsx('span', { id: `${scope}${item.name}`, className: 'scroll-m-28' }, [code(item.name)])],
      ...(hasValues ? [item.value ? [code(item.value)] : []] : []),
      inline(item.description),
    ]),
  );
}

// a table cell holds one paragraph
function inline(blocks: any[]): any[] {
  const containers = ['paragraph', 'list', 'listItem', 'blockquote', 'mdxJsxFlowElement'];
  return blocks.flatMap((block, i) => [
    ...(i ? [text(' ')] : []),
    ...(block.type === 'code' ? [code(block.value)] : containers.includes(block.type) ? inline(block.children) : [block]),
  ]);
}
const firstLine = (blocks: RootContent[] = []) => inline(blocks.filter((block) => block.type === 'paragraph').slice(0, 1));

const typeOf = ({ annotation }: Attribute) => annotation.replace(/^= /, '').replace(/\s+/g, ' ');

// code whose known words link
function typeCell(type: string, links: Links): any[] {
  if (!type) return [];
  const words = type.split(/(\w+)/).filter(Boolean);
  if (!words.some((word) => links[word])) return [code(type)];
  const children = words.map((word) => (links[word] ? { type: 'link', url: links[word], children: [text(word)] } : text(word)));
  return [inJsx('code', {}, children)];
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

// "Name=url" pairs, whose references are resolved to page addresses with the others
const linked = (links: Links) =>
  Object.entries(links)
    .map(([name, url]) => `${name}=${url}`)
    .join(' ');

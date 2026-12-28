import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { XMLParser } from 'fast-xml-parser';
import type { RootContent } from 'mdast';
import { jsx, label } from './jsx.mts';
import type { Attribute, Class, Func, Links, Api } from './types.ts';

type Xml = Record<string, any>;
const tag = (node: Xml) => Object.keys(node).find((key) => key !== ':@')!;
const kids = (node?: Xml): Xml[] => (node && tag(node) !== '#text' ? node[tag(node)] : []);
const all = (node: Xml | undefined, name: string) => kids(node).filter((k) => tag(k) === name);
const one = (node: Xml | undefined, name: string) => all(node, name)[0];
const attr = (node: Xml | undefined, name: string): string => node?.[':@']?.[name] ?? '';
const text = (node?: Xml): string =>
  !node ? '' : tag(node) === '#text' ? String(node['#text']) : kids(node).map(text).join('');
const field = (node: Xml, name: string) => text(one(node, name)).trim();

// the header being read, for the warnings
let header = '';
const warn = (what: string) => console.warn(`fumadocs-cpp: ${header}: the extractor does not handle ${what}`);

const toPath = (qualified: string) => qualified.replaceAll('::', '/');
const pathOfId = new Map<string, string>();

// the names a declaration refers to
function linksOf(templates: string[], ...nodes: (Xml | undefined)[]): Links {
  const links: Links = {};
  const visit = (node: Xml) => {
    const path = tag(node) === 'ref' ? pathOfId.get(attr(node, 'refid')) : undefined;
    // Doxygen takes a template parameter for the class of the same name
    if (path && !templates.includes(text(node))) links[text(node).split('::').at(-1)!] = path;
    else kids(node).forEach(visit);
  };
  nodes.forEach((node) => node && visit(node));
  return links;
}

function phrasing(nodes: Xml[]): any[] {
  return nodes.flatMap((node): any[] => {
    switch (tag(node)) {
      case '#text':
        return [{ type: 'text', value: String(node['#text']).replaceAll('\n', ' ') }];
      case 'computeroutput':
        return [{ type: 'inlineCode', value: text(node) }];
      case 'bold':
        return [{ type: 'strong', children: phrasing(kids(node)) }];
      case 'ulink':
        return [{ type: 'link', url: attr(node, 'url'), children: phrasing(kids(node)) }];
      case 'ref': {
        const path = pathOfId.get(attr(node, 'refid'));
        const code = { type: 'inlineCode', value: text(node) };
        return [path ? { type: 'link', url: `ref:${path}`, children: [code] } : code];
      }
      case 'linebreak':
        return [{ type: 'break' }];
      default:
        warn(`<${tag(node)}>`);
        return [{ type: 'text', value: text(node) }];
    }
  });
}

function trim(children: any[]) {
  const [first, last] = [children[0], children.at(-1)];
  if (first?.type === 'text') first.value = first.value.trimStart();
  if (last?.type === 'text') last.value = last.value.trimEnd();
  return children;
}

interface Docs {
  blocks: RootContent[];
  params: Map<string, RootContent[]>;
  templateParams: Map<string, RootContent[]>;
  returns: RootContent[];
}

const callouts: Record<string, string> = { note: 'info', warning: 'warn', attention: 'warn' };
const labels: Record<string, string> = { see: 'See also', remark: 'Remarks' };

const listing = (node: Xml): string =>
  tag(node) === 'sp' ? ' ' : tag(node) === '#text' ? String(node['#text']) : kids(node).map(listing).join('');

function paragraph(node: Xml, docs: Docs): RootContent[] {
  const blocks: RootContent[] = [];
  let run: Xml[] = [];
  const flush = () => {
    if (run.some((node) => tag(node) !== '#text' || text(node).trim())) blocks.push({ type: 'paragraph', children: trim(phrasing(run)) });
    run = [];
  };
  for (const child of kids(node)) {
    switch (tag(child)) {
      case 'parameterlist': {
        const kind = attr(child, 'kind');
        const target = kind === 'templateparam' ? docs.templateParams : docs.params;
        for (const item of all(child, 'parameteritem')) {
          const names = all(one(item, 'parameternamelist'), 'parametername').map(text);
          const body = description(one(item, 'parameterdescription'), docs);
          if (kind === 'exception') docs.blocks.push(label(`Throws ${names.join(', ')}`), ...body);
          else for (const name of names) target.set(name, body);
        }
        break;
      }
      case 'simplesect': {
        flush();
        const kind = attr(child, 'kind');
        const body = description(child, docs);
        if (kind === 'return') docs.returns.push(...body);
        else if (kind in callouts) blocks.push(jsx('Callout', { type: callouts[kind] }, body));
        else {
          if (!labels[kind]) warn(`a ${kind} section`);
          blocks.push(label(labels[kind] ?? kind), ...body);
        }
        break;
      }
      case 'xrefsect': {
        flush();
        const body = description(one(child, 'xrefdescription'), docs);
        blocks.push(jsx('Callout', { type: 'warn', title: field(child, 'xreftitle') }, body));
        break;
      }
      case 'itemizedlist':
      case 'orderedlist':
        flush();
        blocks.push({
          type: 'list',
          ordered: tag(child) === 'orderedlist',
          children: all(child, 'listitem').map((item) => ({
            type: 'listItem',
            children: description(item, docs) as any,
          })),
        });
        break;
      case 'programlisting':
        flush();
        blocks.push({ type: 'code', lang: 'cpp', value: all(child, 'codeline').map(listing).join('\n') });
        break;
      default:
        run.push(child);
    }
  }
  flush();
  return blocks;
}

const description = (node: Xml | undefined, docs: Docs): RootContent[] =>
  kids(node).flatMap((child): RootContent[] => {
    if (tag(child) === 'para') return paragraph(child, docs);
    const value = text(child).trim();
    if (!value) return [];
    warn(`<${tag(child)}>`);
    return [{ type: 'paragraph', children: [{ type: 'text', value }] }];
  });

const includeOf = (node: Xml) => attr(one(node, 'location'), 'file');

function docsOf(node: Xml): Docs {
  header = includeOf(node) || header;
  const docs: Docs = { blocks: [], params: new Map(), templateParams: new Map(), returns: [] };
  const body = [
    ...description(one(node, 'briefdescription'), docs),
    ...description(one(node, 'detaileddescription'), docs),
  ];
  docs.blocks.unshift(...body);
  return docs;
}

const templateParams = (node: Xml) =>
  all(one(node, 'templateparamlist'), 'param').map((p) => {
    const [type, name] = [field(p, 'type'), field(p, 'declname')];
    if (name) return { name, type };
    const space = type.lastIndexOf(' ');
    return space < 0 ? { name: type, type: '' } : { name: type.slice(space + 1), type: type.slice(0, space) };
  });

function templateHead(node: Xml) {
  if (!one(node, 'templateparamlist')) return '';
  const params = templateParams(node).map((p) => [p.type, p.name].filter(Boolean).join(' '));
  const requires = field(node, 'requiresclause');
  return `template <${params.join(', ')}>\n${requires ? `    requires ${requires}\n` : ''}`;
}

const templateParameters = (node: Xml, docs: Docs) =>
  templateParams(node).map((p) => ({
    name: p.name,
    annotation: p.type,
    value: '',
    description: docs.templateParams.get(p.name) ?? [],
    links: {},
  }));

function func(member: Xml, qualified: string, outer: string[]): Func {
  const docs = docsOf(member);
  const name = field(member, 'name');
  // only the class's own qualifier, or a template return type before it goes too
  const scope = new RegExp(
    `\\b${qualified.replaceAll('::', '(?:< [^()]*? >)?::')}(?:< [^()]*? >)?::(?=~?\\w+$|operator)`,
  );
  // a constructor, inherited ones included, is named after its qualifier
  const constructs = field(member, 'definition')
    .replace(/< [^()]*? >/g, '')
    .endsWith(`::${name}::${name}`);
  const definition = constructs
    ? field(member, 'definition').replace(/(?:\w+(?:< [^()]*? >)?::)+(?=\w+$)/, '')
    : field(member, 'definition').replace(scope, '');
  // Doxygen lists the constructors of `using Base::Base;` one by one, the header says it once
  if (constructs && !qualified.endsWith(`::${name}`)) {
    const signature = `using ${name}::${name};`;
    const common = { name, kind: 'constructor' as const, include: includeOf(member), isProtected: isProtected(member) };
    return { ...common, signature, links: {}, description: [], parameters: [], returns: null };
  }
  const explicit = attr(member, 'explicit') === 'yes' ? 'explicit ' : '';
  const returns = constructs ? '' : field(member, 'type');
  const constant = constructs && field(member, 'type') === 'constexpr' ? 'constexpr ' : '';
  const args = field(member, 'argsstring').replace(/\s*=\s*(0|default|delete)$/, ' = $1');
  const templates = [...outer, ...templateParams(member).map((p) => p.name)];
  return {
    name,
    kind: constructs ? 'constructor' : 'function',
    include: includeOf(member),
    isProtected: isProtected(member),
    signature: `${templateHead(member)}${explicit}${constant}${definition}${args}`,
    links: linksOf(templates, one(member, 'type'), ...all(member, 'param').map((p) => one(p, 'type'))),
    description: docs.blocks,
    parameters: [
      ...templateParameters(member, docs).filter((p) => p.description.length > 0),
      ...all(member, 'param')
        .filter((p) => one(p, 'declname'))
        .map((p) => ({
          name: field(p, 'declname'),
          annotation: field(p, 'type'),
          value: field(p, 'defval'),
          description: docs.params.get(field(p, 'declname')) ?? [],
          links: linksOf(templates, one(p, 'type')),
        })),
    ],
    returns:
      returns && returns !== 'void'
        ? { annotation: returns, description: docs.returns, links: linksOf(templates, one(member, 'type')) }
        : null,
  };
}

// a comment without @brief has its first paragraph only in the details
const summary = (node: Xml) =>
  (text(one(node, 'briefdescription')).trim() || text(one(one(node, 'detaileddescription'), 'para'))).trim();
const isProtected = (member: Xml) => attr(member, 'prot') === 'protected';
const initializer = (node: Xml) => field(node, 'initializer').replace(/^=\s*/, '');

const attribute = (member: Xml, templates: string[]): Attribute => ({
  name: field(member, 'name'),
  kind: attr(member, 'kind') === 'typedef' ? 'alias' : 'variable',
  include: includeOf(member),
  isProtected: isProtected(member),
  annotation:
    attr(member, 'kind') === 'typedef'
      ? field(member, 'definition').replace(/^using .*? = /, '= ')
      : field(member, 'type'),
  value: initializer(member),
  description: docsOf(member).blocks,
  links: linksOf(templates, one(member, 'type')),
});

const enumeration = (member: Xml, path: string, anchor: string): Class => ({
  kind: 'enum',
  name: field(member, 'name'),
  path,
  anchor,
  include: includeOf(member),
  declaration: `enum ${attr(member, 'strong') === 'yes' ? 'class ' : ''}${field(member, 'name')};`,
  summary: summary(member),
  bases: [],
  templateParameters: [],
  description: docsOf(member).blocks,
  attributes: all(member, 'enumvalue').map((value) => ({
    name: field(value, 'name'),
    kind: 'enumerator' as const,
    include: includeOf(member),
    isProtected: false,
    annotation: '',
    value: initializer(value),
    description: docsOf(value).blocks,
    links: {},
  })),
  functions: [],
});

function macro(member: Xml): Func {
  const docs = docsOf(member);
  const name = field(member, 'name');
  const params = all(member, 'param').map((p) => field(p, 'defname'));
  return {
    name,
    kind: 'macro',
    include: includeOf(member),
    isProtected: false,
    signature: `#define ${name}${one(member, 'param') ? `(${params.join(', ')})` : ''}`,
    links: {},
    description: docs.blocks,
    parameters: params
      .filter(Boolean)
      .map((param) => ({ name: param, annotation: '', value: '', description: docs.params.get(param) ?? [], links: {} })),
    returns: null,
  };
}

const supportLine = (specializations?: Set<string>): RootContent[] =>
  specializations
    ? [
        {
          type: 'paragraph',
          children: [...specializations].flatMap((value, i) => [
            { type: 'text' as const, value: i ? ' and ' : 'Supports ' },
            { type: 'inlineCode' as const, value },
          ]),
        },
      ]
    : [];

export function extract(include: string, doxygen: string): Api {
  const work = mkdtempSync(join(tmpdir(), 'fumadocs-cpp-'));
  const posix = (path: string) => resolve(path).replaceAll('\\', '/');
  const config = [
    `INPUT = "${posix(join(include, 'endstone'))}"`,
    `STRIP_FROM_PATH = "${posix(include)}"`,
    `OUTPUT_DIRECTORY = "${posix(work)}"`,
    // the preprocessor reads a macro's definition through the #include
    `INCLUDE_PATH = "${posix(include)}"`,
    // show what ENDSTONE_EVENT declares rather than a call of it
    'MACRO_EXPANSION = YES',
    'EXCLUDE_SYMBOLS = endstone::detail::JoinView endstone::ItemStack::Impl endstone::core',
    'EXTRACT_ALL = YES',
    'RECURSIVE = YES',
    'GENERATE_XML = YES',
    'GENERATE_HTML = NO',
    'GENERATE_LATEX = NO',
    'QUIET = YES',
    'WARNINGS = NO',
    'WARN_IF_DOC_ERROR = NO',
    'WARN_IF_INCOMPLETE_DOC = NO',
  ];
  execFileSync(doxygen, ['-'], { input: config.join('\n'), stdio: ['pipe', 'ignore', 'inherit'] });

  const parser = new XMLParser({
    preserveOrder: true,
    parseTagValue: false,
    ignoreAttributes: false,
    attributeNamePrefix: '',
    trimValues: false,
  });
  const root = (file: string, name: string): Xml =>
    parser.parse(readFileSync(join(work, 'xml', `${file}.xml`), 'utf8')).find((node: Xml) => tag(node) === name);

  const listed = all(root('index', 'doxygenindex'), 'compound').map((compound) => ({
    id: attr(compound, 'refid'),
    kind: attr(compound, 'kind'),
    qualified: field(compound, 'name'),
    members: all(compound, 'member'),
  }));
  const compounds = listed
    .filter((c) => ['namespace', 'class', 'struct'].includes(c.kind) && c.qualified.startsWith('endstone'));
  if (compounds.length === 0) throw new Error(`Doxygen found nothing under ${include}`);
  for (const { id, kind, qualified } of listed) {
    if (!['union', 'concept'].includes(kind) || !qualified.startsWith('endstone::')) continue;
    header = includeOf(one(root(id, 'doxygen'), 'compounddef'));
    warn(`the ${kind} ${qualified}`);
  }
  for (const compound of compounds) {
    const namespace = compound.kind === 'namespace';
    // a namespace has no entry of its own to link to
    if (!namespace) pathOfId.set(compound.id, toPath(compound.qualified));
    for (const member of compound.members) {
      const name = field(member, 'name');
      if (attr(member, 'kind') === 'enum') {
        pathOfId.set(attr(member, 'refid'), toPath(`${compound.qualified}::${name}`));
      } else if (attr(member, 'kind') === 'typedef') {
        pathOfId.set(attr(member, 'refid'), `${namespace ? 'endstone' : toPath(compound.qualified)}#${name}`);
      }
    }
  }

  // a std::formatter or std::hash specialization is a line on the class it serves
  const supports = new Map<string, Set<string>>();
  for (const compound of listed) {
    const match = /^std::(formatter|hash)< (endstone::[\w:]+)/.exec(compound.qualified);
    if (!match) continue;
    const specializations = supports.get(match[2]) ?? new Set();
    supports.set(match[2], specializations.add(match[1] === 'formatter' ? 'std::format' : 'std::hash'));
  }

  const folders: Api = {};
  const folderOf = ({ include }: { include: string }) =>
    (folders[include.split('/').slice(0, -1).slice(0, 2).join('/')] ??= { classes: [], attributes: [], functions: [], macros: [] });
  const namespaces = compounds.filter((c) => c.kind === 'namespace').map((c) => `${c.qualified}::`);
  const anchorOf = (qualified: string) =>
    qualified.slice(Math.max(...namespaces.filter((n) => qualified.startsWith(n)).map((n) => n.length)));
  for (const { id, kind, qualified } of compounds) {
    const node = one(root(id, 'doxygen'), 'compounddef');
    // the functions of endstone::detail are internal, its builders are not
    const sections = qualified === 'endstone::detail' ? [] : all(node, 'sectiondef');
    const members = sections
      .flatMap((section) => all(section, 'memberdef'))
      .filter((member) => attr(member, 'prot') !== 'private');
    const ofKind = (...kinds: string[]) => members.filter((m) => kinds.includes(attr(m, 'kind')));
    const templates = templateParams(node).map((p) => p.name);
    const declared = ofKind('function', 'friend')
      .filter((m) => field(m, 'argsstring'))
      .map((m) => func(m, qualified, templates));
    // inherited constructors come out as the same line
    const functions = [...new Map(declared.map((item) => [item.signature, item])).values()];
    const attributes = ofKind('variable', 'typedef').map((m) => attribute(m, templates));
    for (const member of ofKind('enum')) {
      const name = `${qualified}::${field(member, 'name')}`;
      folderOf({ include: includeOf(member) }).classes.push(enumeration(member, toPath(name), anchorOf(name)));
    }
    if (kind === 'namespace') {
      attributes.forEach((item) => folderOf(item).attributes.push(item));
      functions.forEach((item) => folderOf(item).functions.push(item));
      continue;
    }
    const docs = docsOf(node);
    const include = includeOf(node);
    const name = qualified.split('::').at(-1)!;
    folderOf({ include }).classes.push({
      kind: kind as Class['kind'],
      name,
      path: toPath(qualified),
      anchor: anchorOf(qualified),
      include,
      declaration: `${templateHead(node)}${kind} ${name};`,
      summary: summary(node),
      bases: all(node, 'basecompoundref').map((base) => ({
        name: text(base).replaceAll('< ', '<').replaceAll(' >', '>'),
        path: pathOfId.get(attr(base, 'refid')) ?? null,
      })),
      templateParameters: templateParameters(node, docs),
      description: [...docs.blocks, ...supportLine(supports.get(qualified))],
      attributes,
      functions,
    });
  }

  // Doxygen documents a macro with its header
  for (const { id } of listed.filter((c) => c.kind === 'file')) {
    all(one(root(id, 'doxygen'), 'compounddef'), 'sectiondef')
      .flatMap((section) => all(section, 'memberdef'))
      .filter((member) => attr(member, 'kind') === 'define')
      .map(macro)
      .forEach((item) => folderOf(item).macros.push(item));
  }

  rmSync(work, { recursive: true, force: true });
  return folders;
}

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { XMLParser } from 'fast-xml-parser';
import type { RootContent } from 'mdast';
import { callout } from '../api-reference/jsx.mts';
import type { Api, Attribute, Class, Func, Links, Page, Parameter, Typed } from '../api-reference/types.ts';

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

// the namespaces the reference documents
const documented = ['endstone', 'endstone::nbt'];

const toPath = (qualified: string) => qualified.replaceAll('::', '/');
const pathOfId = new Map<string, string>();

// the names a declaration refers to
function linksOf(templates: string[], ...nodes: (Xml | undefined)[]): Links {
  const links: Links = {};
  const visit = (node: Xml) => {
    const path = tag(node) === 'ref' ? pathOfId.get(attr(node, 'refid')) : undefined;
    // Doxygen takes a template parameter for the class of the same name
    if (path && !templates.includes(text(node))) links[text(node).split('::').at(-1)!] = `ref:${path}`;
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
  throws: Typed[];
}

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
          const names = all(one(item, 'parameternamelist'), 'parametername');
          const body = description(one(item, 'parameterdescription'), docs);
          for (const name of names) {
            if (kind === 'exception') docs.throws.push({ annotation: tidy(text(name)), description: body, links: linksOf([], name) });
            else target.set(text(name), body);
          }
        }
        break;
      }
      case 'simplesect': {
        flush();
        const kind = attr(child, 'kind');
        const body = description(child, docs);
        if (kind === 'return') docs.returns.push(...body);
        else blocks.push(callout(kind, body));
        break;
      }
      case 'xrefsect': {
        flush();
        const body = description(one(child, 'xrefdescription'), docs);
        blocks.push(callout(field(child, 'xreftitle'), body));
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
  const docs: Docs = { blocks: [], params: new Map(), templateParams: new Map(), returns: [], throws: [] };
  const body = [
    ...description(one(node, 'briefdescription'), docs),
    ...description(one(node, 'detaileddescription'), docs),
  ];
  docs.blocks.unshift(...body);
  return docs;
}

const templateParams = (node: Xml) =>
  all(one(node, 'templateparamlist'), 'param').map((p) => {
    const [type, name, value] = [tidy(field(p, 'type')), field(p, 'declname'), tidy(field(p, 'defval'))];
    if (name) return { name, type, value };
    const space = type.lastIndexOf(' ');
    return { name: type.slice(space + 1), type: type.slice(0, Math.max(space, 0)), value };
  });

const templateParameters = (node: Xml, docs: Docs): Parameter[] =>
  templateParams(node).map((p) => ({
    name: p.name,
    annotation: p.type,
    value: p.value,
    description: docs.templateParams.get(p.name) ?? [],
    links: {},
  }));

// Doxygen writes "NotNull< Player > &", the headers "NotNull<Player> &"
const tidy = (code: string) =>
  code
    .replace(/\bendstone::/g, '')
    .replace(/(\w)< /g, '$1<')
    .replace(/ >(?! \d)/g, '>');

function declare(type: string, name: string) {
  // the name of a pointer to a function goes inside its type
  const pointer = /^(\w+)(\((?:\w+::)*\*)(\)\(.*)$/.exec(type);
  if (pointer) return `${pointer[1]} ${pointer[2]}${name}${pointer[3]}`;
  return /[&*](\.\.\.)?$/.test(type) ? `${type}${name}` : [type, name].filter(Boolean).join(' ');
}

function parameter(node: Xml) {
  const value = tidy(field(node, 'defval'));
  return `${declare(tidy(field(node, 'type')), field(node, 'declname'))}${value && ` = ${value}`}`;
}

function templateHead(node: Xml) {
  const list = one(node, 'templateparamlist');
  if (!list) return '';
  const requires = tidy(field(node, 'requiresclause'));
  return `template <${all(list, 'param').map(parameter).join(', ')}>\n${requires && `    requires ${requires}\n`}`;
}

// one parameter per line when the declaration is longer than mkdocstrings' `line_length`
function wrap(start: string, parameters: string[], end: string) {
  const line = `${start}(${parameters.join(', ')})${end}`;
  if (line.length < 60 || parameters.length === 0) return line;
  return `${start}(\n${parameters.map((item) => `    ${item}`).join(',\n')}\n)${end}`;
}

function func(member: Xml, qualified: string, outer: string[]): Func {
  const docs = docsOf(member);
  const name = field(member, 'name');
  const definition = field(member, 'definition');
  // a constructor, inherited ones included, is named after its qualifier
  const constructs = definition.replace(/< [^()]*? >/g, '').endsWith(`::${name}::${name}`);
  // Doxygen lists the constructors of `using Base::Base;` one by one, the header says it once
  if (constructs && !qualified.endsWith(`::${name}`)) {
    const signature = `using ${name}::${name};`;
    const common = { name, kind: 'constructor' as const, isProtected: isProtected(member) };
    return { ...common, signature, links: {}, description: [], parameters: [], returns: null };
  }
  // Doxygen gives a constexpr constructor the type "constexpr"
  const returns = constructs ? '' : tidy(field(member, 'type'));
  const start = [
    attr(member, 'kind') === 'friend' && 'friend',
    attr(member, 'static') === 'yes' && 'static',
    // the attribute "virt" is also set on an override that does not say it
    definition.startsWith('virtual ') && 'virtual',
    attr(member, 'constexpr') === 'yes' && 'constexpr',
    attr(member, 'explicit') === 'yes' && 'explicit',
    declare(returns, name),
  ];
  const args = field(member, 'argsstring');
  let end = tidy(args.slice(args.lastIndexOf(')') + 1)).replace(/\s*=\s*/, ' = ');
  // Doxygen leaves it out of some functions that are defined away from their declaration
  if (attr(member, 'noexcept') === 'yes' && !end.includes('noexcept')) end = end.replace(/(?= =|$)/, ' noexcept');
  const templates = [...outer, ...templateParams(member).map((p) => p.name)];
  return {
    name,
    kind: constructs ? 'constructor' : 'function',
    isProtected: isProtected(member),
    signature: `${templateHead(member)}${wrap(start.filter(Boolean).join(' '), all(member, 'param').map(parameter), end)}`,
    links: linksOf(templates, one(member, 'type'), ...all(member, 'param').map((p) => one(p, 'type'))),
    description: docs.blocks,
    templateParameters: templateParameters(member, docs).filter((p) => p.description.length > 0),
    parameters: all(member, 'param')
      .filter((p) => one(p, 'declname'))
      .map((p) => ({
        name: field(p, 'declname'),
        annotation: tidy(field(p, 'type')),
        value: tidy(field(p, 'defval')),
        description: docs.params.get(field(p, 'declname')) ?? [],
        links: linksOf(templates, one(p, 'type')),
      })),
    throws: docs.throws,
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

function attribute(member: Xml, templates: string[]): Attribute {
  const name = field(member, 'name');
  const isAlias = attr(member, 'kind') === 'typedef';
  // the definition of an alias keeps the line breaks of the header
  const type = tidy(isAlias ? field(member, 'definition').replace(/^using .*? = /, '') : field(member, 'type'));
  const value = initializer(member);
  return {
    name,
    kind: isAlias ? 'alias' : 'variable',
    isProtected: isProtected(member),
    annotation: isAlias ? `= ${type}` : type,
    value,
    declaration: isAlias
      ? `using ${name} = ${type};`
      : `${declare(type, name)}${value && (value.startsWith('{') ? value : ` = ${value}`)};`,
    description: docsOf(member).blocks,
    links: linksOf(templates, one(member, 'type')),
  };
}

const withInclude = (node: Xml, declaration: string) =>
  [`#include <${includeOf(node)}>`, declaration].filter(Boolean).join('\n\n');

const enumeration = (member: Xml, path: string, anchor: string): Class => ({
  kind: 'enum',
  name: field(member, 'name'),
  path,
  anchor,
  declaration: withInclude(member, ''),
  summary: summary(member),
  bases: [],
  ancestors: [],
  templateParameters: [],
  description: docsOf(member).blocks,
  attributes: all(member, 'enumvalue').map((value) => ({
    name: field(value, 'name'),
    kind: 'enumerator' as const,
    isProtected: false,
    annotation: '',
    value: initializer(value),
    declaration: '',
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
    isProtected: false,
    signature: `#define ${name}${one(member, 'param') ? `(${params.join(', ')})` : ''}`,
    links: {},
    description: [{ type: 'code', lang: 'cpp', value: `#include <${includeOf(member)}>` }, ...docs.blocks],
    parameters: params
      .filter(Boolean)
      .map((param) => ({ name: param, annotation: '', value: '', description: docs.params.get(param) ?? [], links: {} })),
    returns: null,
  };
}

// every ancestor, following a base that is a template argument, as in Cancellable<PlayerEvent>
function findAncestors(classes: Map<string, Class>, templates: Map<string, string[]>, cls: Class) {
  const found: string[] = [];
  const queue = cls.bases.map((base) => base.name);
  for (const base of queue) {
    const args = base.endsWith('>') ? base.slice(base.indexOf('<') + 1, -1).split(',') : [];
    const path = base.replace(/<.*>/, '').replaceAll('::', '/');
    const parent = classes.get(path) ?? classes.get(`endstone/${path}`);
    if (!parent || found.includes(parent.path)) continue;
    found.push(parent.path);
    const params = templates.get(parent.path)!;
    queue.push(...parent.bases.map(({ name }) => args[params.indexOf(name)]?.trim() ?? name));
  }
  return found;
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
    'MACRO_EXPANSION = YES',
    // it declares the same two members in every event class
    'PREDEFINED = "ENDSTONE_EVENT(type)="',
    'EXCLUDE_PATTERNS = */detail/*',
    'EXCLUDE_SYMBOLS = endstone::ItemStack::Impl',
    'EXTRACT_ALL = YES',
    'AUTOLINK_SUPPORT = NO',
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
  const namespaces = listed.filter((c) => c.kind === 'namespace').map((c) => c.qualified);
  // the innermost namespace of a compound, itself for a namespace
  const namespaceOf = (qualified: string) =>
    namespaces.filter((name) => `${qualified}::`.startsWith(`${name}::`)).sort((a, b) => b.length - a.length)[0];
  const inScope = listed.filter((c) => documented.includes(namespaceOf(c.qualified)));
  const compounds = inScope.filter((c) => ['namespace', 'class', 'struct'].includes(c.kind));
  if (compounds.length === 0) throw new Error(`Doxygen found nothing under ${include}`);
  for (const { id, kind, qualified } of inScope) {
    if (!['union', 'concept'].includes(kind)) continue;
    header = includeOf(one(root(id, 'doxygen'), 'compounddef'));
    warn(`the ${kind} ${qualified}`);
  }
  const types = new Set(compounds.filter((c) => c.kind !== 'namespace').map((c) => c.qualified));
  for (const compound of compounds) {
    const namespace = compound.kind === 'namespace';
    // a namespace has no entry of its own to link to
    if (!namespace) pathOfId.set(compound.id, toPath(compound.qualified));
    for (const member of compound.members) {
      const name = field(member, 'name');
      if (attr(member, 'kind') === 'enum') {
        pathOfId.set(attr(member, 'refid'), toPath(`${compound.qualified}::${name}`));
      } else if (attr(member, 'kind') === 'typedef') {
        pathOfId.set(attr(member, 'refid'), `${namespace ? '' : toPath(compound.qualified)}#${name}`);
      } else {
        // Doxygen can refer to a class by its constructor or by a friend declaration of it
        const type = attr(member, 'kind') === 'friend' ? `${namespaceOf(compound.qualified)}::${name}` : compound.qualified;
        if (types.has(type) && type.endsWith(`::${name}`)) pathOfId.set(attr(member, 'refid'), toPath(type));
      }
    }
  }

  // a formatter or std::hash specialization is a line on the class it serves
  const supports = new Map<string, Set<string>>();
  for (const compound of listed) {
    const match = /^(fmt|std)::(formatter|hash)< (endstone::[\w:]+)/.exec(compound.qualified);
    if (!match) continue;
    const specializations = supports.get(match[3]) ?? new Set();
    supports.set(match[3], specializations.add(`${match[1]}::${match[2] === 'formatter' ? 'format' : 'hash'}`));
  }

  const folders: Record<string, Page> = {};
  // the page of the folder a declaration's header is in
  const folderOf = (node: Xml) => {
    const names = includeOf(node).split('/').slice(0, -1);
    return (folders[names.join('/')] ??= { title: names.at(-1)!, classes: [], attributes: [], functions: [], macros: [] });
  };
  // a type is called by its name from `endstone`, as in nbt::Tag
  const anchorOf = (qualified: string) => qualified.slice(documented[0].length + 2);
  // its declaration names it alone when it is in `endstone` itself
  const declaredAs = (qualified: string) =>
    namespaceOf(qualified) === documented[0] ? qualified.split('::').at(-1)! : anchorOf(qualified);
  const classes = new Map<string, Class>();
  const templatesOf = new Map<string, string[]>();
  const addClass = (node: Xml, cls: Class) => {
    folderOf(node).classes.push(cls);
    classes.set(cls.path, cls);
    templatesOf.set(cls.path, templateParams(node).map((p) => p.name));
  };
  for (const { id, kind, qualified } of compounds) {
    const node = one(root(id, 'doxygen'), 'compounddef');
    const members = all(node, 'sectiondef')
      .flatMap((section) => all(section, 'memberdef'))
      .filter((member) => attr(member, 'prot') !== 'private');
    const ofKind = (...kinds: string[]) => members.filter((m) => kinds.includes(attr(m, 'kind')));
    const templates = templateParams(node).map((p) => p.name);
    for (const member of ofKind('enum')) {
      const name = `${qualified}::${field(member, 'name')}`;
      addClass(member, enumeration(member, toPath(name), anchorOf(name)));
    }
    const functions = ofKind('function', 'friend').filter((m) => field(m, 'argsstring'));
    const attributes = ofKind('variable', 'typedef');
    if (kind === 'namespace') {
      attributes.forEach((m) => folderOf(m).attributes.push(attribute(m, templates)));
      functions.forEach((m) => folderOf(m).functions.push(func(m, qualified, templates)));
      continue;
    }
    const docs = docsOf(node);
    const name = qualified.split('::').at(-1)!;
    // inherited constructors come out as the same line
    const unique = new Map(functions.map((m) => func(m, qualified, templates)).map((item) => [item.signature, item]));
    addClass(node, {
      kind: kind as Class['kind'],
      name,
      path: toPath(qualified),
      anchor: anchorOf(qualified),
      declaration: withInclude(node, one(node, 'templateparamlist') ? `${templateHead(node)}${kind} ${declaredAs(qualified)};` : ''),
      summary: summary(node),
      bases: all(node, 'basecompoundref')
        .filter((base) => attr(base, 'prot') === 'public')
        .map((base) => {
          const path = pathOfId.get(attr(base, 'refid'));
          return { name: tidy(text(base)), url: path ? `ref:${path}` : null };
        }),
      ancestors: [],
      templateParameters: templateParameters(node, docs),
      description: [...docs.blocks, ...supportLine(supports.get(qualified))],
      attributes: attributes.map((m) => attribute(m, templates)),
      functions: [...unique.values()],
    });
  }
  for (const cls of classes.values()) {
    cls.functions = cls.functions.filter((item) => !(item.name.startsWith('~') && item.description.length === 0));
  }
  for (const cls of classes.values()) cls.ancestors = findAncestors(classes, templatesOf, cls);

  // Doxygen documents a macro with its header
  for (const { id } of listed.filter((c) => c.kind === 'file')) {
    all(one(root(id, 'doxygen'), 'compounddef'), 'sectiondef')
      .flatMap((section) => all(section, 'memberdef'))
      .filter((member) => attr(member, 'kind') === 'define')
      .forEach((m) => folderOf(m).macros.push(macro(m)));
  }

  rmSync(work, { recursive: true, force: true });
  return folders;
}

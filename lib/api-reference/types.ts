import type { RootContent } from 'mdast';

export type Language = 'cpp' | 'python';

// the words of a signature that link, each to "ref:<path of an entry>" or a web address
export type Links = Record<string, string>;

export interface Parameter {
  name: string;
  annotation: string;
  value: string;
  description: RootContent[];
  links: Links;
}

export interface Attribute extends Parameter {
  kind: 'alias' | 'variable' | 'enumerator' | 'attribute';
  // shown after the name, as "property" and "writable"
  labels?: string[];
  // the code block of its entry, with its type and value
  declaration: string;
  isProtected: boolean;
  returns?: Typed;
  throws?: Typed[];
}

// a type and what is said about it: what a function returns, or one exception and when it is thrown
export interface Typed {
  annotation: string;
  description: RootContent[];
  links: Links;
}

export interface Func {
  name: string;
  kind: 'function' | 'constructor' | 'macro';
  // shown after the name, as "staticmethod"
  labels?: string[];
  isProtected: boolean;
  signature: string;
  links: Links;
  description: RootContent[];
  parameters: Parameter[];
  // the annotation is what bounds or constrains it, the value its default
  templateParameters?: Parameter[];
  throws?: Typed[];
  returns: Typed | null;
}

export interface Class {
  kind: 'class' | 'struct' | 'enum';
  name: string;
  path: string;
  anchor: string;
  // empty where the language shows none
  declaration: string;
  summary: string;
  bases: { name: string; url: string | null; title?: string }[];
  // the paths of the classes it inherits members from, nearest first
  ancestors: string[];
  templateParameters: Parameter[];
  description: RootContent[];
  attributes: Attribute[];
  functions: Func[];
}

export interface Page {
  title: string;
  classes: Class[];
  attributes: Attribute[];
  functions: Func[];
  macros: Func[];
  description?: RootContent[];
  // what the ids of the free declarations start with, and their headings leave out
  scope?: string;
}

// by the path of the page under the reference, as in "endstone/event/player"
export type Api = Record<string, Page>;

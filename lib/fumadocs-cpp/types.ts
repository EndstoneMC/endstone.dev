import type { RootContent } from 'mdast';

export type Links = Record<string, string>;

export interface Parameter {
  name: string;
  annotation: string;
  value: string;
  description: RootContent[];
  links: Links;
}

export interface Attribute extends Parameter {
  kind: 'alias' | 'variable' | 'enumerator';
  include: string;
  isProtected: boolean;
}

export interface Func {
  name: string;
  kind: 'function' | 'constructor' | 'macro';
  include: string;
  isProtected: boolean;
  signature: string;
  links: Links;
  description: RootContent[];
  parameters: Parameter[];
  returns: { annotation: string; description: RootContent[]; links: Links } | null;
}

export interface Class {
  kind: 'class' | 'struct' | 'enum';
  name: string;
  path: string;
  anchor: string;
  include: string;
  declaration: string;
  summary: string;
  bases: { name: string; path: string | null }[];
  templateParameters: Parameter[];
  description: RootContent[];
  attributes: Attribute[];
  functions: Func[];
}

// by include folder
export type Api = Record<string, { classes: Class[]; attributes: Attribute[]; functions: Func[]; macros: Func[] }>;

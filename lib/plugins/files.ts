import fs from 'node:fs';
import path from 'node:path';
import {
  type Entry,
  entrySchema,
  type Record,
  recordSchema,
  slugSchema,
  type Status,
  statusSchema,
} from './schema.ts';

const registry = path.join(process.cwd(), 'registry');
const read = (file: string) => JSON.parse(fs.readFileSync(path.join(registry, file), 'utf8'));
const write = (file: string, value: unknown) =>
  fs.writeFileSync(path.join(registry, file), `${JSON.stringify(value, null, 2)}\n`);
const has = (file: string) => fs.existsSync(path.join(registry, file));

const names = (directory: string) =>
  fs
    .readdirSync(path.join(registry, directory))
    .filter((name) => name.endsWith('.json'))
    .map((name) => name.slice(0, -'.json'.length))
    .sort();

export const entrySlugs = () => names('plugins');
export const recordSlugs = () => names('data');

export function readEntry(slug: string): Entry {
  slugSchema.parse(slug);
  return entrySchema.parse(read(`plugins/${slug}.json`));
}

export const readRecord = (slug: string): Record | undefined =>
  has(`data/${slug}.json`) ? recordSchema.parse(read(`data/${slug}.json`)) : undefined;

export const writeRecord = (slug: string, record: Record) =>
  write(`data/${slug}.json`, recordSchema.parse(record));

export const removeRecord = (slug: string) =>
  fs.rmSync(path.join(registry, `data/${slug}.json`));

export const readStatus = (): Status | undefined =>
  has('status.json') ? statusSchema.parse(read('status.json')) : undefined;

export const writeStatus = (status: Status) => write('status.json', statusSchema.parse(status));

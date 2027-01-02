import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { z } from 'zod';
import { entrySlugs, readEntry, readRecord } from '../../lib/plugins/files.ts';
import { collect, newest } from './collect.mjs';

const wanted = process.argv.slice(2).map((file) => path.basename(file, '.json'));
const problems = [];
const report = (slug, problem) => problems.push(`registry/plugins/${slug}.json: ${problem}`);
const entries = new Map();

for (const slug of entrySlugs()) {
  try {
    entries.set(slug, readEntry(slug));
    readRecord(slug);
  } catch (error) {
    report(slug, error instanceof z.ZodError ? z.prettifyError(error) : error.message);
  }
}

const first = new Map();
for (const [slug, { id, name }] of entries) {
  for (const value of [id, name.toLowerCase()]) {
    if (first.has(value)) report(slug, `${value} is already used by ${first.get(value)}`);
    first.set(value, slug);
  }
}

for (const slug of wanted) {
  const entry = entries.get(slug);
  if (!entry) {
    report(slug, 'there is no valid entry with this name');
    continue;
  }
  const base = spawnSync('git', ['show', `HEAD^1:registry/plugins/${slug}.json`], { encoding: 'utf8' });
  if (base.status === 0 && JSON.parse(base.stdout).id !== entry.id) report(slug, 'the id changed');
  try {
    const record = await collect(entry);
    const latest = newest(record);
    if (!record.license) report(slug, 'the repository has no licence that GitHub recognises');
    if (!latest) report(slug, 'no release that is 3 days old has a .whl, .dll or .so plugin file');
    else console.log(slug, JSON.stringify(latest, null, 2));
  } catch (error) {
    report(slug, error.message);
  }
}

for (const problem of problems) console.error(problem);
if (problems.length > 0) process.exitCode = 1;
else console.log(`${entries.size} entries are valid`);

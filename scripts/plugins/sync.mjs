import {
  entrySlugs,
  readEntry,
  readRecord,
  readStatus,
  recordSlugs,
  removeRecord,
  writeRecord,
  writeStatus,
} from '../../lib/plugins/files.ts';
import { collect } from './collect.mjs';

const slugs = entrySlugs();
const previous = readStatus();
const checked = new Date().toISOString();
const failed = {};
const results = new Map();

for (const slug of slugs) {
  try {
    results.set(slug, await collect(readEntry(slug), readRecord(slug)));
    console.log(slug);
  } catch (error) {
    failed[slug] = previous?.failed[slug] ?? previous?.checked ?? checked;
    console.error(`${slug}: ${error.message}`);
  }
}

if (results.size === 0) throw new Error('No plugin could be read, nothing was written');

for (const [slug, record] of results) writeRecord(slug, record);
for (const slug of recordSlugs()) if (!slugs.includes(slug)) removeRecord(slug);
writeStatus({ checked, failed });

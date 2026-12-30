import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { repository } from './gh-pages.mjs';

const origin = new URL(process.argv[2]).origin;
const replaced = /^([^/]+\/)?404\.html$/;
// these pages are generated anew, with other titles and anchors, and source listings open on GitHub
const generated = /^(v0\.11|stable)\/reference\//;

const home = await fetch(origin);
const commit = home.headers.get('x-gh-pages-commit');
if (!home.ok || !commit) throw new Error(`${origin} answered ${home.status}, X-Gh-Pages-Commit: ${commit}`);

const clone = fs.mkdtempSync(path.join(os.tmpdir(), 'gh-pages-'));
const git = (...args) => execFileSync('git', ['-C', clone, ...args], { maxBuffer: Infinity });
git('init', '--quiet');
git('fetch', '--quiet', '--depth=1', repository, commit);

const files = new Map();
for (const entry of git('ls-tree', '-r', '-z', commit).toString().split('\0').filter(Boolean)) {
  const [info, file] = entry.split('\t');
  const [mode, , hash] = info.split(' ');
  files.set(file, { mode, hash });
}
for (const [link, { mode, hash }] of files) {
  if (mode !== '120000') continue;
  files.delete(link);
  const target = `${git('cat-file', 'blob', hash)}/`;
  for (const [file, entry] of [...files]) {
    if (file.startsWith(target)) files.set(`${link}/${file.slice(target.length)}`, entry);
  }
}
files.delete('index.html');

const ids = (html) => new Set([...html.toString().matchAll(/\sid=["']?(?!__)([^"'\s>]+)/g)].map((match) => match[1]));

function heading(html) {
  const [, content = ''] = html.toString().match(/<h1[^>]*>(.*?)<\/h1>/s) ?? [];
  return content
    .replace(/<a class="headerlink".*?<\/a>|<button.*?<\/button>/gs, '')
    .replace(/<[^>]+>/g, '')
    .trim();
}

async function open(url) {
  for (let redirects = 0; redirects <= 3; redirects++) {
    const response = await fetch(url, { redirect: 'manual' });
    const body = Buffer.from(await response.arrayBuffer());
    const location = response.headers.get('location');
    if (!location) return { response, body, redirected: redirects > 0 };
    url = new URL(location, url);
    if (url.origin !== origin) return { external: url.href };
  }
  throw new Error('redirects too often');
}

const failures = [];
const lostAnchors = [];

async function check([file, { hash }]) {
  const url = new URL(file.replace(/(^|\/)index\.html$/, '$1'), `${origin}/`);
  try {
    const bareUrl = new URL(url.pathname.replace(/\/$/, ''), origin);
    const { response, body, redirected, external } = await open(url);
    if (external) {
      if (!generated.test(file)) throw new Error(`redirects to ${external}`);
      const bare = await open(bareUrl);
      if (bare.external !== external) throw new Error(`opens ${bare.external ?? bare.response.url} without the final slash`);
      return;
    }
    if (response.status !== 200) throw new Error(`status ${response.status}`);
    if (createHash('sha1').update(`blob ${body.length}\0`).update(body).digest('hex') === hash) return;
    const movedPage = redirected && file.endsWith('.html') && response.headers.get('content-type')?.startsWith('text/html');
    if (!movedPage) throw new Error('different content');
    const bare = await open(bareUrl);
    if (bare.response?.url !== response.url) {
      throw new Error(`opens ${bare.external ?? bare.response.url} without the final slash`);
    }
    if (generated.test(file)) return;
    const oldPage = git('cat-file', 'blob', hash);
    if (heading(body) !== heading(oldPage)) {
      throw new Error(`redirects to "${heading(body)}", not "${heading(oldPage)}"`);
    }
    const kept = ids(body);
    for (const id of ids(oldPage)) {
      if (!kept.has(id)) lostAnchors.push(`${url.pathname}#${id}`);
    }
  } catch (error) {
    failures.push(`${url.pathname}: ${error.cause?.message ?? error.message}`);
  }
}

const queue = [...files].filter(([file]) => !replaced.test(file));
const total = queue.length;
await Promise.all(Array.from({ length: 3 }, async () => {
  while (queue.length) await check(queue.pop());
}));
fs.rmSync(clone, { recursive: true, force: true });

for (const anchor of lostAnchors.sort()) console.log(`lost anchor ${anchor}`);
for (const failure of failures.sort()) console.log(`FAIL ${failure}`);
console.log(`${total} URLs at ${commit}: ${failures.length} failed, ${lostAnchors.length} anchors lost`);
process.exitCode = failures.length ? 1 : 0;

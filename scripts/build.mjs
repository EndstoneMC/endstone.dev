import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { siteUrl } from '../lib/shared.ts';
import { latestVersion, referenceVersions } from '../lib/version.ts';
import { site } from './gh-pages.mjs';

const root = path.join(import.meta.dirname, '..');
const inSite = (...names) => path.join(site, ...names);

const versions = JSON.parse(fs.readFileSync(inSite('versions.json'), 'utf8'));
for (const { version } of versions) fs.rmSync(inSite(version, '404.html'));
for (const name of ['latest', 'stable']) fs.rmSync(inSite(name), { recursive: true });

const commit = execFileSync('git', ['-C', site, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
fs.rmSync(inSite('.git'), { recursive: true, force: true });
fs.rmSync(inSite('index.html'));
const hidden = referenceVersions.filter((version) => version !== latestVersion).flatMap((version) => [
  `/${version}/*`,
  `/docs/${version}/*`,
  `/llms.mdx/docs/${version}*`,
]).concat(...['cpp', 'python'].flatMap((language) => [`/docs/${language}/dev/*`, `/llms.mdx/docs/${language}/dev*`]));
fs.writeFileSync(
  inSite('_headers'),
  `/*
  Access-Control-Allow-Origin: *
  Strict-Transport-Security: max-age=31556952
  X-Gh-Pages-Commit: ${commit}

/:version/objects.inv
  Content-Type: application/octet-stream

/api/v1/plugins/*
  Content-Type: application/json

${hidden.map((address) => `${address}
  X-Robots-Tag: noindex
`).join('\n')}
/llms.mdx/docs/changelog.md
  Link: <${siteUrl}/docs/changelog/>; rel="canonical"

/llms.mdx/docs/${latestVersion}/*.md
  Link: <${siteUrl}/docs/${latestVersion}/:splat/>; rel="canonical"

https://:version.:subdomain.workers.dev/*
  X-Robots-Tag: noindex
`,
);

const out = path.join(root, 'out');
for (const name of fs.readdirSync(out)) {
  fs.cpSync(path.join(out, name), inSite(name), {
    recursive: true,
    force: false,
    errorOnExist: true,
  });
}

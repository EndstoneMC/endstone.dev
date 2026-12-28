import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { siteUrl } from '../lib/shared.ts';
import { latestVersion } from '../lib/version.ts';
import config from '../wrangler.json' with { type: 'json' };
import { repository } from './gh-pages.mjs';

const root = path.join(import.meta.dirname, '..');
const site = path.join(root, config.assets.directory);
const inSite = (...names) => path.join(site, ...names);

fs.rmSync(site, { recursive: true, force: true });
execFileSync(
  'git',
  [
    'clone',
    '--depth=1',
    '--branch=gh-pages',
    '--config=core.autocrlf=false',
    '--config=core.symlinks=false',
    repository,
    site,
  ],
  { stdio: 'inherit' },
);

const versions = JSON.parse(fs.readFileSync(inSite('versions.json'), 'utf8'));
for (const { version, aliases } of versions) {
  fs.rmSync(inSite(version, '404.html'));
  for (const alias of aliases) {
    fs.rmSync(inSite(alias));
    fs.cpSync(inSite(version), inSite(alias), { recursive: true });
  }
}

const commit = execFileSync('git', ['-C', site, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
fs.rmSync(inSite('.git'), { recursive: true, force: true });
fs.rmSync(inSite('index.html'));
const hidden = ['v0.4', 'v0.5', 'v0.6', 'v0.7', 'v0.8', 'v0.9', 'v0.10'].flatMap((version) => [
  `/${version}/*`,
  `/docs/${version}/*`,
  `/llms.mdx/docs/${version}*`,
]).concat('/docs/cpp/dev/*', '/llms.mdx/docs/cpp/dev*');
fs.writeFileSync(
  inSite('_headers'),
  `/*
  Access-Control-Allow-Origin: *
  Cache-Control: public, max-age=600
  Strict-Transport-Security: max-age=31556952
  X-Gh-Pages-Commit: ${commit}

/:version/objects.inv
  Content-Type: application/octet-stream

${hidden.map((address) => `${address}
  X-Robots-Tag: noindex
`).join('\n')}
/llms.mdx/docs/changelog.md
  Link: <${siteUrl}/docs/changelog/>; rel="canonical"

/llms.mdx/docs/${latestVersion}/:section/:page.md
  Link: <${siteUrl}/docs/${latestVersion}/:section/:page/>; rel="canonical"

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

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { extract as extractCpp } from '../lib/fumadocs-cpp/extract.mts';
import { extract as extractPython } from '../lib/fumadocs-python/extract.mts';
import { latestVersion } from '../lib/version.ts';
import { doxygen } from './doxygen.mjs';
import { repository, site } from './gh-pages.mjs';

const shallow = execFileSync('git', ['rev-parse', '--is-shallow-repository'], { encoding: 'utf8' });
if (shallow.trim() === 'true') execFileSync('git', ['fetch', '--unshallow'], { stdio: 'inherit' });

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

const tags = execFileSync(
  'git',
  [
    'ls-remote',
    '--refs',
    '--sort=-version:refname',
    repository,
    'refs/tags/v0.11.*',
  ],
  { encoding: 'utf8' },
);
const [, version] = tags.match(/refs\/tags\/v(.+)/);
const response = await fetch(
  `https://raw.githubusercontent.com/EndstoneMC/endstone/v${version}/CHANGELOG.md`,
);
if (!response.ok) throw new Error(`${response.url}: ${response.status}`);

const changelog = (await response.text())
  .replace(/^# .*\n/, '')
  .replace(/^## \[Unreleased]$/m, '## Unreleased\n\n[Full Changelog][Unreleased]')
  .replace(
    /^## \[(.+)] - (.+)$/gm,
    (_, name, date) =>
      `## ${name} - ${date} [#${name.replaceAll('.', '')}-${date}]\n\n[Full Changelog][${name}]`,
  )
  .replace(/^### .+$/gm, '$& [!toc]');

const generated = path.join(import.meta.dirname, '../content/generated');
fs.mkdirSync(path.join(generated, 'v0.11'), { recursive: true });
fs.writeFileSync(path.join(generated, 'changelog.md'), changelog);
fs.writeFileSync(
  path.join(generated, 'v0.11/pip-show.txt'),
  `Name: endstone
Version: ${version}
Summary: Endstone offers a plugin API for Bedrock Dedicated Servers, supporting both Python and C++.
Home-page:
Author:
Author-email: Vincent Wu <magicdroidx@gmail.com>
License: Apache License
`,
);

const doxygenPath = await doxygen();

function extractReferences(branch) {
  const checkout = fs.mkdtempSync(path.join(os.tmpdir(), 'endstone-'));
  execFileSync(
    'git',
    ['clone', '--depth=1', '--filter=blob:none', '--sparse', `--branch=${branch}`, repository, checkout],
    { stdio: 'inherit' },
  );
  execFileSync('git', ['-C', checkout, 'sparse-checkout', 'set', 'include', 'endstone'], { stdio: 'inherit' });
  const references = {
    cpp: extractCpp(path.join(checkout, 'include'), doxygenPath),
    python: extractPython(checkout, 'endstone'),
  };
  fs.rmSync(checkout, { recursive: true, force: true });
  return references;
}

for (const [name, references] of Object.entries({
  dev: extractReferences('develop'),
  [latestVersion]: extractReferences(`v${version}`),
})) {
  for (const [language, api] of Object.entries(references)) {
    fs.mkdirSync(path.join(generated, language), { recursive: true });
    fs.writeFileSync(path.join(generated, language, `${name}.json`), JSON.stringify(api));
  }
}

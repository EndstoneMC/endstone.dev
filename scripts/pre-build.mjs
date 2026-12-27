import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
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

execFileSync(await doxygen(), ['--version'], { stdio: 'inherit' });

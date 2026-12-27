import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const version = '1.18.0';
const sha256 = '14fa81bdc34171edb5f1f02b1d60e74802f0439b77fa44e592565d517d72df90';

export async function doxygen() {
  if (process.platform !== 'linux' || process.arch !== 'x64') {
    const installed = execFileSync('doxygen', ['--version'], { encoding: 'utf8' }).split(/\s/)[0];
    if (installed !== version) throw new Error(`doxygen on PATH is ${installed}, not ${version}`);
    return 'doxygen';
  }

  const response = await fetch(
    `https://github.com/doxygen/doxygen/releases/download/Release_${version.replaceAll('.', '_')}/doxygen-${version}.linux.bin.tar.gz`,
  );
  if (!response.ok) throw new Error(`${response.url}: ${response.status}`);
  const archive = Buffer.from(await response.arrayBuffer());
  const digest = createHash('sha256').update(archive).digest('hex');
  if (digest !== sha256) throw new Error(`${response.url}: sha256 is ${digest}`);

  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'doxygen-'));
  execFileSync(
    'tar',
    ['-xzf', '-', '-C', directory, '--strip-components=2', `doxygen-${version}/bin/doxygen`],
    { input: archive, stdio: ['pipe', 'inherit', 'inherit'] },
  );
  return path.join(directory, 'doxygen');
}

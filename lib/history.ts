import fs from 'node:fs';
import { createHistoryReader } from 'fumadocs-page-history/git';
import { gitConfig } from './shared';

const ignored = new Set(fs.readFileSync('.git-blame-ignore-revs', 'utf8').split(/\r?\n/));

const history = createHistoryReader({
  repository: { url: `https://github.com/${gitConfig.user}/${gitConfig.repo}` },
});

export async function getLastModified(path: string) {
  const commits = await history.read(path);
  const commit = commits.find((commit) => !ignored.has(commit.sha));
  return commit && new Date(commit.date);
}

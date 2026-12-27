import fs from 'node:fs';
import { createHistoryReader } from 'fumadocs-page-history/git';
import { gitConfig } from './shared';

const ignored = new Set(fs.readFileSync('.git-blame-ignore-revs', 'utf8').split(/\r?\n/));

const history = createHistoryReader({
  repository: { url: `https://github.com/${gitConfig.user}/${gitConfig.repo}` },
  getHistoryPaths: (path) =>
    path === 'content/docs/changelog.mdx' ? ['content/docs/v0.11/changelog.mdx'] : [],
  authorMappings: [
    { gitName: 'Gurkan', githubUsername: 'thatgurkangurk' },
    { gitName: 'Lucy', githubUsername: 'theaddonn' },
    { gitName: 'Sparrow He', githubUsername: 'sparrowhe' },
    { gitName: 'Vincent', githubUsername: 'wu-vincent' },
  ],
});

export async function getCommits(path: string) {
  const commits = await history.read(path);
  return commits.filter((commit) => !ignored.has(commit.sha));
}

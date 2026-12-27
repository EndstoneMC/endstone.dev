import fs from 'node:fs';
import { createHistoryReader, resolveAuthors, type AuthorMapping } from 'fumadocs-page-history/git';
import { gitConfig } from './shared';

const ignored = new Set(fs.readFileSync('.git-blame-ignore-revs', 'utf8').split(/\r?\n/));

const authorMappings: AuthorMapping[] = [
  { gitName: 'Gurkan', githubUsername: 'thatgurkangurk' },
  { gitName: 'Lucy', githubUsername: 'theaddonn' },
  { gitName: 'Mustafa', githubUsername: 'droptablemustafa' },
  { gitName: 'Sparrow He', githubUsername: 'sparrowhe' },
  { gitName: 'Vincent', githubUsername: 'wu-vincent' },
];

const history = createHistoryReader({
  repository: { url: `https://github.com/${gitConfig.user}/${gitConfig.repo}` },
  getHistoryPaths: (path) =>
    path === 'content/docs/changelog.mdx' ? ['content/docs/v0.11/changelog.mdx'] : [],
  authorMappings,
});

export async function getCommits(path: string) {
  const commits = await history.read(path);
  return commits.filter((commit) => !ignored.has(commit.sha));
}

export function getAuthors(names: string[]) {
  return resolveAuthors(names, authorMappings);
}

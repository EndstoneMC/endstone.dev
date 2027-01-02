import { formatEndstone, loadedBy } from './compatibility';
import { entrySlugs, readEntry, readRecord, readStatus } from './files';
import type { PluginItem } from './filter';

const status = readStatus()!;
export const checked = status.checked;

const unique = <T>(values: T[]) => [...new Set(values)];

export const getPluginUrl = (slug: string) => `/plugins/${slug}`;

function loadPlugin(slug: string) {
  const { repository: _, ...entry } = readEntry(slug);
  const record = readRecord(slug);
  const versions = (record?.versions ?? [])
    .filter((version) => !version.changed)
    .map(({ changed: _, ...version }) => ({
      ...version,
      endstone: loadedBy(version),
      worksWith: formatEndstone(version),
    }));
  if (!record || versions.length === 0) return;

  const [latest] = versions;
  const authors = record.authors.filter((author) => author !== entry.name);
  return {
    ...entry,
    ...record,
    slug,
    authors: authors.length > 0 ? authors : [record.repository.split('/')[0]],
    checked: status.failed[slug] ?? checked,
    languages: unique(latest.files.map((file) => file.language)),
    systems: (['windows', 'linux'] as const).filter((system) =>
      latest.files.some((file) => file.os === 'any' || file.os === system),
    ),
    latest,
    versions,
    withheld: record.versions.filter((version) => version.changed),
  };
}

export type Plugin = NonNullable<ReturnType<typeof loadPlugin>>;

export const plugins = entrySlugs().flatMap((slug) => loadPlugin(slug) ?? []);

export const toItem = (plugin: Plugin): PluginItem => ({
  slug: plugin.slug,
  url: getPluginUrl(plugin.slug),
  name: plugin.name,
  description: plugin.description,
  categories: plugin.categories,
  authors: plugin.authors,
  picture: `https://github.com/${plugin.repository.split('/')[0]}.png?size=128`,
  languages: plugin.languages,
  systems: plugin.systems,
  published: plugin.latest.published,
  stars: plugin.stars,
  endstone: plugin.latest.endstone,
  worksWith: plugin.latest.worksWith,
});

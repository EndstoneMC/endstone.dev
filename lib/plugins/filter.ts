import type { Category } from './labels';

export interface PluginItem {
  slug: string;
  url: string;
  name: string;
  description: string;
  categories: Category[];
  authors: string[];
  picture: string;
  languages: ('python' | 'cpp')[];
  systems: ('windows' | 'linux')[];
  published: string;
  stars: number;
  endstone: string[] | null;
  worksWith: string | null;
}

export const pluginsPerPage = 20;

export const sortNames = { '': 'Last updated', stars: 'Stars', name: 'Name' };

const byDate = (a: PluginItem, b: PluginItem) => b.published.localeCompare(a.published);
const orders: { [name: string]: (a: PluginItem, b: PluginItem) => number } = {
  stars: (a, b) => b.stars - a.stars || byDate(a, b),
  name: (a, b) => a.name.localeCompare(b.name),
};

export function filterPlugins(plugins: PluginItem[], params: URLSearchParams) {
  const words = (params.get('q') ?? '').toLowerCase().split(/\s+/);
  const endstone = params.get('endstone');
  const category = params.get('category');
  const matchesAny = (name: string, values: string[]) =>
    !params.has(name) || params.getAll(name).some((value) => values.includes(value));

  return plugins
    .filter((plugin) => {
      const text = [plugin.slug, plugin.name, plugin.description, ...plugin.authors]
        .join(' ')
        .toLowerCase();
      return (
        words.every((word) => text.includes(word)) &&
        (!endstone || plugin.endstone?.includes(endstone)) &&
        (!category || plugin.categories.some((value) => value === category)) &&
        matchesAny('system', plugin.systems) &&
        matchesAny('language', plugin.languages)
      );
    })
    .sort(orders[params.get('sort') ?? ''] ?? byDate);
}

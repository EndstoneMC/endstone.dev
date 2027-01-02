import type { MetadataRoute } from 'next';
import { getPluginUrl, plugins } from '@/lib/plugins';
import { siteUrl } from '@/lib/shared';
import { blogSource, source } from '@/lib/source';
import { getVersion, latestVersion } from '@/lib/version';

export const revalidate = false;

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = source
    .getPages()
    .filter((page) => (getVersion(page.url) ?? latestVersion) === latestVersion);

  const posts = blogSource.getPages();

  return [
    '',
    '/blog',
    '/plugins',
    ...plugins.map((plugin) => getPluginUrl(plugin.slug)),
    ...[...pages, ...posts].map((page) => page.url),
  ].map((url) => ({ url: `${siteUrl}${url}/` }));
}

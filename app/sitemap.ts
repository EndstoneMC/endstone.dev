import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/shared';
import { blogSource, source } from '@/lib/source';
import { getVersion, latestVersion } from '@/lib/version';

export const revalidate = false;

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = source
    .getPages()
    .filter((page) => (getVersion(page.url) ?? latestVersion) === latestVersion);

  const posts = blogSource.getPages();

  return ['', '/blog', ...[...pages, ...posts].map((page) => page.url)].map((url) => ({
    url: `${siteUrl}${url}/`,
  }));
}

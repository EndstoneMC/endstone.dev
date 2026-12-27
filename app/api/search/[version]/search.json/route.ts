import { createFromSource } from 'fumadocs-core/search/server';
import { source } from '@/lib/source';
import { getVersion, latestVersion } from '@/lib/version';

export const revalidate = false;

export async function GET(
  _: Request,
  { params }: RouteContext<'/api/search/[version]/search.json'>,
) {
  const { version } = await params;
  const getPages = () =>
    source.getPages().filter((page) => (getVersion(page.url) ?? latestVersion) === version);

  return createFromSource(
    { ...source, getPages },
    {
      // https://docs.orama.com/docs/orama-js/supported-languages
      language: 'english',
    },
  ).staticGET();
}

export function generateStaticParams() {
  const versions = source.getPages().flatMap((page) => getVersion(page.url) ?? []);
  return [...new Set(versions)].map((version) => ({ version }));
}

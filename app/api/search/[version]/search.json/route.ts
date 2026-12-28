import { createFromSource } from 'fumadocs-core/search/server';
import { source } from '@/lib/source';
import { getVersion, latestVersion } from '@/lib/version';

const cppFile = /\/reference\/cpp\/(files|dir_\w+|\w+_8h(_source)?)$/;

export const revalidate = false;

export async function GET(
  _: Request,
  { params }: RouteContext<'/api/search/[version]/search.json'>,
) {
  const { version } = await params;
  const getPages = () =>
    source
      .getPages()
      .filter((page) => (getVersion(page.url) ?? latestVersion) === version)
      .filter((page) => !cppFile.test(page.url));

  return createFromSource(
    { ...source, getPages },
    {
      async buildIndex(page) {
        const { headings, contents } = await page.data.structuredData();
        const guide = page.type !== 'reference';
        return {
          title: page.data.title,
          description: page.data.description,
          url: page.url,
          id: page.url,
          structuredData: guide
            ? { headings, contents }
            : { headings: headings.slice(1), contents: [] },
          // the old reference is found by its address, the other pages know their language
          tag: page.type === 'reference' ? page.url.match(/\/reference\/(python|cpp)\b/)![1] : page.type,
        };
      },
      // https://docs.orama.com/docs/orama-js/supported-languages
      language: 'english',
      sort: { enabled: false },
    },
  ).staticGET();
}

export function generateStaticParams() {
  const versions = source.getPages().flatMap((page) => getVersion(page.url) ?? []);
  return [...new Set(versions)].map((version) => ({ version }));
}

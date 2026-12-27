import type { Metadata } from 'next';
import { DocsBody, DocsTitle } from 'fumadocs-ui/layouts/docs/page';
import { createRelativeLink } from 'fumadocs-ui/mdx';
import { getMDXComponents } from '@/components/mdx';
import { source } from '@/lib/source';

export const metadata: Metadata = {
  alternates: { canonical: '/' },
};

export default async function HomePage() {
  const page = source.getPage(['v0.11'])!;
  const { body: MDX } = await page.data.load();

  return (
    <div className="mx-auto w-full max-w-[900px] px-4 py-12">
      <DocsTitle>{page.data.title}</DocsTitle>
      <DocsBody>
        <MDX components={getMDXComponents({ a: createRelativeLink(source, page) })} />
      </DocsBody>
    </div>
  );
}

import { source } from '@/lib/source';
import { Markdown } from 'fumadocs-core/content/md';
import {
  DocsBody,
  DocsDescription,
  DocsPage,
  DocsTitle,
  MarkdownCopyButton,
  ViewOptionsPopover,
} from 'fumadocs-ui/layouts/docs/page';
import { notFound } from 'next/navigation';
import { OpenAPIPage } from '@/components/api-page';
import { getMDXComponents } from '@/components/mdx';
import type { Metadata } from 'next';
import { createRelativeLink } from 'fumadocs-ui/mdx';
import { getLastModified } from '@/lib/history';
import { apiComponents } from '@/lib/api-reference/components';
import { openapiDocument } from '@/lib/plugins/openapi';
import { getPageImageUrl, gitConfig } from '@/lib/shared';

export default async function Page(props: PageProps<'/docs/[[...slug]]'>) {
  const params = await props.params;
  const page = source.getPage(params.slug);
  if (!page) notFound();

  if (page.type === 'openapi') {
    return (
      <DocsPage full>
        <DocsTitle>{page.data.title}</DocsTitle>
        <DocsBody>
          <Markdown>{openapiDocument.info.description}</Markdown>
          <OpenAPIPage {...page.data.getOpenAPIPageProps()} />
        </DocsBody>
      </DocsPage>
    );
  }

  const markdownUrl = `/llms.mdx${page.url}.md`;
  if (page.type !== 'docs') {
    const { body: Body, toc } = await page.data.load();
    return (
      <DocsPage toc={toc} breadcrumb={{ includePage: true, includeSeparator: true }}>
        <DocsTitle className="wrap-anywhere">{page.data.title}</DocsTitle>
        <div className="flex flex-row gap-2 items-center border-b pb-6">
          <MarkdownCopyButton markdownUrl={markdownUrl} />
        </div>
        <DocsBody className="[&_:is(h2,h3)]:wrap-anywhere">
          <Body components={getMDXComponents(apiComponents)} />
        </DocsBody>
      </DocsPage>
    );
  }

  const { body: MDX, toc } = await page.data.load();
  const lastModified =
    page.data.lastModified ?? (await getLastModified(`content/docs/${page.path}`));

  return (
    <DocsPage toc={toc} full={page.data.full}>
      <DocsTitle>{page.data.title}</DocsTitle>
      <DocsDescription className="mb-0">{page.data.description}</DocsDescription>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b pb-6">
        {lastModified && (
          <p className="text-xs text-fd-muted-foreground">
            Last updated{' '}
            <time dateTime={lastModified.toISOString()}>
              {lastModified.toLocaleDateString('en-GB', { dateStyle: 'medium', timeZone: 'UTC' })}
            </time>
          </p>
        )}
        <div className="flex flex-row gap-2 items-center">
          <MarkdownCopyButton markdownUrl={markdownUrl} />
          <ViewOptionsPopover
            markdownUrl={markdownUrl}
            githubUrl={`https://github.com/${gitConfig.user}/${gitConfig.repo}/blob/${gitConfig.branch}/content/docs/${encodeURI(page.path)}`}
          />
        </div>
      </div>
      <DocsBody>
        <MDX
          components={getMDXComponents({
            // this allows you to link to other pages with relative file paths
            a: createRelativeLink(source, page),
          })}
        />
      </DocsBody>
    </DocsPage>
  );
}

export async function generateStaticParams() {
  return source.generateParams();
}

export async function generateMetadata(props: PageProps<'/docs/[[...slug]]'>): Promise<Metadata> {
  const params = await props.params;
  const page = source.getPage(params.slug);
  if (!page) notFound();

  return {
    title: page.data.title,
    description: page.data.description,
    alternates: { canonical: `${page.url}/` },
    openGraph: page.type === 'docs' ? { images: getPageImageUrl(page).url } : undefined,
  };
}

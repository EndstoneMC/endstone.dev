import { source } from '@/lib/source';
import {
  DocsBody,
  DocsDescription,
  DocsPage,
  DocsTitle,
  MarkdownCopyButton,
  PageLastUpdate,
  ViewOptionsPopover,
} from 'fumadocs-ui/layouts/docs/page';
import { notFound } from 'next/navigation';
import { Comments } from '@/components/comments';
import { getMDXComponents } from '@/components/mdx';
import type { Metadata } from 'next';
import { createRelativeLink } from 'fumadocs-ui/mdx';
import { getAuthors, getCommits } from '@/lib/history';
import { apiComponents } from '@/lib/api-reference/components';
import { GitContributors } from 'fumadocs-page-history/ui';
import { getPageImageUrl, gitConfig } from '@/lib/shared';

export default async function Page(props: PageProps<'/docs/[[...slug]]'>) {
  const params = await props.params;
  const page = source.getPage(params.slug);
  if (!page) notFound();

  if (page.type === 'reference') {
    const renderer = await page.data.load();
    const { body } = await renderer.render(
      getMDXComponents({ a: createRelativeLink(source, page) }),
    );
    const { toc } = await renderer.render({ small: () => null });

    return (
      <DocsPage toc={toc.filter((item) => item.depth > 1)}>
        <DocsBody className="[&_td_p]:my-0">{body}</DocsBody>
      </DocsPage>
    );
  }

  const markdownUrl = `/llms.mdx${page.url}.md`;
  if (page.type === 'cpp' || page.type === 'python') {
    const { body: Body, toc } = await page.data.load();
    return (
      <DocsPage toc={toc} breadcrumb={{ includePage: true, includeSeparator: true }}>
        <DocsTitle className="wrap-anywhere">{page.data.title}</DocsTitle>
        <div className="flex flex-row gap-2 items-center border-b pb-6">
          <MarkdownCopyButton markdownUrl={markdownUrl} />
        </div>
        <DocsBody className="[&_h2]:wrap-anywhere">
          <Body components={getMDXComponents(apiComponents)} />
        </DocsBody>
      </DocsPage>
    );
  }

  const { body: MDX, toc } = await page.data.load();
  const commits = page.data.lastModified ? [] : await getCommits(`content/docs/${page.path}`);
  const lastModified = page.data.lastModified ?? commits[0]?.date;

  return (
    <DocsPage toc={toc} full={page.data.full}>
      <DocsTitle>{page.data.title}</DocsTitle>
      <DocsDescription className="mb-0">{page.data.description}</DocsDescription>
      <div className="flex flex-row gap-2 items-center border-b pb-6">
        <MarkdownCopyButton markdownUrl={markdownUrl} />
        <ViewOptionsPopover
          markdownUrl={markdownUrl}
          githubUrl={`https://github.com/${gitConfig.user}/${gitConfig.repo}/blob/${gitConfig.branch}/content/docs/${encodeURI(page.path)}`}
        />
      </div>
      <DocsBody>
        <MDX
          components={getMDXComponents({
            // this allows you to link to other pages with relative file paths
            a: createRelativeLink(source, page),
          })}
        />
      </DocsBody>
      {lastModified && (
        <>
          <GitContributors commits={commits} authors={getAuthors(page.data.authors ?? [])} />
          <PageLastUpdate date={new Date(lastModified)} />
        </>
      )}
      {page.data.comments && (
        <Comments term={`${page.url.slice(1)}/`.replace('docs/v0.11/', 'stable/')} />
      )}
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

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  BlogAuthors,
  BlogBackLink,
  BlogBody,
  BlogDate,
  BlogDescription,
  BlogHeader,
  BlogPage,
  BlogPostNav,
  BlogTitle,
} from '@/components/blog';
import { getMDXComponents } from '@/components/mdx';
import { findPost, getPosts } from '@/lib/blog';
import { rssLink } from '@/lib/rss';
import { getPageImageUrl } from '@/lib/shared';
import { blogAuthors, blogSource } from '@/lib/source';

export default async function Page(props: PageProps<'/blog/[slug]'>) {
  const { slug } = await props.params;
  const page = blogSource.getPage([slug]);
  const found = page && findPost(getPosts(blogSource.getPages(), blogAuthors), page.url);
  if (!page || !found) notFound();

  const { post, newer, older } = found;
  const { body: MDX, toc } = await page.data.load();

  return (
    <BlogPage toc={toc.length > 0 ? toc : undefined}>
      <BlogHeader>
        <BlogBackLink href="/blog" />
        <BlogTitle>{post.title}</BlogTitle>
        <BlogDescription>{post.description}</BlogDescription>
        <BlogAuthors authors={post.authors} />
        {post.date && <BlogDate date={post.date} className="text-sm text-fd-muted-foreground" />}
      </BlogHeader>
      <BlogBody>
        <MDX components={getMDXComponents()} />
      </BlogBody>
      <BlogPostNav newer={newer} older={older} />
    </BlogPage>
  );
}

export function generateStaticParams() {
  return blogSource.getPages().map((page) => ({ slug: page.slugs[0] }));
}

export async function generateMetadata(props: PageProps<'/blog/[slug]'>): Promise<Metadata> {
  const { slug } = await props.params;
  const page = blogSource.getPage([slug]);
  if (!page) notFound();

  return {
    title: page.data.title,
    description: page.data.description,
    alternates: { canonical: `${page.url}/`, types: { 'application/rss+xml': [rssLink] } },
    openGraph: { images: getPageImageUrl(page).url },
  };
}

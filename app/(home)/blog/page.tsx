import type { Metadata } from 'next';
import { BlogCards, BlogHeader, BlogTitle } from '@/components/blog';
import { getPosts } from '@/lib/blog';
import { rssLink } from '@/lib/rss';
import { blogAuthors, blogSource } from '@/lib/source';

export const metadata: Metadata = {
  title: 'Blog',
  alternates: { canonical: '/blog/', types: { 'application/rss+xml': [rssLink] } },
};

export default function Page() {
  return (
    <div className="mx-auto flex w-full max-w-(--fd-layout-width) flex-col gap-4 px-4 py-12">
      <BlogHeader>
        <BlogTitle>Blog</BlogTitle>
      </BlogHeader>
      <BlogCards posts={getPosts(blogSource.getPages(), blogAuthors)} />
    </div>
  );
}

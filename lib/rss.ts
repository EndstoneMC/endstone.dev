import { Feed } from 'feed';
import { getPosts } from './blog';
import { appName, siteUrl } from './shared';
import { blogAuthors, blogSource } from './source';

export const rssLink = { title: `${appName} Blog`, url: '/blog/rss.xml' };

export function getRSS() {
  const feed = new Feed({
    title: rssLink.title,
    description: rssLink.title,
    id: `${siteUrl}/blog/`,
    link: `${siteUrl}/blog/`,
    language: 'en',
  });

  for (const post of getPosts(blogSource.getPages(), blogAuthors)) {
    feed.addItem({
      id: `${siteUrl}${post.url}/`,
      title: post.title,
      description: post.description,
      link: `${siteUrl}${post.url}/`,
      date: post.date!,
      author: post.authors.map((author) => ({ name: author.name, link: author.url })),
    });
  }

  return feed.rss2();
}

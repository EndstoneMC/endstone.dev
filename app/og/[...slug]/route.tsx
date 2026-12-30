import { readFile } from 'node:fs/promises';
import { blogSource, guides } from '@/lib/source';
import { notFound } from 'next/navigation';
import { generateOGImage } from 'fumadocs-ui/og';
import { appName, getPageImageUrl } from '@/lib/shared';

export const revalidate = false;

const pages = [...guides, ...blogSource.getPages()];

const icon = `data:image/svg+xml;base64,${await readFile('app/icon.svg', 'base64')}`;

export async function GET(_req: Request, { params }: RouteContext<'/og/[...slug]'>) {
  const { slug } = await params;
  const url = `/${slug.slice(0, -1).join('/')}`;
  const page = pages.find((page) => page.url === url);
  if (!page) notFound();

  return generateOGImage({
    title: page.data.title,
    site: appName,
    icon: <img src={icon} alt="" width={56} height={56} />,
  });
}

export function generateStaticParams() {
  return pages.map((page) => ({
    slug: getPageImageUrl(page).segments,
  }));
}

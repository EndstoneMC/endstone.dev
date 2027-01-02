import type { Metadata } from 'next';
import Link from 'fumadocs-core/link';
import { BlogBody, BlogDescription, BlogHeader, BlogTitle } from '@/components/blog';
import { PluginDirectory } from '@/components/plugins/directory';
import { checked, plugins, toItem } from '@/lib/plugins';
import { endstoneVersions } from '@/lib/plugins/compatibility';
import { formatDate } from '@/lib/plugins/labels';

const description = 'Plugins for Endstone servers, made by the community.';

export const metadata: Metadata = {
  title: 'Plugins',
  description,
  alternates: { canonical: '/plugins/' },
};

export default function Page() {
  return (
    <div className="mx-auto flex w-full max-w-(--fd-layout-width) flex-col gap-4 px-4 py-12">
      <BlogHeader>
        <BlogTitle>Plugins</BlogTitle>
        <BlogDescription>{description}</BlogDescription>
      </BlogHeader>
      <PluginDirectory
        endstoneVersions={endstoneVersions}
        plugins={plugins.map(toItem)}
      />
      <BlogBody>
        <p>
          Data from PyPI and GitHub, {formatDate(checked)}.{' '}
          <Link href="/docs/plugins/api">Plugin API</Link>
        </p>
      </BlogBody>
    </div>
  );
}

'use client';
import { usePathname } from 'fumadocs-core/framework';
import { flattenTree, type Root } from 'fumadocs-core/page-tree';
import { DocsLayout } from 'fumadocs-ui/layouts/docs';
import { getLayoutTabs, type LinkItemType } from 'fumadocs-ui/layouts/shared';
import type { ReactNode } from 'react';
import { baseOptions, linkItems } from '@/lib/layout.shared';
import { getVersion } from '@/lib/version';

const otherVersions: LinkItemType = {
  type: 'menu',
  text: 'Other versions',
  items: [{ text: 'develop', url: '/latest/', external: true }],
};

export function VersionedDocsLayout({ tree, children }: { tree: Root; children: ReactNode }) {
  const url = usePathname().replace(/\/$/, '');
  const tabs = getLayoutTabs(tree, {
    transform: (option, version) => ({ ...option, url: flattenTree(version.children)[0].url }),
  });
  const version = tabs.find((tab) => tab.title === getVersion(url))?.$folder;
  const unlisted = version && !flattenTree(version.children).some((page) => page.url === url);

  return (
    <DocsLayout
      tree={unlisted ? { ...version, type: 'root' } : tree}
      tabs={
        unlisted
          ? tabs.map(({ $folder, ...tab }) => ({
              ...tab,
              urls: new Set($folder === version ? [url] : []),
            }))
          : tabs
      }
      {...baseOptions()}
      links={[otherVersions, ...linkItems]}
    >
      {children}
    </DocsLayout>
  );
}

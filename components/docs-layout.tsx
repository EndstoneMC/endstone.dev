'use client';
import { usePathname } from 'fumadocs-core/framework';
import { flattenTree, type Folder, type Node, type Root } from 'fumadocs-core/page-tree';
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

function firstPage(folder: Folder) {
  const pages = flattenTree(folder.children);
  // only the page of a file has a `$ref`, a link has none
  return pages.find((page) => page.$ref) ?? pages[0];
}

export function VersionedDocsLayout({ tree, children }: { tree: Root; children: ReactNode }) {
  const url = usePathname().replace(/\/$/, '');
  const isOpen = (node: Node): node is Folder => node.type === 'folder' && node.name === getVersion(url);
  const tabs = getLayoutTabs(tree, {
    // another language opens in the version being read
    transform: (option, folder) => ({ ...option, url: firstPage(folder.children.find(isOpen) ?? folder).url }),
  });
  // languages share version names, so the page is looked for in each folder of its version
  const versions = tabs.filter((tab) => tab.title === getVersion(url)).map((tab) => tab.$folder!);
  const listed = versions.some((folder) => flattenTree(folder.children).some((page) => page.url === url));
  const version = versions[0];
  const unlisted = version && !listed;

  return (
    <DocsLayout
      tree={unlisted ? { ...version, type: 'root' } : tree}
      tabs={
        unlisted
          ? tabs
              .filter((tab) => tree.children.includes(tab.$folder!) && tab.$folder!.root === 'version')
              .map(({ $folder, ...tab }) => ({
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

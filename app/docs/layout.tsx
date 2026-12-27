import { source } from '@/lib/source';
import { flattenTree } from 'fumadocs-core/page-tree';
import { DocsLayout } from 'fumadocs-ui/layouts/docs';
import type { LinkItemType } from 'fumadocs-ui/layouts/shared';
import { baseOptions, linkItems } from '@/lib/layout.shared';

const oldVersions = ['v0.10', 'v0.9', 'v0.8', 'v0.7', 'v0.6', 'v0.5', 'v0.4'];

const otherVersions: LinkItemType = {
  type: 'menu',
  text: 'Other versions',
  items: [
    { text: 'develop', url: '/latest/', external: true },
    ...oldVersions.map((version) => ({ text: version, url: `/${version}/`, external: true })),
  ],
};

export default function Layout({ children }: LayoutProps<'/docs'>) {
  return (
    <DocsLayout
      tree={source.getPageTree()}
      {...baseOptions()}
      links={[otherVersions, ...linkItems]}
      tabs={{
        transform: (option, version) => ({ ...option, url: flattenTree(version.children)[0].url }),
      }}
    >
      {children}
    </DocsLayout>
  );
}

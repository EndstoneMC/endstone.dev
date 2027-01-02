import type { ReactNode } from 'react';
import { HomeLayout } from 'fumadocs-ui/layouts/home';
import { baseOptions, linkItems } from '@/lib/layout.shared';
import { latestVersion } from '@/lib/version';

export function SiteHomeLayout({ children }: { children: ReactNode }) {
  return (
    <HomeLayout
      {...baseOptions()}
      links={[
        { text: 'Docs', url: `/docs/${latestVersion}/getting-started/installation` },
        { text: 'Plugins', url: '/plugins', active: 'nested-url' },
        { text: 'Blog', url: '/blog', active: 'nested-url' },
        ...linkItems,
      ]}
    >
      {children}
    </HomeLayout>
  );
}

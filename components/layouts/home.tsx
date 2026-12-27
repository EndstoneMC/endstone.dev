import type { ReactNode } from 'react';
import { HomeLayout } from 'fumadocs-ui/layouts/home';
import { baseOptions, linkItems } from '@/lib/layout.shared';

export function SiteHomeLayout({ children }: { children: ReactNode }) {
  return (
    <HomeLayout
      {...baseOptions()}
      links={[{ text: 'Documentation', url: '/docs/v0.11/getting-started/installation' }, ...linkItems]}
    >
      {children}
    </HomeLayout>
  );
}

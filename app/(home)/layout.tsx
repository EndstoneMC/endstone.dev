import { HomeLayout } from 'fumadocs-ui/layouts/home';
import { baseOptions } from '@/lib/layout.shared';

export default function Layout({ children }: LayoutProps<'/'>) {
  return (
    <HomeLayout
      {...baseOptions()}
      links={[
        { text: 'Documentation', url: '/docs/v0.11' },
        {
          type: 'menu',
          text: 'Community',
          items: [
            { text: 'GitHub', url: 'https://github.com/EndstoneMC' },
            { text: 'PyPI', url: 'https://pypi.org/project/endstone' },
            { text: 'Docker Hub', url: 'https://hub.docker.com/u/endstone' },
            { text: 'X', url: 'https://twitter.com/endstone_mc' },
            { text: 'Discord', url: 'https://discord.gg/xxgPuc2XN9' },
          ],
        },
      ]}
    >
      {children}
    </HomeLayout>
  );
}

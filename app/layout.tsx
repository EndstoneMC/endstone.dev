import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { Banner } from 'fumadocs-ui/components/banner';
import { appName } from '@/lib/shared';
import { Provider } from '@/components/provider';
import './global.css';

const inter = Inter({
  subsets: ['latin'],
});

export const metadata: Metadata = {
  metadataBase: new URL('https://endstone.dev'),
  title: { default: appName, template: `%s | ${appName}` },
};

export default function Layout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={inter.className} suppressHydrationWarning>
      <body className="flex flex-col min-h-screen">
        <Banner id="discord">
          <p>
            For latest updates join the chat on{' '}
            <a href="https://discord.gg/xxgPuc2XN9" className="font-medium underline">
              Discord
            </a>
          </p>
        </Banner>
        <Provider>{children}</Provider>
      </body>
    </html>
  );
}

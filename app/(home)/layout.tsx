import { SiteHomeLayout } from '@/components/layouts/home';

export default function Layout({ children }: LayoutProps<'/'>) {
  return <SiteHomeLayout>{children}</SiteHomeLayout>;
}

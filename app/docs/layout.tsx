import { VersionedDocsLayout } from '@/components/docs-layout';
import { source } from '@/lib/source';

export default function Layout({ children }: LayoutProps<'/docs'>) {
  return <VersionedDocsLayout tree={source.getPageTree()}>{children}</VersionedDocsLayout>;
}

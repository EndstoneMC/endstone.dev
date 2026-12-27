import type { Metadata } from 'next';
import { getMDXComponents } from '@/components/mdx';
import Home from '@/content/home.mdx';

export const metadata: Metadata = {
  alternates: { canonical: '/' },
};

export default function HomePage() {
  return (
    <div className="prose mx-auto w-full max-w-[900px] px-4 py-12">
      <Home components={getMDXComponents()} />
    </div>
  );
}

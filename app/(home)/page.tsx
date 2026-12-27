import type { Metadata } from 'next';
import Link from 'next/link';
import { appName } from '@/lib/shared';

export const metadata: Metadata = {
  alternates: { canonical: '/' },
};

export default function HomePage() {
  return (
    <div className="flex flex-col justify-center text-center flex-1">
      <h1 className="text-2xl font-bold mb-4">{appName}</h1>
      <p>High-performance Minecraft Bedrock server software</p>
      <p>
        <Link href="/docs/v0.11" className="font-medium underline">
          Documentation
        </Link>
      </p>
    </div>
  );
}

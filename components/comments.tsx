'use client';
import Giscus from '@giscus/react';
import { useTheme } from 'fumadocs-ui/provider/base';

export function Comments({ term }: { term: string }) {
  const { resolvedTheme } = useTheme();

  return (
    <Giscus
      repo="EndstoneMC/endstone"
      repoId="R_kgDOKB8BtQ"
      category="Giscus"
      categoryId="DIC_kwDOKB8Btc4CfB0j"
      mapping="specific"
      term={term}
      inputPosition="bottom"
      theme={resolvedTheme === 'dark' ? 'transparent_dark' : 'light'}
      lang="en"
    />
  );
}

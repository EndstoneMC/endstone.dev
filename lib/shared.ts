import { createGetUrl } from 'fumadocs-core/source';

export const appName = 'Endstone';
export const siteUrl = 'https://endstone.dev';
export const docsRoute = '/docs';
export const docsImageRoute = '/og/docs';
export const codeThemes = {
  light: 'github-light-high-contrast',
  dark: 'github-dark-high-contrast',
} as const;

export const gitConfig = {
  user: 'EndstoneMC',
  repo: 'endstone.dev',
  branch: 'main',
};

const getImageUrl = createGetUrl(docsImageRoute);

export function getPageImageUrl(page: { slugs: string[]; locale?: string }) {
  const segments = [...page.slugs, 'image.png'];

  return { segments, url: getImageUrl(segments, page.locale) };
}

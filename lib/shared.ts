import { createGetUrl } from 'fumadocs-core/source';

export const appName = 'Endstone';
export const siteUrl = 'https://endstone.dev';
export const docsRoute = '/docs';
export const imageRoute = '/og';
export const codeThemes = {
  light: 'github-light-high-contrast',
  dark: 'github-dark-high-contrast',
} as const;

export const gitConfig = {
  user: 'EndstoneMC',
  repo: 'endstone.dev',
  branch: 'main',
};

const getImageUrl = createGetUrl(imageRoute);

export function getPageImageUrl(page: { url: string }) {
  const segments = [...page.url.split('/').filter(Boolean), 'image.png'];

  return { segments, url: getImageUrl(segments) };
}

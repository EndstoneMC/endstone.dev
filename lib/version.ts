export const latestVersion = 'v0.11';

export function getVersion(url: string) {
  return url.match(/^\/docs\/(v\d[^/]*)/)?.[1];
}

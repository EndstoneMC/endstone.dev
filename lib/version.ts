export const latestVersion = 'v0.11';
export const referenceVersions = ['v0.11', 'v0.10', 'v0.9', 'v0.8', 'v0.7', 'v0.6', 'v0.5', 'v0.4'];

export function getVersion(url: string) {
  return url.match(/^\/docs\/(?:(?:cpp|python)\/)?(v\d[^/]*|dev)/)?.[1];
}

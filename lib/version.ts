export const latestVersion = 'v0.11';
export const referenceVersions: string[] = ['v0.11'];

export function getVersion(url: string) {
  return url.match(/^\/docs\/(?:cpp\/)?(v\d[^/]*|dev)/)?.[1];
}

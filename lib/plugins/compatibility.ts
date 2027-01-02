import { satisfies } from '@renovatebot/pep440';
import { referenceVersions } from '../version.ts';
import type { StoredVersion } from './schema.ts';

const minor = (version: string) => Number(version.split('.')[1]);

export const endstoneVersions = referenceVersions
  .map((version) => version.slice(1))
  .filter((version) => minor(version) >= 5);

const hasRelease = (version: string, specifier: string) =>
  Array.from({ length: 100 }, (_, patch) => `${version}.${patch}`).some((release) =>
    satisfies(release, specifier),
  );

export function loadedBy({ apiVersion, requiresEndstone, files }: StoredVersion): string[] | null {
  if (apiVersion === null) return null;
  const sameOnly = files.some((file) => file.language === 'cpp');
  return endstoneVersions.filter(
    (version) =>
      (sameOnly ? version === apiVersion : minor(version) >= minor(apiVersion)) &&
      (!requiresEndstone || hasRelease(version, requiresEndstone)),
  );
}

export function formatEndstone(version: StoredVersion) {
  const versions = loadedBy(version);
  if (!versions) return null;
  if (versions.length === 0) return version.apiVersion;
  return versions.length > 1 ? `${versions.at(-1)}–${versions[0]}` : versions[0];
}

import { createHash } from 'node:crypto';
import { eq, explain, valid } from '@renovatebot/pep440';
import { strFromU8, unzipSync } from 'fflate';

const publicDays = 3;
const largestFile = 100_000_000;
const largestSource = 1_000_000;
const largestSources = 10_000_000;

const isPrerelease = (version) => {
  const parts = explain(version);
  return parts !== null && (parts.is_prerelease || parts.is_devrelease);
};

export async function request(url, headers) {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(120_000) });
  if (response.status === 404) return;
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response;
}

export const github = (address, accept = 'application/vnd.github+json') =>
  request(`https://api.github.com/${address}`, {
    Accept: accept,
    ...(process.env.GITHUB_TOKEN && { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` }),
  });

async function githubReleases(repository) {
  const response = await github(`repos/${repository}/releases?per_page=100`);
  if (!response) throw new Error(`${repository} has no list of releases`);
  const releases = await response.json();
  return releases
    .filter((release) => !release.draft && !release.prerelease && !isPrerelease(release.tag_name))
    .map((release) => ({
      version: release.tag_name.replace(/^v/, ''),
      ref: release.tag_name,
      url: release.html_url,
      published: release.published_at,
      files: release.assets.map((asset) => ({
        filename: asset.name,
        url: asset.browser_download_url,
        size: asset.size,
        sha256: asset.digest?.replace('sha256:', ''),
        uploaded: asset.updated_at,
      })),
    }));
}

async function pypiReleases(name) {
  const response = await request(`https://pypi.org/simple/${name}/`, {
    Accept: 'application/vnd.pypi.simple.v1+json',
  });
  if (!response) throw new Error(`PyPI has no ${name}`);
  const { files } = await response.json();
  const wheels = files.filter((file) => file.filename.endsWith('.whl') && !file.yanked);
  const versions = Map.groupBy(wheels, (file) => file.filename.split('-')[1]);
  return [...versions]
    .filter(([version]) => !isPrerelease(version))
    .map(([version, files]) => ({
      version,
      url: `https://pypi.org/project/${name}/${version}/`,
      published: files.map((file) => file['upload-time']).sort()[0],
      files: files.map((file) => ({
        filename: file.filename,
        url: file.url,
        size: file.size,
        sha256: file.hashes.sha256,
        uploaded: file['upload-time'],
      })),
    }));
}

function wheelSystem(platform) {
  if (platform === 'any') return 'any';
  if (platform === 'win_amd64') return 'windows';
  if (/^(many)?linux.*_x86_64$/.test(platform)) return 'linux';
}

function describe(filename) {
  const wheel = filename.match(/^[^-]+-[^-]+(?:-\d[^-]*)?-([^-]+-[^-]+-([^-]+))\.whl$/);
  const os = wheel
    ? wheelSystem(wheel[2])
    : { '.dll': 'windows', '.so': 'linux' }[filename.match(/\.(dll|so)$/)?.[0]];
  if (!os) return;
  return {
    language: wheel ? 'python' : 'cpp',
    os,
    tag: wheel?.[1] ?? null,
  };
}

async function download(file) {
  const response = await request(file.url);
  if (!response) throw new Error(`${file.url} is gone`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  if (file.sha256 && file.sha256 !== sha256) throw new Error(`${file.url} does not match its hash`);
  return { bytes, sha256 };
}

const only = (values) => (new Set(values).size === 1 ? values[0] : null);
const strings = (list) => [...list.matchAll(/(["'])(.*?)\1/g)].map((match) => match[2]);

function readWheel(bytes, filename) {
  let total = 0;
  const files = Object.entries(
    unzipSync(bytes, {
      filter({ name, originalSize }) {
        if (!/\.py$|\.dist-info\/(METADATA|entry_points\.txt)$/.test(name)) return false;
        if (originalSize > largestSource) return false;
        total += originalSize;
        return total <= largestSources;
      },
    }),
  ).map(([name, content]) => [name, strFromU8(content)]);
  const entryPoints = files.find(([name]) => name.endsWith('/entry_points.txt'))?.[1] ?? '';
  const plugin = entryPoints.match(/^\[endstone\]\s*^([^\s=]+)\s*=/m)?.[1].replaceAll('-', '_');
  const [name] = filename.split('-');
  if (!plugin || name.toLowerCase() !== `endstone_${plugin}`.toLowerCase()) return;

  const metadata = files.find(([name]) => name.endsWith('/METADATA'))?.[1];
  if (!metadata) return;
  const headers = metadata.split(/\r?\n\r?\n/)[0];
  const header = (name) =>
    [...headers.matchAll(new RegExp(`^${name}: (.*)$`, 'gim'))].map((match) => match[1].trim());
  const [version] = header('Version');
  if (!version || !eq(filename.split('-')[1], version)) return;

  const code = files.filter(([name]) => name.endsWith('.py')).map(([, text]) => text);
  const attribute = (name, value) =>
    code.flatMap((text) =>
      [...text.matchAll(new RegExp(`^[ \\t]+${name}[ \\t]*(?::[^=\\n]+)?=\\s*${value}`, 'gm'))].map(
        (match) => match[1],
      ),
    );
  const lists = (name) => attribute(name, '\\[([^\\]]{0,1000})\\]');
  const depends = lists('depend');
  const names = [
    ...header('Author'),
    ...header('Author-email').flatMap((people) =>
      people.split(',').map((person) => person.replace(/<.*>|\S+@\S+/g, '').trim()),
    ),
  ];

  return {
    plugin,
    version,
    apiVersion: only(attribute('api_version', `["'](\\d+\\.\\d+)["']`)),
    requiresEndstone:
      header('Requires-Dist')
        .find((line) => /^endstone(?![\w-])/i.test(line) && !/;.*\bextra\b/.test(line))
        ?.replace(/^endstone\s*|;.*$|[()\s]/gi, '') || null,
    requiresPython: header('Requires-Python')[0] ?? null,
    depends: depends.length > 0 ? [...new Set(depends.flatMap(strings))] : null,
    authors: lists('authors').flatMap(strings).concat(names),
  };
}

async function readCmake(repository, ref) {
  const response = await request(
    `https://raw.githubusercontent.com/${repository}/${encodeURIComponent(ref)}/CMakeLists.txt`,
  );
  const text = ((await response?.text()) ?? '').slice(0, largestSource);
  const variables = new Map(
    [...text.matchAll(/\bset\s*\(\s*(\w+)\s+"?([^\s")]+)/gi)].map((match) => [match[1], match[2]]),
  );
  const tag = text
    .match(/FetchContent_Declare\s*\(\s*endstone\b[^)]{0,1000}?\bGIT_TAG\s+"?([^\s")]+)/i)?.[1]
    .replace(/\$\{(\w+)\}/g, (_, name) => variables.get(name) ?? '');
  return tag?.match(/^v?(\d+\.\d+)(\.\d+)*$/)?.[1] ?? null;
}

const isPublic = (date) => Date.now() - Date.parse(date) >= publicDays * 86_400_000;

async function readFiles(files) {
  const found = [];
  for (const file of files) {
    const kind = describe(file.filename);
    if (!kind || !isPublic(file.uploaded) || file.size > largestFile) continue;
    const { bytes, sha256 } = await download(file);
    let wheel;
    try {
      if (kind.language === 'python') wheel = readWheel(bytes, file.filename);
    } catch (error) {
      console.error(`${file.url}: ${error.message}`);
    }
    if (kind.language === 'python' ? !wheel : !Buffer.from(bytes).includes('init_endstone_plugin')) {
      continue;
    }
    const { filename, url, size } = file;
    found.push({
      file: { filename, url, size, sha256, ...kind },
      plugin: wheel?.plugin ?? null,
      wheel,
    });
  }
  return found;
}

async function readRelease(release, repository, plugin) {
  const all = await readFiles(release.files);
  if (plugin === undefined && new Set(all.map((file) => file.plugin)).size > 1) {
    throw new Error(`${release.url} has files of more than one plugin`);
  }
  const found = plugin === undefined ? all : all.filter((file) => file.plugin === plugin);
  if (found.length === 0) return;
  const wheels = found.filter(({ wheel }) => wheel);
  const first = wheels[0]?.wheel;
  const version = only(wheels.map(({ wheel }) => wheel.version)) ?? release.version;
  if (!valid(version) || isPrerelease(version)) return;
  return {
    plugin: found[0].plugin,
    authors: first?.authors ?? [],
    version: {
      version,
      published: new Date(release.published).toISOString(),
      url: release.url,
      apiVersion: first
        ? only(wheels.map(({ wheel }) => wheel.apiVersion))
        : await readCmake(repository, release.ref),
      requiresEndstone: first?.requiresEndstone ?? null,
      requiresPython: first?.requiresPython ?? null,
      depends: first?.depends ?? null,
      files: found.map(({ file }) => file),
    },
  };
}

async function updateRelease(stored, release, plugin) {
  const current = new Map(release.files.map((file) => [file.filename, file]));
  let differs = false;
  for (const { filename, sha256 } of stored.files) {
    const file = current.get(filename);
    if (file && (file.sha256 ?? (await download(file)).sha256) !== sha256) differs = true;
  }
  const { changed, ...version } = stored;
  if (differs) return { ...version, changed: changed ?? new Date().toISOString().slice(0, 10) };
  const kept = version.files.filter((file) => current.has(file.filename));
  const known = new Set(version.files.map((file) => file.filename));
  const added = await readFiles(release.files.filter((file) => !known.has(file.filename)));
  const files = [
    ...kept,
    ...added.filter((file) => file.plugin === plugin).map(({ file }) => file),
  ];
  if (files.length > 0) return { ...version, files };
}

async function readmeAddress(repository, ref) {
  const query = ref ? `?ref=${encodeURIComponent(ref)}` : '';
  const response = await github(`repos/${repository}/readme${query}`);
  return (await response?.json())?.download_url ?? null;
}

export const newest = (record) => record.versions.find((version) => !version.changed);

export async function collect(entry, stored) {
  const response = await github(`repos/${entry.repository}`);
  const found = await response?.json();
  let previous = stored;
  if (stored && found?.id !== stored.repositoryId) {
    if (entry.repository === stored.listedRepository) return { ...stored, status: 'unavailable' };
    previous = undefined;
  }
  if (!found) throw new Error(`${entry.repository} was not found`);

  const repository = found.full_name;
  const releases = (entry.package ? await pypiReleases(entry.package) : await githubReleases(repository))
    .filter((release) => isPublic(release.published))
    .sort((a, b) => b.published.localeCompare(a.published));

  const versions = [];
  let authors = previous?.authors ?? [];
  let plugin = previous?.plugin;
  let ref;
  for (const release of releases) {
    const known = previous?.versions.find((version) => version.url === release.url);
    const read = known ? undefined : await readRelease(release, repository, plugin);
    const version = known ? await updateRelease(known, release, plugin) : read?.version;
    if (!version) continue;
    if (read) plugin = read.plugin;
    if (!versions.some((kept) => !kept.changed)) {
      ref = release.ref;
      if (read) authors = [...new Set(read.authors.filter(Boolean))];
    }
    versions.push(version);
  }

  const license = found.license?.spdx_id;
  const record = {
    plugin: plugin ?? null,
    repositoryId: found.id,
    repository,
    listedRepository: entry.repository,
    status: found.archived ? 'archived' : 'active',
    stars: found.stargazers_count,
    license: license && license !== 'NOASSERTION' ? license : null,
    authors,
    versions,
  };
  const latest = newest(record);
  const isNew = latest && latest.version !== (previous && newest(previous))?.version;
  return { ...record, readme: isNew ? await readmeAddress(repository, ref) : (previous?.readme ?? null) };
}

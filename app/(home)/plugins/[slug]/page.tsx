import type { Metadata } from 'next';
import Link from 'fumadocs-core/link';
import { Accordion, Accordions } from 'fumadocs-ui/components/accordion';
import { Callout } from 'fumadocs-ui/components/callout';
import { DynamicCodeBlock } from 'fumadocs-ui/components/dynamic-codeblock';
import { BlogBackLink, BlogBody, BlogHeader, BlogPage } from '@/components/blog';
import { getMDXComponents } from '@/components/mdx';
import { PluginFacts } from '@/components/plugins/facts';
import { Item } from '@/components/ui/item';
import { getPluginUrl, type Plugin, plugins, toItem } from '@/lib/plugins';
import { formatDate, languageNames, systemNames } from '@/lib/plugins/labels';
import { loadReadme } from '@/lib/plugins/readme';
import type { PluginFile } from '@/lib/plugins/schema';
import { gitConfig } from '@/lib/shared';

export const dynamicParams = false;

const components = getMDXComponents({
  img: ({ alt = '', ...props }) => <img loading="lazy" alt={alt} {...props} />,
});
const { table: Table } = components;

const formatSize = (bytes: number) =>
  bytes < 100_000 ? `${Math.ceil(bytes / 1000)} kB` : `${(bytes / 1_000_000).toFixed(1)} MB`;

const formatFile = ({ os, tag }: PluginFile) => {
  const system = os === 'any' ? 'Windows and Linux' : systemNames[os];
  const python = tag?.match(/^cp3(\d+)-(abi3)?/);
  if (!python) return system;
  return `${system}, Python 3.${python[1]}${python[2] ? ' or later' : ''}`;
};

function Notices({ plugin }: { plugin: Plugin }) {
  return (
    <>
      {plugin.status === 'archived' && (
        <Callout type="warn">The author has archived this plugin.</Callout>
      )}
      {plugin.status === 'unavailable' && (
        <Callout type="error">The repository of this plugin is gone.</Callout>
      )}
      {plugin.withheld.map(({ version, changed }) => (
        <Callout key={version} type="warn">
          Version {version} is held back. One of its files was replaced after publishing, seen on{' '}
          {formatDate(changed!)}.
        </Callout>
      ))}
    </>
  );
}

function Install({ files }: { files: PluginFile[] }) {
  return (
    <>
      <h2 id="install">Install</h2>
      <Table>
        <thead>
          <tr>
            <th>Download</th>
            <th>Size</th>
          </tr>
        </thead>
        <tbody>
          {files.map((file) => (
            <tr key={file.url}>
              <td>
                <a href={file.url}>{formatFile(file)}</a>
              </td>
              <td>{formatSize(file.size)}</td>
            </tr>
          ))}
        </tbody>
      </Table>
      <ol>
        <li>
          Stop the server and delete the old file of this plugin from <code>plugins</code>.
        </li>
        <li>
          Put the new file into <code>plugins</code> and keep its file name.
        </li>
        <li>Start the server.</li>
      </ol>
      <Accordions>
        <Accordion title="SHA-256 checksums">
          <DynamicCodeBlock
            lang="text"
            code={files.map((file) => `${file.sha256}  ${file.filename}`).join('\n')}
          />
        </Accordion>
      </Accordions>
    </>
  );
}

function About({ plugin }: { plugin: Plugin }) {
  const { latest } = plugin;
  const source = `https://github.com/${plugin.repository}`;

  return (
    <>
      <h2 id="about">About</h2>
      <Table>
        <tbody>
          <tr>
            <th scope="row">Language</th>
            <td>{plugin.languages.map((language) => languageNames[language]).join(', ')}</td>
          </tr>
          {latest.depends && latest.depends.length > 0 && (
            <tr>
              <th scope="row">Needs plugins</th>
              <td>{latest.depends.join(', ')}</td>
            </tr>
          )}
          {latest.requiresPython && (
            <tr>
              <th scope="row">Python</th>
              <td>{latest.requiresPython}</td>
            </tr>
          )}
          {plugin.license && (
            <tr>
              <th scope="row">Licence</th>
              <td>{plugin.license}</td>
            </tr>
          )}
          <tr>
            <th scope="row">Source</th>
            <td>
              <Link href={source}>{plugin.repository}</Link>
            </td>
          </tr>
          <tr>
            <th scope="row">Help</th>
            <td>
              <Link href={`${source}/issues`}>Issues</Link>
            </td>
          </tr>
        </tbody>
      </Table>
    </>
  );
}

function Versions({ versions }: { versions: Plugin['versions'] }) {
  return (
    <>
      <h2 id="versions">Versions</h2>
      <Table>
        <thead>
          <tr>
            <th>Version</th>
            <th>Published</th>
            <th>Endstone</th>
            <th>Download</th>
          </tr>
        </thead>
        <tbody>
          {versions.map((version) => (
            <tr key={version.url}>
              <td>
                <Link href={version.url}>{version.version}</Link>
              </td>
              <td>{formatDate(version.published)}</td>
              <td>{version.worksWith ?? 'Unknown'}</td>
              <td>
                {version.files.map((file) => (
                  <div key={file.url}>
                    <a href={file.url}>{formatFile(file)}</a>
                  </div>
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
    </>
  );
}

export default async function Page(props: PageProps<'/plugins/[slug]'>) {
  const { slug } = await props.params;
  const plugin = plugins.find((item) => item.slug === slug)!;
  const Readme = plugin.readme && (await loadReadme(plugin.readme));

  const toc = ['Install', 'About', ...(Readme ? ['README'] : []), 'Versions'].map((title) => ({
    title,
    url: `#${title.toLowerCase()}`,
    depth: 2,
  }));

  return (
    <BlogPage toc={toc}>
      <BlogHeader>
        <BlogBackLink href="/plugins">All plugins</BlogBackLink>
        <Item className="p-0">
          <PluginFacts
            plugin={toItem(plugin)}
            name={<h1>{plugin.name}</h1>}
            version={plugin.latest.version}
          />
        </Item>
      </BlogHeader>
      <BlogBody>
        <Notices plugin={plugin} />
        <Install files={plugin.latest.files} />
        <About plugin={plugin} />
        {Readme && (
          <>
            <h2 id="readme">README</h2>
            <div className="[&_code]:wrap-anywhere">
              <Readme components={components} />
            </div>
          </>
        )}
        <Versions versions={plugin.versions} />
        <hr />
        <p>
          Data from PyPI and GitHub, {formatDate(plugin.checked)}.{' '}
          <Link href={`https://github.com/${gitConfig.user}/${gitConfig.repo}/issues`}>
            Report this page
          </Link>
        </p>
      </BlogBody>
    </BlogPage>
  );
}

export function generateStaticParams() {
  return plugins.map(({ slug }) => ({ slug }));
}

export async function generateMetadata(props: PageProps<'/plugins/[slug]'>): Promise<Metadata> {
  const { slug } = await props.params;
  const { name, description } = plugins.find((item) => item.slug === slug)!;
  return { title: name, description, alternates: { canonical: `${getPluginUrl(slug)}/` } };
}

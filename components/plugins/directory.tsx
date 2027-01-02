'use client';
import Link from 'fumadocs-core/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { PluginFacts } from '@/components/plugins/facts';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Item } from '@/components/ui/item';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
} from '@/components/ui/pagination';
import {
  filterPlugins,
  type PluginItem,
  pluginsPerPage,
  sortNames,
} from '@/lib/plugins/filter';
import {
  categories,
  languageNames,
  systemNames,
} from '@/lib/plugins/labels';

function AddressReader({ onChange }: { onChange: (search: string) => void }) {
  const search = useSearchParams().toString();
  useEffect(() => onChange(search), [search, onChange]);
  return null;
}

export function PluginDirectory({
  plugins,
  endstoneVersions,
}: {
  plugins: PluginItem[];
  endstoneVersions: string[];
}) {
  const [search, setSearch] = useState('');
  const params = new URLSearchParams(search);

  function show(next: URLSearchParams) {
    window.history.replaceState(null, '', next.size > 0 ? `?${next}` : window.location.pathname);
    setSearch(next.toString());
  }

  function change(update: (next: URLSearchParams) => void) {
    const next = new URLSearchParams(search);
    update(next);
    next.delete('page');
    show(next);
  }

  const found = filterPlugins(plugins, params);
  const pages = Math.max(1, Math.ceil(found.length / pluginsPerPage));
  const page = Math.min(pages, Math.max(1, Number(params.get('page')) || 1));
  const shown = found.slice((page - 1) * pluginsPerPage, page * pluginsPerPage);

  const pageAddress = (number: number) => {
    const next = new URLSearchParams(search);
    next.set('page', String(number));
    return `?${next}`;
  };

  const select = (name: string, label: string, options: [value: string, text: string][]) => (
    <Label>
      {label}
      <NativeSelect
        value={params.get(name) ?? ''}
        onChange={({ target }) =>
          change((next) => (target.value ? next.set(name, target.value) : next.delete(name)))
        }
      >
        {options.map(([value, text]) => (
          <NativeSelectOption key={value} value={value}>
            {text}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </Label>
  );

  const checkboxes = (name: string, options: Record<string, string>) =>
    Object.entries(options).map(([value, text]) => (
      <Label key={value}>
        <Checkbox
          checked={params.has(name, value)}
          onCheckedChange={(checked) =>
            change((next) => (checked ? next.append(name, value) : next.delete(name, value)))
          }
        />
        {text}
      </Label>
    ));

  return (
    <>
      <Suspense>
        <AddressReader onChange={setSearch} />
      </Suspense>
      <Input
        type="search"
        aria-label="Search plugins"
        placeholder="Search plugins"
        value={params.get('q') ?? ''}
        onChange={({ target }) =>
          change((next) => (target.value ? next.set('q', target.value) : next.delete('q')))
        }
      />
      <div className="flex flex-wrap items-center gap-4">
        {select('endstone', 'Endstone', [
          ['', 'Any version'],
          ...endstoneVersions.map((version): [string, string] => [version, version]),
        ])}
        {select('category', 'Category', [['', 'All'], ...Object.entries(categories)])}
        {checkboxes('system', systemNames)}
        {checkboxes('language', languageNames)}
        {select('sort', 'Sort by', Object.entries(sortNames))}
        {search && (
          <Button variant="outline" onClick={() => show(new URLSearchParams())}>
            Clear
          </Button>
        )}
      </div>
      <p role="status">
        {found.length === 0
          ? 'No plugins match. Try fewer words or filters.'
          : `${found.length} ${found.length === 1 ? 'plugin' : 'plugins'}`}
      </p>
      {shown.map((plugin) => (
        <Item key={plugin.slug} variant="outline" render={<Link href={plugin.url} />}>
          <PluginFacts plugin={plugin} name={<h2>{plugin.name}</h2>} />
        </Item>
      ))}
      {pages > 1 && (
        <Pagination>
          <PaginationContent>
            {Array.from({ length: pages }, (_, index) => index + 1).map((number) => (
              <PaginationItem key={number}>
                <PaginationLink
                  href={pageAddress(number)}
                  isActive={number === page}
                  aria-label={`Page ${number}`}
                >
                  {number}
                </PaginationLink>
              </PaginationItem>
            ))}
          </PaginationContent>
        </Pagination>
      )}
    </>
  );
}

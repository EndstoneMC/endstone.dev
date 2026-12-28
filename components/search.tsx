'use client';
import {
  SearchDialog,
  SearchDialogClose,
  SearchDialogContent,
  SearchDialogFooter,
  SearchDialogHeader,
  SearchDialogIcon,
  SearchDialogInput,
  SearchDialogList,
  SearchDialogOverlay,
  TagsList,
  TagsListItem,
} from 'fumadocs-ui/components/dialog/search';
import type { SharedProps } from 'fumadocs-ui/contexts/search';
import { usePathname } from 'fumadocs-core/framework';
import { useStaticSearch } from 'fumadocs-core/search/client';
import { useI18n } from 'fumadocs-ui/contexts/i18n';
import { useState } from 'react';
import { getVersion, latestVersion, referenceVersions } from '@/lib/version';

const tagLabels: Record<string, string> = { docs: 'Guides', python: 'Python', cpp: 'C++' };

export default function DefaultSearchDialog(props: SharedProps) {
  const { locale } = useI18n(); // (optional) for i18n
  const version = getVersion(usePathname()) ?? latestVersion;
  // every page of `dev` is reference
  const tags =
    version === 'dev' ? ['python', 'cpp'] : referenceVersions.includes(version) ? ['docs', 'python', 'cpp'] : [];
  const [selected, setTag] = useState<string>();
  // a filter chosen on another version may not be offered on this one
  const tag = tags.find((value) => value === selected);
  const search = useStaticSearch({
    from: `/api/search/${version}/search.json`,
    locale,
    tag,
  });

  return (
    <SearchDialog {...search} {...props}>
      <SearchDialogOverlay />
      <SearchDialogContent>
        <SearchDialogHeader>
          <SearchDialogIcon />
          <SearchDialogInput />
          <SearchDialogClose />
        </SearchDialogHeader>
        <SearchDialogList />
        {tags.length > 0 && (
          <SearchDialogFooter className="flex flex-row">
            <TagsList tag={tag} onTagChange={setTag} allowClear>
              {tags.map((value) => (
                <TagsListItem key={value} value={value}>
                  {tagLabels[value]}
                </TagsListItem>
              ))}
            </TagsList>
          </SearchDialogFooter>
        )}
      </SearchDialogContent>
    </SearchDialog>
  );
}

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

export default function DefaultSearchDialog(props: SharedProps) {
  const { locale } = useI18n(); // (optional) for i18n
  const version = getVersion(usePathname()) ?? latestVersion;
  const hasReference = referenceVersions.includes(version);
  const [tag, setTag] = useState<string>();
  const search = useStaticSearch({
    from: `/api/search/${version}/search.json`,
    locale,
    tag: hasReference ? tag : undefined,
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
        {hasReference && (
          <SearchDialogFooter className="flex flex-row">
            <TagsList tag={tag} onTagChange={setTag} allowClear>
              <TagsListItem value="docs">Guides</TagsListItem>
              <TagsListItem value="python">Python</TagsListItem>
              <TagsListItem value="cpp">C++</TagsListItem>
            </TagsList>
          </SearchDialogFooter>
        )}
      </SearchDialogContent>
    </SearchDialog>
  );
}

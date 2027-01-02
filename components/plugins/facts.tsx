import { CalendarIcon, MonitorIcon, PackageIcon, ServerIcon, StarIcon, TagIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import {
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from '@/components/ui/item';
import type { PluginItem } from '@/lib/plugins/filter';
import { categories, formatDate, systemNames } from '@/lib/plugins/labels';

export function PluginFacts({
  plugin,
  name,
  version,
}: {
  plugin: PluginItem;
  name: ReactNode;
  version?: string;
}) {
  return (
    <>
      <ItemMedia variant="image" className="size-22 self-center!">
        <img src={plugin.picture} alt="" width={88} height={88} loading="lazy" />
      </ItemMedia>
      <ItemContent>
        <ItemTitle className="flex-wrap text-xl font-bold">
          {name}
          <span className="text-sm font-normal text-muted-foreground">
            by {plugin.authors.join(', ')}
          </span>
        </ItemTitle>
        <ItemDescription className={version && 'line-clamp-none'}>
          {plugin.description}
        </ItemDescription>
        <ItemActions className="flex-wrap gap-x-4 text-muted-foreground">
          {version && (
            <ItemActions>
              <PackageIcon size={16} />
              Version {version}
            </ItemActions>
          )}
          {plugin.worksWith && (
            <ItemActions>
              <ServerIcon size={16} />
              Endstone {plugin.worksWith}
            </ItemActions>
          )}
          <ItemActions>
            <TagIcon size={16} />
            {plugin.categories.map((category) => categories[category]).join(', ')}
          </ItemActions>
          {plugin.systems.length === 1 && (
            <ItemActions>
              <MonitorIcon size={16} />
              {systemNames[plugin.systems[0]]} only
            </ItemActions>
          )}
        </ItemActions>
      </ItemContent>
      <ItemContent className="items-end text-muted-foreground max-sm:w-full max-sm:flex-row max-sm:items-center max-sm:justify-center max-sm:gap-4">
        {plugin.stars > 0 && (
          <ItemActions className="font-semibold">
            <StarIcon size={16} fill="currentColor" aria-label="Stars" />
            {plugin.stars}
          </ItemActions>
        )}
        <ItemActions className="text-xs">
          <CalendarIcon size={16} className="sm:hidden" />
          {formatDate(plugin.published)}
        </ItemActions>
      </ItemContent>
    </>
  );
}

import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

// locator bar time in ms per tick, from https://github.com/EndstoneMC/endstone/pull/602
const crowds = [
  { name: '100 bots', ms: 23.2 },
  { name: '200 bots', ms: 132.2 },
];
const builds = [
  { name: 'Plain BDS', ms: 132.2 },
  { name: 'Endstone 0.11.17', ms: 48.5 },
  { name: 'Endstone 0.11.18', ms: 11.2 },
];
const budget = 50;

function Figure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <figure role="img" aria-label={label} className="not-prose my-6 rounded-xl border bg-fd-card p-4 text-sm">
      {children}
    </figure>
  );
}

function Bars({ title, rows }: { title: string; rows: { name: string; ms: number }[] }) {
  const percent = (ms: number) => `${(ms / Math.max(...rows.map((row) => row.ms))) * 100}%`;

  return (
    <Figure label={`${title}, where a whole tick is ${budget} ms. ${rows.map((row) => `${row.name}: ${row.ms} ms`).join('. ')}.`}>
      <p className="mb-3 font-medium">{title}</p>
      <div className="flex flex-col gap-3">
        {rows.map((row) => (
          <div key={row.name}>
            <div className="mb-1 flex justify-between gap-4">
              <span>{row.name}</span>
              <span className="font-medium tabular-nums">{row.ms} ms</span>
            </div>
            <div className="relative h-3">
              <div className="h-full rounded-e-sm bg-fd-primary" style={{ width: percent(row.ms) }} />
              <div
                className="absolute -inset-y-1 border-s-2 border-dashed border-fd-muted-foreground"
                style={{ left: percent(budget) }}
              />
            </div>
          </div>
        ))}
      </div>
      <p className="mt-2" style={{ paddingInlineStart: percent(budget) }}>
        <span className="inline-block border-s-2 border-dashed border-fd-muted-foreground ps-2">
          {budget} ms: a whole tick
        </span>
      </p>
    </Figure>
  );
}

export function Growth() {
  return <Bars title="Locator bar time per tick, plain BDS" rows={crowds} />;
}

export function Result() {
  return <Bars title="Locator bar time per tick, 200 bots" rows={builds} />;
}

const players = ['A', 'B', 'C', 'D', 'E', 'F'];

// one square for each ordered pair of players, filled when the pair is worked out
function Pairs({ title, changed }: { title: string; changed?: string }) {
  return (
    <div className="flex flex-col items-center gap-2 text-center">
      <p className="font-medium">{title}</p>
      <div className="grid grid-cols-[repeat(7,1.25rem)] gap-0.5 font-mono text-xs leading-5">
        <span />
        {players.map((player) => (
          <span key={player} className={cn(player === changed && 'font-bold underline')}>
            {player}
          </span>
        ))}
        {players.map((viewer) => [
          <span key={viewer} className={cn(viewer === changed && 'font-bold underline')}>
            {viewer}
          </span>,
          ...players.map((other) => (
            <span
              key={viewer + other}
              className={cn(
                'rounded-sm',
                viewer !== other && (!changed || viewer === changed || other === changed)
                  ? 'bg-fd-primary'
                  : viewer !== other && 'border',
              )}
            />
          )),
        ])}
      </div>
    </div>
  );
}

export function Design() {
  return (
    <Figure label="Before: the locator bar sender and the player-location sender each go through every pair of players on every tick. After: one manager reads each player every tick and works out only the pairs with a player that changed, and one connection per pair serves both kinds of packet.">
      <p className="font-medium">Before: two senders, every pair, every tick</p>
      <p className="mt-1 text-fd-muted-foreground">One square per pair: a row's player seeing a column's player.</p>
      <div className="mt-3 flex flex-wrap justify-around gap-4">
        <Pairs title="Locator bar sender" />
        <Pairs title="Player-location sender" />
      </div>
      <p className="mt-5 border-t pt-4 font-medium">After: one manager, only the pairs that changed</p>
      <ol className="mt-2 list-decimal ps-5">
        <li>Read each player every tick.</li>
        <li>Player C moved: work out the pairs with C.</li>
        <li>One connection per pair holds the state for both packet kinds.</li>
      </ol>
      <div className="mt-3 flex justify-center">
        <Pairs title="Both packets" changed="C" />
      </div>
    </Figure>
  );
}

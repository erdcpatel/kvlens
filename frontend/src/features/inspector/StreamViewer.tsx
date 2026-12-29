import { Clock, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CopyButton } from '@/components/shared/CopyButton';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { formatNumber } from '@/lib/format';
import { filterStreamEntries, normalizeStreamEntries } from './stream-utils';

export interface StreamViewerProps {
  value: unknown;
}

export function StreamViewer({ value }: StreamViewerProps) {
  const [query, setQuery] = useState('');

  const entries = useMemo(() => normalizeStreamEntries(value), [value]);
  const filtered = useMemo(() => filterStreamEntries(entries, query), [entries, query]);

  return (
    <div className="flex flex-col gap-3" data-testid="stream-viewer">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="streamFilterInput"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter stream IDs, field names, or values..."
            className="h-8 pl-8 text-xs"
            data-testid="stream-filter-input"
          />
        </div>
        <Badge variant="outline" className="font-mono text-[11px]" data-testid="stream-count-badge">
          {formatNumber(filtered.length)} / {formatNumber(entries.length)}
        </Badge>
      </div>

      {filtered.length === 0 ? (
        <p className="py-8 text-center text-xs text-muted-foreground">
          No stream entries match your filter.
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {filtered.map((entry) => (
            <div
              key={entry.id}
              className="rounded-lg border border-border bg-card/70 p-3 text-xs"
              data-testid={`stream-entry-${entry.id}`}
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2">
                <div className="flex flex-wrap items-center gap-2">
                  <code className="font-mono font-semibold text-primary">{entry.id}</code>
                  {entry.relativeTime ? (
                    <Badge variant="secondary" className="gap-1 font-mono text-[10px]">
                      <Clock className="size-2.5" />
                      {entry.relativeTime}
                    </Badge>
                  ) : null}
                  {entry.formattedDate ? (
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {entry.formattedDate}
                    </span>
                  ) : null}
                </div>
                <div className="flex items-center gap-1">
                  <CopyButton value={entry.id} label="ID" className="h-6 px-1.5 text-[10px]" />
                  <CopyButton
                    value={JSON.stringify({ id: entry.id, fields: entry.fields }, null, 2)}
                    label="JSON"
                    className="h-6 px-1.5 text-[10px]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-1.5">
                {Object.entries(entry.fields).map(([field, val]) => (
                  <div
                    key={field}
                    className="grid grid-cols-12 items-start gap-2 rounded bg-background/60 px-2 py-1"
                  >
                    <span className="col-span-4 truncate font-mono font-medium text-purple-700 dark:text-purple-300">
                      {field}
                    </span>
                    <span className="col-span-8 break-all font-mono text-foreground">{val}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

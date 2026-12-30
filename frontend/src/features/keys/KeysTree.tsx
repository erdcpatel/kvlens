import { useVirtualizer } from '@tanstack/react-virtual';
import {
  ChevronDown,
  ChevronRight,
  Filter,
  Folder,
  FolderOpen,
  KeyRound,
  Plus,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { EmptyState } from '@/components/shared/EmptyState';
import { TypeBadge } from '@/components/shared/TypeBadge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatNumber, formatTtl } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useUiStore } from '@/stores/ui-store';
import { type KeyItem, STANDARD_DELIMITERS, useKeysStore } from './keys-store';
import { buildKeyTree, flattenKeyTree } from './tree-utils';

export interface KeysTreeProps {
  visibleKeys: KeyItem[];
}

export function KeysTree({ visibleKeys }: KeysTreeProps) {
  const parentRef = useRef<HTMLDivElement>(null);
  const delimiters = useKeysStore((s) => s.delimiters);
  const addDelimiter = useKeysStore((s) => s.addDelimiter);
  const removeDelimiter = useKeysStore((s) => s.removeDelimiter);
  const toggleDelimiter = useKeysStore((s) => s.toggleDelimiter);
  const selectedKey = useUiStore((s) => s.activeDetailKey);
  const setSelectedKey = useUiStore((s) => s.setActiveDetailKey);
  const setSearchScope = useKeysStore((s) => s.setSearchScope);
  const setSearchQuery = useKeysStore((s) => s.setSearchQuery);

  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(() => new Set());
  const [folderPages, setFolderPages] = useState<Map<string, number>>(() => new Map());
  const [customDelim, setCustomDelim] = useState('');

  const tree = useMemo(() => buildKeyTree(visibleKeys, delimiters), [visibleKeys, delimiters]);
  const rows = useMemo(
    () => flattenKeyTree(tree, expandedFolders, folderPages),
    [tree, expandedFolders, folderPages],
  );

  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 38,
    overscan: 15,
  });

  const toggleFolder = (folderId: string) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderId)) next.delete(folderId);
      else next.add(folderId);
      return next;
    });
  };

  const expandMoreInFolder = (folderId: string) => {
    setFolderPages((prev) => {
      const next = new Map(prev);
      next.set(folderId, (next.get(folderId) ?? 1) + 1);
      return next;
    });
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Multi-delimiter chips bar */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-border bg-surface/40 px-3 py-1.5 text-xs">
        <span className="text-[11px] font-medium text-muted-foreground">Split by:</span>
        {STANDARD_DELIMITERS.map((d) => {
          const active = delimiters.includes(d);
          return (
            <button
              key={d}
              type="button"
              onClick={() => toggleDelimiter(d)}
              className={cn(
                'inline-flex h-5 min-w-5 items-center justify-center rounded border px-1.5 font-mono text-[11px] font-medium transition-colors cursor-pointer',
                active
                  ? 'border-primary/40 bg-primary/15 text-primary'
                  : 'border-border bg-transparent text-muted-foreground hover:bg-accent hover:text-foreground',
              )}
              title={active ? `Disable delimiter "${d}"` : `Enable delimiter "${d}"`}
            >
              {d}
            </button>
          );
        })}
        {delimiters
          .filter((d) => !(STANDARD_DELIMITERS as readonly string[]).includes(d))
          .map((d) => (
            <Badge key={d} variant="default" className="gap-1 font-mono text-[11px]">
              <span>{d}</span>
              {delimiters.length > 1 ? (
                <button
                  type="button"
                  aria-label={`Remove delimiter ${d}`}
                  onClick={() => removeDelimiter(d)}
                  className="hover:text-foreground cursor-pointer"
                >
                  <X className="size-2.5" />
                </button>
              ) : null}
            </Badge>
          ))}

        <div className="ml-1 flex items-center gap-1">
          <Input
            value={customDelim}
            onChange={(e) => setCustomDelim(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && customDelim.trim()) {
                addDelimiter(customDelim);
                setCustomDelim('');
              }
            }}
            placeholder="Add delimiter (:: / .)"
            className="h-6 w-36 px-2 font-mono text-[11px]"
            data-testid="tree-delimiter-input"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-6 px-1.5 text-[11px]"
            onClick={() => {
              if (customDelim.trim()) {
                addDelimiter(customDelim);
                setCustomDelim('');
              }
            }}
          >
            <Plus className="size-3" />
          </Button>
        </div>

        <div className="ml-auto flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 px-2 text-[11px]"
            onClick={() => setExpandedFolders(new Set())}
          >
            Collapse All
          </Button>
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={KeyRound}
          title="No keys to display in tree"
          description="Load keys or adjust your filters to inspect namespaces."
          className="m-auto max-w-md"
        />
      ) : (
        <div
          ref={parentRef}
          className="min-h-0 flex-1 overflow-auto p-1"
          data-testid="keys-tree-scroll"
        >
          <div
            style={{
              height: `${rowVirtualizer.getTotalSize()}px`,
              width: '100%',
              position: 'relative',
            }}
          >
            {rowVirtualizer.getVirtualItems().map((vRow) => {
              const row = rows[vRow.index];
              if (!row) return null;

              return (
                <div
                  key={row.id}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    height: `${vRow.size}px`,
                    transform: `translateY(${vRow.start}px)`,
                    paddingLeft: `${row.depth * 18 + 8}px`,
                  }}
                  className="flex items-center pr-3"
                >
                  {row.kind === 'folder' && row.folderId ? (
                    <div className="group flex h-8.5 w-full items-center gap-1 rounded px-2 text-left text-[13px] hover:bg-accent/50">
                      <button
                        type="button"
                        onClick={() => {
                          if (row.folderId) toggleFolder(row.folderId);
                        }}
                        className="flex min-w-0 flex-1 items-center gap-1.5 text-left cursor-pointer"
                        data-testid={`tree-folder-${row.folderId}`}
                      >
                        {row.expanded ? (
                          <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
                        ) : (
                          <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
                        )}
                        {row.expanded ? (
                          <FolderOpen className="size-3.5 shrink-0 text-primary/75" />
                        ) : (
                          <Folder className="size-3.5 shrink-0 text-muted-foreground" />
                        )}
                        <span className="truncate font-mono font-medium text-foreground">
                          {row.label}
                          <span className="text-muted-foreground">{row.delimiter}</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (row.folderId) {
                            setSearchScope('local');
                            setSearchQuery(`${row.folderId}*`);
                          }
                        }}
                        title={`Filter keys matching ${row.folderId}*`}
                        className="inline-flex h-6 shrink-0 items-center gap-1 rounded border border-border bg-background/70 px-1.5 text-[11px] font-medium text-muted-foreground opacity-0 transition-opacity hover:border-primary/40 hover:text-primary group-hover:opacity-100 focus-visible:opacity-100 cursor-pointer"
                        data-testid={`tree-filter-${row.folderId}`}
                      >
                        <Filter className="size-3" />
                        <span>Filter</span>
                      </button>
                      <Badge variant="outline" className="shrink-0 font-mono text-[11px]">
                        {formatNumber(row.totalKeys)}
                      </Badge>
                    </div>
                  ) : row.kind === 'key' && row.keyItem ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (row.keyItem) setSelectedKey(row.keyItem.name);
                      }}
                      title={row.keyItem.name}
                      className={cn(
                        'flex h-8.5 w-full items-center gap-2 rounded px-2 text-left text-[13px] transition-colors cursor-pointer',
                        selectedKey === row.keyItem.name
                          ? 'bg-primary/12 text-foreground shadow-[inset_2px_0_0_var(--primary)]'
                          : 'hover:bg-accent/40',
                      )}
                    >
                      <KeyRound className="size-3 shrink-0 text-muted-foreground/70" />
                      <span className="truncate font-mono">{row.label}</span>
                      <TypeBadge type={row.keyItem.type} className="ml-auto" />
                      <span
                        className={cn(
                          'w-16 text-right font-mono text-xs tabular-nums',
                          row.keyItem.ttl === -1
                            ? 'text-muted-foreground/70'
                            : row.keyItem.ttl === -2 ||
                                (row.keyItem.ttl > 0 && row.keyItem.ttl < 60)
                              ? 'font-semibold text-destructive'
                              : 'font-medium text-amber-700 dark:text-amber-400',
                        )}
                      >
                        {row.keyItem.ttl === -1 ? '∞' : formatTtl(row.keyItem.ttl)}
                      </span>
                    </button>
                  ) : row.kind === 'more' && row.folderId ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (row.folderId) expandMoreInFolder(row.folderId);
                      }}
                      className="flex h-7 items-center gap-1.5 rounded border border-dashed border-primary/40 bg-primary/5 px-2.5 text-[11px] font-medium text-primary hover:bg-primary/15 cursor-pointer"
                      data-testid={`tree-show-more-${row.folderId}`}
                    >
                      <span>
                        {row.label} ({formatNumber(row.remainingCount)} remaining)
                      </span>
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

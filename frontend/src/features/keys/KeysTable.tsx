import { useVirtualizer } from '@tanstack/react-virtual';
import { AlertTriangle, ArrowDown, ArrowUp, Eye, KeyRound, Loader2, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { CopyButton } from '@/components/shared/CopyButton';
import { EmptyState } from '@/components/shared/EmptyState';
import { TypeBadge } from '@/components/shared/TypeBadge';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { usePermissions } from '@/hooks/usePermissions';
import { formatNumber, formatTtl } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useUiStore } from '@/stores/ui-store';
import { type KeyItem, MEMORY_CEILING_KEYS, type SortField, useKeysStore } from './keys-store';

export interface KeysTableProps {
  visibleKeys: KeyItem[];
}

export function KeysTable({ visibleKeys }: KeysTableProps) {
  const parentRef = useRef<HTMLDivElement>(null);
  const initialLoading = useKeysStore((s) => s.initialLoading);
  const scanning = useKeysStore((s) => s.scanning);
  const cursor = useKeysStore((s) => s.cursor);
  const memoryLimitHit = useKeysStore((s) => s.memoryLimitHit);
  const memoryCeiling = useKeysStore((s) => s.memoryCeiling);
  const raiseMemoryCeiling = useKeysStore((s) => s.raiseMemoryCeiling);
  const selectedKeys = useKeysStore((s) => s.selectedKeys);
  const sortBy = useKeysStore((s) => s.sortBy);
  const sortDir = useKeysStore((s) => s.sortDir);
  const delimiters = useKeysStore((s) => s.delimiters);
  const toggleSort = useKeysStore((s) => s.toggleSort);
  const toggleSelectKey = useKeysStore((s) => s.toggleSelectKey);
  const selectAllVisible = useKeysStore((s) => s.selectAllVisible);
  const deleteSingleKey = useKeysStore((s) => s.deleteSingleKey);
  const cancelScan = useKeysStore((s) => s.cancelScan);

  const selectedKey = useUiStore((s) => s.activeDetailKey);
  const setSelectedKey = useUiStore((s) => s.setActiveDetailKey);
  const { isReadOnly } = usePermissions();

  const [pendingDeleteKey, setPendingDeleteKey] = useState<string | null>(null);

  const visibleKeyNames = visibleKeys.map((k) => k.name);
  const allVisibleSelected =
    visibleKeyNames.length > 0 && visibleKeyNames.every((name) => selectedKeys.has(name));

  const rowVirtualizer = useVirtualizer({
    count: visibleKeys.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 46,
    overscan: 15,
  });

  const virtualItems = rowVirtualizer.getVirtualItems();
  const paddingTop = virtualItems.length > 0 ? virtualItems[0].start : 0;
  const paddingBottom =
    virtualItems.length > 0
      ? rowVirtualizer.getTotalSize() - virtualItems[virtualItems.length - 1].end
      : 0;

  const sortedDelimiters = [...delimiters].sort((a, b) => b.length - a.length);
  const splitKeyPrefix = (name: string): { prefix: string; leaf: string } => {
    let bestIdx = -1;
    let bestLen = 0;
    for (const d of sortedDelimiters) {
      if (!d) continue;
      const idx = name.lastIndexOf(d);
      if (idx >= 0 && idx + d.length < name.length) {
        if (idx > bestIdx || (idx === bestIdx && d.length > bestLen)) {
          bestIdx = idx;
          bestLen = d.length;
        }
      }
    }
    if (bestIdx < 0) return { prefix: '', leaf: name };
    const cut = bestIdx + bestLen;
    return { prefix: name.slice(0, cut), leaf: name.slice(cut) };
  };

  const renderSortIcon = (field: SortField) => {
    if (sortBy !== field) return null;
    return sortDir === 'asc' ? (
      <ArrowUp className="inline size-3 text-primary" />
    ) : (
      <ArrowDown className="inline size-3 text-primary" />
    );
  };

  if (initialLoading && visibleKeys.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8">
        <Loader2 className="size-8 animate-spin text-primary" />
        <p className="text-xs text-muted-foreground">Scanning Redis keyspace...</p>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Shimmer progress bar during active scans */}
      {scanning ? (
        <div
          className="flex items-center justify-between border-b border-primary/30 bg-primary/10 px-3 py-1 text-[11px] text-primary"
          data-testid="keys-scan-shimmer"
        >
          <span className="flex items-center gap-1.5 font-mono">
            <Loader2 className="size-3 animate-spin" />
            Scanning cursor: {cursor.length > 36 ? `${cursor.slice(0, 36)}…` : cursor}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-5 px-2 text-[10px]"
            onClick={cancelScan}
          >
            Cancel Scan
          </Button>
        </div>
      ) : null}

      {/* 100K Memory Safety Ceiling Banner */}
      {memoryLimitHit ? (
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-800 dark:text-amber-300"
          data-testid="memory-limit-banner"
        >
          <span className="flex items-center gap-2">
            <AlertTriangle className="size-4 shrink-0" />
            <span>
              Browser memory safety ceiling reached ({formatNumber(memoryCeiling)} keys). Refine
              your pattern or use Remote SCAN.
            </span>
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-6 border-amber-500/40 px-2 text-xs text-amber-800 hover:bg-amber-500/20 dark:text-amber-200"
            onClick={() => raiseMemoryCeiling(MEMORY_CEILING_KEYS)}
          >
            Raise Ceiling (+{formatNumber(MEMORY_CEILING_KEYS)})
          </Button>
        </div>
      ) : null}

      {visibleKeys.length === 0 ? (
        <EmptyState
          icon={KeyRound}
          title="No keys match the current view"
          description="Try clearing your search filter, switching TTL/type filters, or running a Remote SCAN."
          className="m-auto max-w-md"
        />
      ) : (
        <div
          ref={parentRef}
          className="min-h-0 flex-1 overflow-auto"
          data-testid="keys-table-scroll"
        >
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 z-20 border-b border-border bg-surface/95 backdrop-blur-sm">
              <tr>
                <th className="w-10 px-3 py-2">
                  <input
                    type="checkbox"
                    aria-label="Select all visible keys"
                    checked={allVisibleSelected}
                    onChange={() => selectAllVisible(visibleKeyNames)}
                    className="size-3.5 appearance-none rounded-[3px] border border-border bg-transparent checked:border-primary checked:bg-primary checked:bg-[url('data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2016%2016%22%20fill%3D%22none%22%20stroke%3D%22white%22%20stroke-width%3D%222.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpath%20d%3D%22M3.5%208.5L6.5%2011.5L12.5%204.5%22%2F%3E%3C%2Fsvg%3E')] checked:bg-center checked:bg-no-repeat focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                    data-testid="select-all-keys-checkbox"
                  />
                </th>
                <th className="px-3 py-2 font-semibold text-muted-foreground">
                  <button
                    type="button"
                    onClick={() => toggleSort('name')}
                    className="inline-flex items-center gap-1 hover:text-foreground cursor-pointer"
                  >
                    Key Name {renderSortIcon('name')}
                  </button>
                </th>
                <th className="w-28 px-3 py-2 font-semibold text-muted-foreground">
                  <button
                    type="button"
                    onClick={() => toggleSort('type')}
                    className="inline-flex items-center gap-1 hover:text-foreground cursor-pointer"
                  >
                    Type {renderSortIcon('type')}
                  </button>
                </th>
                <th className="w-28 px-3 py-2 font-semibold text-muted-foreground">
                  <button
                    type="button"
                    onClick={() => toggleSort('ttl')}
                    className="inline-flex items-center gap-1 hover:text-foreground cursor-pointer"
                  >
                    TTL {renderSortIcon('ttl')}
                  </button>
                </th>
                <th className="w-28 px-3 py-2 text-right font-semibold text-muted-foreground">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {paddingTop > 0 ? (
                <tr>
                  <td colSpan={5} style={{ height: `${paddingTop}px` }} />
                </tr>
              ) : null}

              {virtualItems.map((vRow) => {
                const item = visibleKeys[vRow.index];
                if (!item) return null;
                const isChecked = selectedKeys.has(item.name);
                const isInspected = selectedKey === item.name;
                return (
                  <tr
                    key={item.name}
                    style={{ height: '46px' }}
                    onClick={() => setSelectedKey(item.name)}
                    className={cn(
                      'group border-b border-border/50 transition-colors cursor-pointer',
                      isInspected
                        ? 'bg-primary/12 shadow-[inset_2px_0_0_var(--primary)]'
                        : isChecked
                          ? 'bg-primary/8'
                          : 'odd:bg-card/20 hover:bg-accent/50',
                    )}
                    data-testid={`key-row-${vRow.index}`}
                  >
                    <td className="w-10 px-3">
                      <input
                        type="checkbox"
                        aria-label={`Select ${item.name}`}
                        checked={isChecked}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSelectKey(item.name, vRow.index, e.shiftKey, visibleKeyNames);
                        }}
                        onChange={() => {}}
                        className="size-3.5 appearance-none rounded-[3px] border border-border bg-transparent checked:border-primary checked:bg-primary checked:bg-[url('data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2016%2016%22%20fill%3D%22none%22%20stroke%3D%22white%22%20stroke-width%3D%222.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpath%20d%3D%22M3.5%208.5L6.5%2011.5L12.5%204.5%22%2F%3E%3C%2Fsvg%3E')] checked:bg-center checked:bg-no-repeat focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                      />
                    </td>
                    <td className="max-w-0 px-3">
                      <div className="flex items-center gap-1.5">
                        {(() => {
                          const { prefix, leaf } = splitKeyPrefix(item.name);
                          return (
                            <span className="truncate font-mono text-[13px]" title={item.name}>
                              {prefix ? (
                                <span className="text-muted-foreground">{prefix}</span>
                              ) : null}
                              <span className="font-medium text-foreground">{leaf}</span>
                            </span>
                          );
                        })()}
                      </div>
                    </td>
                    <td className="w-28 px-3">
                      <TypeBadge type={item.type} />
                    </td>
                    <td
                      className={cn(
                        'w-28 px-3 font-mono text-xs tabular-nums',
                        item.ttl === -1
                          ? 'text-muted-foreground/70'
                          : item.ttl === -2 || (item.ttl > 0 && item.ttl < 60)
                            ? 'font-semibold text-destructive'
                            : 'font-medium text-amber-700 dark:text-amber-400',
                      )}
                    >
                      {item.ttl === -1 ? '∞' : formatTtl(item.ttl)}
                    </td>
                    <td
                      className="w-28 px-3 text-right"
                      onClick={(e) => e.stopPropagation()}
                      onKeyDown={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-0.5 opacity-45 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                        <CopyButton value={item.name} label="" className="size-6 px-0" />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          className="size-6 text-muted-foreground hover:text-foreground"
                          aria-label={`Inspect ${item.name}`}
                          onClick={() => setSelectedKey(item.name)}
                        >
                          <Eye className="size-3" />
                        </Button>
                        {!isReadOnly ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            className="size-6 text-muted-foreground hover:text-destructive"
                            aria-label={`Delete ${item.name}`}
                            onClick={() => setPendingDeleteKey(item.name)}
                          >
                            <Trash2 className="size-3" />
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}

              {paddingBottom > 0 ? (
                <tr>
                  <td colSpan={5} style={{ height: `${paddingBottom}px` }} />
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      )}

      <AlertDialog
        open={Boolean(pendingDeleteKey)}
        onOpenChange={(o) => !o && setPendingDeleteKey(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Redis key?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently unlink{' '}
              <code className="rounded bg-muted px-1 py-0.5 font-mono text-foreground">
                {pendingDeleteKey}
              </code>{' '}
              from the active Redis instance.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (pendingDeleteKey) {
                  void deleteSingleKey(pendingDeleteKey);
                  setPendingDeleteKey(null);
                }
              }}
            >
              Delete Key
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

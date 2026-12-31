import {
  Bookmark,
  Download,
  FolderTree,
  Globe,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { usePermissions } from '@/hooks/usePermissions';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useUiStore } from '@/stores/ui-store';
import { AUTO_REFRESH_INTERVALS, type TtlFilter, useKeysStore } from './keys-store';

const TYPE_PILLS = [
  { id: 'all', label: 'All', activeClass: 'bg-primary/20 text-primary' },
  {
    id: 'string',
    label: 'STR',
    activeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  },
  { id: 'hash', label: 'HASH', activeClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300' },
  { id: 'list', label: 'LIST', activeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' },
  {
    id: 'set',
    label: 'SET',
    activeClass: 'bg-violet-500/15 text-violet-700 dark:text-violet-300',
  },
  { id: 'zset', label: 'ZSET', activeClass: 'bg-pink-500/15 text-pink-700 dark:text-pink-300' },
  {
    id: 'stream',
    label: 'STREAM',
    activeClass: 'bg-orange-500/15 text-orange-700 dark:text-orange-300',
  },
  {
    id: 'ReJSON-RL',
    label: 'JSON',
    activeClass: 'bg-teal-500/15 text-teal-700 dark:text-teal-300',
  },
];

export interface KeysToolbarProps {
  visibleCount: number;
  onOpenNamespaces: () => void;
  onOpenExport: () => void;
  onOpenBulkDelete: () => void;
}

export function KeysToolbar({
  visibleCount,
  onOpenNamespaces,
  onOpenExport,
  onOpenBulkDelete,
}: KeysToolbarProps) {
  const keysCount = useKeysStore((s) => s.keys.length);
  const totalEstimate = useKeysStore((s) => s.totalEstimate);
  const hasMore = useKeysStore((s) => s.hasMore);
  const scanning = useKeysStore((s) => s.scanning);
  const memoryLimitHit = useKeysStore((s) => s.memoryLimitHit);
  const memoryCeiling = useKeysStore((s) => s.memoryCeiling);
  const searchQuery = useKeysStore((s) => s.searchQuery);
  const setSearchQuery = useKeysStore((s) => s.setSearchQuery);
  const searchScope = useKeysStore((s) => s.searchScope);
  const setSearchScope = useKeysStore((s) => s.setSearchScope);
  const typeFilter = useKeysStore((s) => s.typeFilter);
  const setTypeFilter = useKeysStore((s) => s.setTypeFilter);
  const ttlFilter = useKeysStore((s) => s.ttlFilter);
  const setTtlFilter = useKeysStore((s) => s.setTtlFilter);
  const batchSize = useKeysStore((s) => s.batchSize);
  const setBatchSize = useKeysStore((s) => s.setBatchSize);
  const viewMode = useKeysStore((s) => s.viewMode);
  const setViewMode = useKeysStore((s) => s.setViewMode);
  const autoRefresh = useKeysStore((s) => s.autoRefresh);
  const autoRefreshIntervalSec = useKeysStore((s) => s.autoRefreshIntervalSec);
  const setAutoRefresh = useKeysStore((s) => s.setAutoRefresh);
  const setAutoRefreshIntervalSec = useKeysStore((s) => s.setAutoRefreshIntervalSec);
  const savedViews = useKeysStore((s) => s.savedViews);
  const saveCurrentView = useKeysStore((s) => s.saveCurrentView);
  const applySavedView = useKeysStore((s) => s.applySavedView);
  const deleteSavedView = useKeysStore((s) => s.deleteSavedView);
  const resetAndScan = useKeysStore((s) => s.resetAndScan);
  const loadMore = useKeysStore((s) => s.loadMore);
  const triggerRemoteScan = useKeysStore((s) => s.triggerRemoteScan);

  const openKeyCreate = useUiStore((s) => s.openKeyCreate);
  const { isReadOnly } = usePermissions();

  const [newViewLabel, setNewViewLabel] = useState('');
  const [saveViewOpen, setSaveViewOpen] = useState(false);

  const showRemoteFallback =
    searchScope === 'local' && searchQuery.trim().length > 0 && visibleCount === 0 && !scanning;

  return (
    <div className="flex shrink-0 flex-col border-b border-border bg-surface/60">
      {/* Row 1: Search bar (capped) + View Toggle + Inline 1-Click Type & TTL filters + New Key */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-2.5 pb-1.5">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <div className="relative flex min-w-[260px] w-full max-w-lg flex-1 items-center">
            <Search className="pointer-events-none absolute left-3 size-4 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  if (e.shiftKey || searchScope === 'remote' || showRemoteFallback) {
                    e.preventDefault();
                    void triggerRemoteScan(searchQuery);
                  }
                }
              }}
              placeholder={
                searchScope === 'local'
                  ? 'Filter keys (glob *, /regex/)…'
                  : 'Remote SCAN pattern (Enter)…'
              }
              className="h-9 pr-28 pl-9 text-sm"
              data-testid="keys-search-input"
            />

            <div className="absolute right-1.5 flex items-center gap-1">
              {searchQuery ? (
                <>
                  <Badge
                    variant="outline"
                    className="h-5 px-1.5 font-mono text-xs tabular-nums"
                    data-testid="search-match-badge"
                  >
                    {formatNumber(visibleCount)}
                  </Badge>
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => {
                      setSearchQuery('');
                      if (searchScope === 'remote') {
                        void triggerRemoteScan('*');
                      }
                    }}
                    className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                    data-testid="clear-search-btn"
                  >
                    <X className="size-3.5" />
                  </button>
                </>
              ) : null}

              <button
                type="button"
                onClick={() => setSearchScope(searchScope === 'local' ? 'remote' : 'local')}
                className={cn(
                  'rounded px-1.5 py-0.5 text-[11px] font-semibold uppercase cursor-pointer',
                  searchScope === 'local'
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
                )}
                title={
                  searchScope === 'local'
                    ? 'Local instant filter (zero network). Click to switch to Remote SCAN.'
                    : 'Remote Redis SCAN mode. Click to switch to Local instant filter.'
                }
                data-testid="search-scope-toggle"
              >
                {searchScope}
              </button>
            </div>
          </div>

          {/* Inline 1-Click Type Filter Pills */}
          <div className="flex flex-wrap items-center gap-0.5 rounded-md border border-border bg-background/60 p-0.5">
            {TYPE_PILLS.map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setTypeFilter(pill.id)}
                className={cn(
                  'rounded px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer',
                  typeFilter === pill.id
                    ? pill.activeClass
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
                data-testid={`type-pill-${pill.id}`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          {/* Inline TTL Filter */}
          <select
            aria-label="TTL filter"
            value={ttlFilter}
            onChange={(e) => setTtlFilter(e.target.value as TtlFilter)}
            className="h-9 rounded-md border border-input bg-background px-2 text-xs text-foreground"
            data-testid="ttl-filter-select"
          >
            <option value="all">TTL: All</option>
            <option value="expiring">TTL: Expiring</option>
            <option value="persistent">TTL: Persistent</option>
          </select>
        </div>

        <Button
          type="button"
          size="sm"
          className="h-9 shrink-0 gap-1.5 px-3 text-xs font-semibold"
          disabled={isReadOnly}
          onClick={() => openKeyCreate()}
          data-testid="new-key-btn"
        >
          <Plus className="size-4" />
          <span>New Key</span>
        </Button>
      </div>

      {/* Row 2: Always-visible Saved Views Chip Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/40 px-4 py-1 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            <Bookmark className="size-3" />
            Views:
          </span>
          {savedViews.length === 0 ? (
            <span className="text-xs text-muted-foreground/80">No saved views yet</span>
          ) : (
            savedViews.map((v) => (
              <span
                key={v.id}
                className="inline-flex items-center gap-1 rounded border border-primary/30 bg-primary/10 px-2 py-0.5 text-xs text-primary"
              >
                <button
                  type="button"
                  onClick={() => applySavedView(v)}
                  className="font-medium hover:underline cursor-pointer"
                  title={`Pattern: ${v.pattern || '*'} · Type: ${v.typeFilter} · TTL: ${v.ttlFilter}`}
                >
                  {v.label}
                </button>
                <button
                  type="button"
                  aria-label={`Delete view ${v.label}`}
                  onClick={() => deleteSavedView(v.id)}
                  className="rounded p-0.5 text-primary/70 hover:text-destructive cursor-pointer"
                >
                  <X className="size-3" />
                </button>
              </span>
            ))
          )}
        </div>

        <DropdownMenu open={saveViewOpen} onOpenChange={setSaveViewOpen}>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-6 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
              data-testid="save-view-btn"
            >
              <Plus className="size-3" />
              <span>Save View</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64 p-2.5">
            <div className="flex gap-1.5">
              <Input
                value={newViewLabel}
                onChange={(e) => setNewViewLabel(e.target.value)}
                placeholder="View name…"
                className="h-8 text-xs"
                autoFocus
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === 'Enter' && newViewLabel.trim()) {
                    saveCurrentView(newViewLabel);
                    setNewViewLabel('');
                    setSaveViewOpen(false);
                  }
                }}
              />
              <Button
                type="button"
                size="sm"
                className="h-8 px-2.5 text-xs"
                onClick={() => {
                  if (newViewLabel.trim()) {
                    saveCurrentView(newViewLabel);
                    setNewViewLabel('');
                    setSaveViewOpen(false);
                  }
                }}
              >
                Save
              </Button>
            </div>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Row 3: View Mode | Telemetry & Loading | Polling | Secondary Tools */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/50 bg-background/25 px-4 py-1.5">
        <div className="flex flex-wrap items-center gap-2">
          {/* Group 1: View Mode Segmented Control */}
          <div className="flex shrink-0 items-center gap-0.5 rounded-md border border-border bg-background p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={cn(
                'inline-flex h-6.5 items-center gap-1.5 rounded px-2.5 text-xs font-medium transition-colors cursor-pointer',
                viewMode === 'table'
                  ? 'border border-primary/40 bg-primary/20 text-primary shadow-xs'
                  : 'border border-transparent text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
              data-testid="view-mode-table"
            >
              <Table2 className="size-3.5" />
              <span>Table</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('tree')}
              className={cn(
                'inline-flex h-6.5 items-center gap-1.5 rounded px-2.5 text-xs font-medium transition-colors cursor-pointer',
                viewMode === 'tree'
                  ? 'border border-primary/40 bg-primary/20 text-primary shadow-xs'
                  : 'border border-transparent text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
              data-testid="view-mode-tree"
            >
              <FolderTree className="size-3.5" />
              <span>Tree</span>
            </button>
          </div>

          <span className="hidden h-4 w-px bg-border sm:inline-block" aria-hidden="true" />

          {/* Group 2: Calm Read-Only Telemetry & Fetch Controls */}
          <span
            className="inline-flex items-center gap-1.5 px-1 font-mono text-xs tabular-nums text-muted-foreground"
            data-testid="keys-loaded-telemetry"
          >
            <span
              className={cn(
                'size-1.5 rounded-full',
                scanning ? 'bg-sky-400 animate-pulse' : hasMore ? 'bg-amber-400' : 'bg-emerald-500',
              )}
              aria-hidden="true"
            />
            <span>Loaded</span>
            <strong className="font-semibold text-foreground">{formatNumber(keysCount)}</strong>
            {totalEstimate !== null ? (
              <>
                <span className="text-muted-foreground/60">/</span>
                <span className="text-foreground/85">{formatNumber(totalEstimate)}</span>
              </>
            ) : null}
            <span>keys</span>
          </span>

          <select
            aria-label="SCAN batch size"
            value={batchSize}
            onChange={(e) => setBatchSize(Number(e.target.value))}
            className="h-7.5 rounded-md border border-border bg-background/70 px-2 font-mono text-xs text-muted-foreground hover:text-foreground focus:text-foreground"
            data-testid="batch-size-select"
            title="Keys to fetch per SCAN batch"
          >
            {[50, 100, 500, 1000, 5000].map((n) => (
              <option key={n} value={n}>
                {n} / batch
              </option>
            ))}
          </select>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7.5 gap-1.5 px-2.5 text-xs disabled:bg-transparent disabled:text-muted-foreground/50 disabled:opacity-60"
            disabled={!hasMore || scanning || memoryLimitHit}
            onClick={() => void loadMore()}
            data-testid="load-more-keys-btn"
          >
            {scanning ? <Loader2 className="size-3.5 animate-spin" /> : null}
            <span>{memoryLimitHit ? `Ceiling (${formatNumber(memoryCeiling)})` : 'Load More'}</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7.5 gap-1.5 px-2.5 text-xs text-foreground/90 hover:text-foreground"
            disabled={scanning}
            onClick={() => void resetAndScan()}
            data-testid="refresh-keys-btn"
          >
            <RefreshCw className={cn('size-3.5', scanning && 'animate-spin')} />
            <span>Refresh</span>
          </Button>

          <span className="hidden h-4 w-px bg-border sm:inline-block" aria-hidden="true" />

          {/* Group 3: Auto-Refresh Polling */}
          <div className="flex items-center">
            <button
              type="button"
              onClick={() => setAutoRefresh(!autoRefresh)}
              className={cn(
                'inline-flex h-7.5 items-center gap-1.5 rounded-l-md border border-r-0 px-2.5 text-xs font-medium transition-colors cursor-pointer',
                autoRefresh
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'border-border bg-transparent text-muted-foreground hover:bg-accent hover:text-foreground',
              )}
              data-testid="auto-refresh-btn"
            >
              <span
                className={cn(
                  'size-1.5 rounded-full',
                  autoRefresh ? 'bg-emerald-500 animate-pulse' : 'bg-muted-foreground/40',
                )}
              />
              <span>Auto {autoRefresh ? 'On' : 'Off'}</span>
            </button>
            <select
              aria-label="Auto refresh interval"
              value={autoRefreshIntervalSec}
              onChange={(e) => setAutoRefreshIntervalSec(Number(e.target.value))}
              className={cn(
                'h-7.5 rounded-r-md border bg-background/70 px-1.5 font-mono text-xs',
                autoRefresh
                  ? 'border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                  : 'border-border text-muted-foreground hover:text-foreground',
              )}
              data-testid="auto-refresh-interval-select"
            >
              {AUTO_REFRESH_INTERVALS.map((sec) => (
                <option key={sec} value={sec}>
                  {sec}s
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Group 4: Quieter Secondary Tools + Destructive Bulk Delete */}
        <div className="flex flex-wrap items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7.5 gap-1.5 px-2.5 text-xs text-muted-foreground hover:text-foreground"
            onClick={onOpenNamespaces}
            data-testid="open-namespaces-btn"
          >
            <Layers className="size-3.5" />
            <span>Namespaces</span>
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7.5 gap-1.5 px-2.5 text-xs text-muted-foreground hover:text-foreground"
            onClick={onOpenExport}
            data-testid="open-export-btn"
          >
            <Download className="size-3.5" />
            <span>Export</span>
          </Button>

          <span className="mx-0.5 hidden h-4 w-px bg-border sm:inline-block" aria-hidden="true" />

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7.5 gap-1.5 border-red-500/30 bg-red-500/5 px-2.5 text-xs text-red-700 hover:border-red-500/50 hover:bg-red-500/15 hover:text-red-800 dark:text-red-300 dark:hover:text-red-200 disabled:border-border disabled:bg-transparent disabled:text-muted-foreground/50"
            disabled={isReadOnly}
            onClick={onOpenBulkDelete}
            data-testid="open-bulk-delete-btn"
          >
            <Trash2 className="size-3.5" />
            <span>Bulk Delete</span>
          </Button>
        </div>
      </div>

      {/* Conditional inline zero-local-match remote fallback strip */}
      {showRemoteFallback ? (
        <div className="flex items-center justify-between gap-2 border-t border-border/60 bg-sky-500/5 px-4 py-2 text-xs text-muted-foreground">
          <span>
            No local matches for <code className="font-mono text-foreground">{searchQuery}</code>.
          </span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="h-7 gap-1.5 px-2.5 text-xs text-sky-700 dark:text-sky-300"
            onClick={() => void triggerRemoteScan(searchQuery)}
            data-testid="remote-scan-fallback-btn"
          >
            <Globe className="size-3.5" />
            <span>Scan Redis Cluster</span>
          </Button>
        </div>
      ) : null}
    </div>
  );
}

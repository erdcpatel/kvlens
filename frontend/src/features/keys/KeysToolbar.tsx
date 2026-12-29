import {
  Bookmark,
  Download,
  FolderTree,
  Globe,
  Layers,
  Loader2,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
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
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { usePermissions } from '@/hooks/usePermissions';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useUiStore } from '@/stores/ui-store';
import {
  AUTO_REFRESH_INTERVALS,
  MEMORY_CEILING_KEYS,
  type TtlFilter,
  useKeysStore,
} from './keys-store';

const TYPE_PILLS = [
  { id: 'all', label: 'All' },
  { id: 'string', label: 'STR' },
  { id: 'hash', label: 'HASH' },
  { id: 'list', label: 'LIST' },
  { id: 'set', label: 'SET' },
  { id: 'zset', label: 'ZSET' },
  { id: 'stream', label: 'STREAM' },
  { id: 'ReJSON-RL', label: 'JSON' },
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
  const hasMore = useKeysStore((s) => s.hasMore);
  const scanning = useKeysStore((s) => s.scanning);
  const memoryLimitHit = useKeysStore((s) => s.memoryLimitHit);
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

  const showRemoteFallback =
    searchScope === 'local' && searchQuery.trim().length > 0 && visibleCount === 0 && !scanning;

  const activeFilterCount = (typeFilter !== 'all' ? 1 : 0) + (ttlFilter !== 'all' ? 1 : 0);

  return (
    <div className="flex shrink-0 flex-col border-b border-border bg-surface/60">
      {/* Unified 44px Toolbar */}
      <div className="flex h-11 items-center gap-1.5 px-3">
        {/* Search bar (flex-1) */}
        <div className="relative flex min-w-44 flex-1 items-center">
          <Search className="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground" />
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
            className="h-7 pr-24 pl-8 text-xs"
            data-testid="keys-search-input"
          />

          <div className="absolute right-1.5 flex items-center gap-1">
            {searchQuery ? (
              <>
                <Badge
                  variant="outline"
                  className="h-4.5 px-1 font-mono text-[10px] tabular-nums"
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
                  <X className="size-3" />
                </button>
              </>
            ) : null}

            <button
              type="button"
              onClick={() => setSearchScope(searchScope === 'local' ? 'remote' : 'local')}
              className={cn(
                'rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase cursor-pointer',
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

        {/* View Mode Segmented Control */}
        <div className="flex shrink-0 items-center rounded-md border border-border bg-background/60 p-0.5">
          <Button
            type="button"
            variant={viewMode === 'table' ? 'secondary' : 'ghost'}
            size="sm"
            className="h-6 px-2 text-[11px]"
            onClick={() => setViewMode('table')}
            data-testid="view-mode-table"
            title="Table view"
          >
            <Table2 className="size-3" />
            <span className="hidden xl:inline">Table</span>
          </Button>
          <Button
            type="button"
            variant={viewMode === 'tree' ? 'secondary' : 'ghost'}
            size="sm"
            className="h-6 px-2 text-[11px]"
            onClick={() => setViewMode('tree')}
            data-testid="view-mode-tree"
            title="Tree view"
          >
            <FolderTree className="size-3" />
            <span className="hidden xl:inline">Tree</span>
          </Button>
        </div>

        {/* Filters Popover (Type pills + TTL + Saved Views) */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant={activeFilterCount > 0 ? 'secondary' : 'outline'}
              size="sm"
              className="h-7 shrink-0 gap-1.5 px-2 text-xs"
              data-testid="keys-filters-btn"
            >
              <SlidersHorizontal className="size-3" />
              <span>Filters</span>
              {activeFilterCount > 0 ? (
                <Badge
                  variant="default"
                  className="h-4 min-w-4 justify-center px-1 font-mono text-[9px]"
                >
                  {activeFilterCount}
                </Badge>
              ) : null}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-72 p-2">
            <div className="space-y-2.5">
              <div>
                <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-muted-foreground">
                  <span>Redis Type</span>
                  {typeFilter !== 'all' ? (
                    <button
                      type="button"
                      className="text-[10px] text-primary hover:underline cursor-pointer"
                      onClick={() => setTypeFilter('all')}
                    >
                      Reset
                    </button>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-1">
                  {TYPE_PILLS.map((pill) => (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setTypeFilter(pill.id)}
                      className={cn(
                        'rounded px-2 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer',
                        typeFilter === pill.id
                          ? 'bg-primary/20 text-primary'
                          : 'bg-muted/70 text-muted-foreground hover:bg-muted hover:text-foreground',
                      )}
                      data-testid={`type-pill-${pill.id}`}
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="keys-ttl-filter"
                  className="mb-1 block text-[11px] font-medium text-muted-foreground"
                >
                  TTL Expiry
                </label>
                <select
                  id="keys-ttl-filter"
                  aria-label="TTL filter"
                  value={ttlFilter}
                  onChange={(e) => setTtlFilter(e.target.value as TtlFilter)}
                  className="h-7 w-full rounded-md border border-input bg-background px-2 text-xs text-foreground"
                  data-testid="ttl-filter-select"
                >
                  <option value="all">TTL: All keys</option>
                  <option value="expiring">TTL: Expiring only</option>
                  <option value="persistent">TTL: Persistent only</option>
                </select>
              </div>

              <DropdownMenuSeparator />

              <div>
                <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                  <Bookmark className="size-3" />
                  <span>Saved Views ({savedViews.length})</span>
                </div>
                <div className="flex gap-1 pb-1.5">
                  <Input
                    value={newViewLabel}
                    onChange={(e) => setNewViewLabel(e.target.value)}
                    placeholder="Save current filter…"
                    className="h-7 text-xs"
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === 'Enter' && newViewLabel.trim()) {
                        saveCurrentView(newViewLabel);
                        setNewViewLabel('');
                      }
                    }}
                  />
                  <Button
                    type="button"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    onClick={() => {
                      if (newViewLabel.trim()) {
                        saveCurrentView(newViewLabel);
                        setNewViewLabel('');
                      }
                    }}
                  >
                    Save
                  </Button>
                </div>
                {savedViews.length === 0 ? (
                  <p className="py-1 text-center text-[11px] text-muted-foreground">
                    No saved views yet.
                  </p>
                ) : (
                  <div className="max-h-36 space-y-0.5 overflow-y-auto">
                    {savedViews.map((v) => (
                      <div
                        key={v.id}
                        className="flex items-center justify-between gap-2 rounded px-1.5 py-1 text-xs hover:bg-accent"
                      >
                        <button
                          type="button"
                          className="min-w-0 flex-1 truncate text-left cursor-pointer"
                          onClick={() => applySavedView(v)}
                        >
                          {v.label}
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete view ${v.label}`}
                          onClick={() => deleteSavedView(v.id)}
                          className="rounded p-0.5 text-muted-foreground hover:text-destructive cursor-pointer"
                        >
                          <X className="size-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Refresh icon button */}
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          className="size-7 shrink-0"
          disabled={scanning}
          onClick={() => void resetAndScan()}
          title="Refresh keys"
          aria-label="Refresh keys"
          data-testid="refresh-keys-btn"
        >
          <RefreshCw className={cn('size-3.5', scanning && 'animate-spin')} />
        </Button>

        {/* More actions overflow menu */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              className="size-7 shrink-0"
              aria-label="More key actions"
              title="More key actions"
              data-testid="keys-more-menu"
            >
              <MoreHorizontal className="size-3.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>Keyspace Tools</DropdownMenuLabel>
            <DropdownMenuItem onSelect={onOpenNamespaces} data-testid="open-namespaces-btn">
              <Layers className="size-3.5" />
              <span>Namespaces & Hygiene</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onOpenExport} data-testid="open-export-btn">
              <Download className="size-3.5" />
              <span>Export Keys</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => setAutoRefresh(!autoRefresh)}
              data-testid="auto-refresh-btn"
            >
              <RefreshCw className="size-3.5" />
              <span>Auto Refresh ({autoRefreshIntervalSec}s)</span>
              <span
                className={cn(
                  'ml-auto font-mono text-[10px] font-semibold',
                  autoRefresh ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground',
                )}
              >
                {autoRefresh ? 'ON' : 'OFF'}
              </span>
            </DropdownMenuItem>
            <div className="flex items-center justify-between gap-2 px-2 py-1 text-xs">
              <span className="text-muted-foreground">Interval</span>
              <select
                aria-label="Auto refresh interval"
                value={autoRefreshIntervalSec}
                onChange={(e) => setAutoRefreshIntervalSec(Number(e.target.value))}
                className="h-6 rounded border border-input bg-background px-1.5 font-mono text-[11px] text-foreground"
                data-testid="auto-refresh-interval-select"
              >
                {AUTO_REFRESH_INTERVALS.map((sec) => (
                  <option key={sec} value={sec}>
                    {sec}s
                  </option>
                ))}
              </select>
            </div>
            <DropdownMenuItem
              disabled={!hasMore || scanning || memoryLimitHit}
              onSelect={() => void loadMore()}
              data-testid="load-more-keys-btn"
            >
              {scanning ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Globe className="size-3.5" />
              )}
              <span>
                {memoryLimitHit
                  ? `Ceiling (${formatNumber(MEMORY_CEILING_KEYS)})`
                  : 'Load More Keys'}
              </span>
            </DropdownMenuItem>
            <div className="flex items-center justify-between gap-2 px-2 py-1.5 text-xs">
              <span className="text-muted-foreground">SCAN batch</span>
              <select
                aria-label="SCAN batch size"
                value={batchSize}
                onChange={(e) => setBatchSize(Number(e.target.value))}
                className="h-6 rounded border border-input bg-background px-1.5 font-mono text-[11px] text-foreground"
                data-testid="batch-size-select"
              >
                {[50, 100, 500, 1000, 5000].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={isReadOnly}
              onSelect={onOpenBulkDelete}
              className="text-red-700 focus:bg-red-500/10 focus:text-red-800 dark:text-red-300 dark:focus:text-red-200"
              data-testid="open-bulk-delete-btn"
            >
              <Trash2 className="size-3.5" />
              <span>Bulk Delete by Pattern…</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Single primary CTA */}
        <Button
          type="button"
          size="sm"
          className="h-7 shrink-0 px-2.5 text-xs"
          disabled={isReadOnly}
          onClick={() => openKeyCreate()}
          data-testid="new-key-btn"
        >
          <Plus className="size-3.5" />
          <span>New Key</span>
        </Button>
      </div>

      {/* Conditional inline zero-local-match remote fallback strip */}
      {showRemoteFallback ? (
        <div className="flex items-center justify-between gap-2 border-t border-border/60 bg-sky-500/5 px-3 py-1.5 text-[11px] text-muted-foreground">
          <span>
            No local matches for <code className="font-mono text-foreground">{searchQuery}</code>.
          </span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="h-6 px-2 text-[11px] text-sky-700 dark:text-sky-300"
            onClick={() => void triggerRemoteScan(searchQuery)}
            data-testid="remote-scan-fallback-btn"
          >
            <Globe className="size-3" />
            <span>Scan Redis Cluster</span>
          </Button>
        </div>
      ) : null}
    </div>
  );
}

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
import { MEMORY_CEILING_KEYS, type TtlFilter, useKeysStore } from './keys-store';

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
  const keysCount = useKeysStore((s) => s.keys.length);
  const totalEstimate = useKeysStore((s) => s.totalEstimate);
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
  const setAutoRefresh = useKeysStore((s) => s.setAutoRefresh);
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

  return (
    <div className="flex flex-col gap-2 border-b border-border bg-surface/60 px-3 py-2">
      {/* Row 1: Search bar + View Mode + Actions */}
      <div className="flex flex-wrap items-center gap-1.5">
        <div className="relative flex min-w-52 flex-1 items-center">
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
                ? 'Filter keys (glob *, /regex/)...'
                : 'Remote SCAN pattern (Enter)...'
            }
            className="h-8 pr-28 pl-8 text-xs"
            data-testid="keys-search-input"
          />

          <div className="absolute right-1.5 flex items-center gap-1">
            {searchQuery ? (
              <>
                <Badge
                  variant="outline"
                  className="h-5 px-1.5 font-mono text-[10px]"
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
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-sky-500/15 text-sky-300',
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

        {/* View mode toggle */}
        <div className="flex items-center rounded-md border border-border bg-background/60 p-0.5">
          <Button
            type="button"
            variant={viewMode === 'table' ? 'secondary' : 'ghost'}
            size="sm"
            className="h-6 px-2 text-[11px]"
            onClick={() => setViewMode('table')}
            data-testid="view-mode-table"
          >
            <Table2 className="size-3" />
            <span>Table</span>
          </Button>
          <Button
            type="button"
            variant={viewMode === 'tree' ? 'secondary' : 'ghost'}
            size="sm"
            className="h-6 px-2 text-[11px]"
            onClick={() => setViewMode('tree')}
            data-testid="view-mode-tree"
          >
            <FolderTree className="size-3" />
            <span>Tree</span>
          </Button>
        </div>

        {/* Saved Views */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="outline" size="sm" className="h-7 px-2 text-xs">
              <Bookmark className="size-3" />
              <span className="hidden md:inline">Views</span>
              {savedViews.length > 0 ? (
                <Badge variant="outline" className="ml-0.5 h-4 px-1 text-[9px]">
                  {savedViews.length}
                </Badge>
              ) : null}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuLabel>Saved Key Views</DropdownMenuLabel>
            <div className="flex gap-1 px-2 py-1.5">
              <Input
                value={newViewLabel}
                onChange={(e) => setNewViewLabel(e.target.value)}
                placeholder="Save current filter..."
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
                className="h-7 px-2"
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
            <DropdownMenuSeparator />
            {savedViews.length === 0 ? (
              <div className="px-2 py-3 text-center text-[11px] text-muted-foreground">
                No saved views for this connection.
              </div>
            ) : (
              savedViews.map((v) => (
                <DropdownMenuItem
                  key={v.id}
                  className="flex items-center justify-between gap-2"
                  onSelect={() => applySavedView(v)}
                >
                  <span className="truncate">{v.label}</span>
                  <button
                    type="button"
                    aria-label={`Delete view ${v.label}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteSavedView(v.id);
                    }}
                    className="rounded p-0.5 text-muted-foreground hover:text-destructive cursor-pointer"
                  >
                    <X className="size-3" />
                  </button>
                </DropdownMenuItem>
              ))
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Actions */}
        <Button
          type="button"
          variant={autoRefresh ? 'secondary' : 'outline'}
          size="sm"
          className="h-7 px-2 text-xs"
          onClick={() => setAutoRefresh(!autoRefresh)}
          data-testid="auto-refresh-btn"
        >
          Auto {autoRefresh ? 'On' : 'Off'}
        </Button>

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 px-2 text-xs"
          disabled={scanning}
          onClick={() => void resetAndScan()}
          data-testid="refresh-keys-btn"
        >
          <RefreshCw className={cn('size-3', scanning && 'animate-spin')} />
          <span>Refresh</span>
        </Button>

        <select
          aria-label="SCAN batch size"
          value={batchSize}
          onChange={(e) => setBatchSize(Number(e.target.value))}
          className="h-7 rounded-md border border-input bg-background px-1.5 text-xs text-foreground"
          data-testid="batch-size-select"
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
          className="h-7 px-2 text-xs"
          disabled={!hasMore || scanning || memoryLimitHit}
          onClick={() => void loadMore()}
          data-testid="load-more-keys-btn"
        >
          {scanning ? <Loader2 className="size-3 animate-spin" /> : null}
          <span>
            {memoryLimitHit ? `Memory Ceiling (${formatNumber(MEMORY_CEILING_KEYS)})` : 'Load More'}
          </span>
        </Button>

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 px-2 text-xs"
          onClick={onOpenNamespaces}
          data-testid="open-namespaces-btn"
        >
          <Layers className="size-3" />
          <span className="hidden lg:inline">Namespaces</span>
        </Button>

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 px-2 text-xs"
          onClick={onOpenExport}
          data-testid="open-export-btn"
        >
          <Download className="size-3" />
          <span className="hidden lg:inline">Export</span>
        </Button>
      </div>

      {/* Row 2: Type filter pills + TTL filter + compact telemetry + Bulk Delete + New Key */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          {TYPE_PILLS.map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setTypeFilter(pill.id)}
              className={cn(
                'rounded px-2 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer',
                typeFilter === pill.id
                  ? 'bg-primary/20 text-primary'
                  : 'bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
              data-testid={`type-pill-${pill.id}`}
            >
              {pill.label}
            </button>
          ))}

          <select
            aria-label="TTL filter"
            value={ttlFilter}
            onChange={(e) => setTtlFilter(e.target.value as TtlFilter)}
            className="ml-1 h-6 rounded border border-input bg-background px-1.5 text-[11px] text-foreground"
            data-testid="ttl-filter-select"
          >
            <option value="all">TTL: All</option>
            <option value="expiring">TTL: Expiring</option>
            <option value="persistent">TTL: Persistent</option>
          </select>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
          {showRemoteFallback ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-6 px-2 text-[11px] text-sky-300"
              onClick={() => void triggerRemoteScan(searchQuery)}
              data-testid="remote-scan-fallback-btn"
            >
              <Globe className="size-3" />
              <span>Scan Redis Cluster for "{searchQuery}"</span>
            </Button>
          ) : null}
          <span className="font-mono" data-testid="keys-loaded-telemetry">
            Loaded {formatNumber(keysCount)}
            {totalEstimate !== null ? ` / ${formatNumber(totalEstimate)}` : ''} keys
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-6 px-2 text-[11px] text-red-700 hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-800 dark:text-red-300 dark:hover:text-red-200"
            disabled={isReadOnly}
            onClick={onOpenBulkDelete}
            data-testid="open-bulk-delete-btn"
          >
            <Trash2 className="size-3" />
            <span>Bulk Delete</span>
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-6 px-2 text-[11px]"
            disabled={isReadOnly}
            onClick={() => openKeyCreate()}
            data-testid="new-key-btn"
          >
            <Plus className="size-3" />
            <span>New Key</span>
          </Button>
        </div>
      </div>
    </div>
  );
}

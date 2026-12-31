import { Plus, RefreshCw, Search, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { EnvBadge } from '@/components/shared/EnvBadge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { ConnectionList } from '@/features/connections/ConnectionList';
import { cn } from '@/lib/utils';
import { type EnvFilter, useConnectionStore } from '@/stores/connection-store';
import { useUiStore } from '@/stores/ui-store';

const ENV_FILTERS: EnvFilter[] = ['ALL', 'LOCAL', 'DEV', 'UAT', 'PROD'];
const SIDEBAR_WIDTH_KEY = 'kvlens_sidebar_width';
const MIN_SIDEBAR_WIDTH = 240;
const MAX_SIDEBAR_WIDTH = 480;
const DEFAULT_SIDEBAR_WIDTH = 288;

function loadSidebarWidth(): number {
  try {
    const raw = localStorage.getItem(SIDEBAR_WIDTH_KEY);
    if (raw) {
      const n = Number(raw);
      if (Number.isFinite(n) && n >= MIN_SIDEBAR_WIDTH && n <= MAX_SIDEBAR_WIDTH) {
        return n;
      }
    }
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_SIDEBAR_WIDTH;
}

export function Sidebar() {
  const sidebarCollapsed = useUiStore((s) => s.sidebarCollapsed);
  const openCreateConnection = useUiStore((s) => s.openCreateConnection);

  const connections = useConnectionStore((s) => s.connections);
  const activeConnectionId = useConnectionStore((s) => s.activeConnectionId);
  const searchQuery = useConnectionStore((s) => s.searchQuery);
  const setSearchQuery = useConnectionStore((s) => s.setSearchQuery);
  const envFilter = useConnectionStore((s) => s.envFilter);
  const setEnvFilter = useConnectionStore((s) => s.setEnvFilter);
  const limit = useConnectionStore((s) => s.limit);
  const connectedCount = useConnectionStore((s) => s.connectedCount);
  const updateLimit = useConnectionStore((s) => s.updateLimit);
  const reloadConfig = useConnectionStore((s) => s.reloadConfig);

  const activeConnection = connections.find((c) => c.id === activeConnectionId) ?? null;

  const [width, setWidth] = useState<number>(loadSidebarWidth);
  const [resizing, setResizing] = useState(false);
  const dragStartRef = useRef<{ x: number; w: number } | null>(null);

  const startResize = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      e.preventDefault();
      dragStartRef.current = { x: e.clientX, w: width };
      setResizing(true);
    },
    [width],
  );

  useEffect(() => {
    if (!resizing) return;
    const onMove = (e: MouseEvent) => {
      const start = dragStartRef.current;
      if (!start) return;
      const next = Math.min(
        MAX_SIDEBAR_WIDTH,
        Math.max(MIN_SIDEBAR_WIDTH, start.w + (e.clientX - start.x)),
      );
      setWidth(next);
    };
    const onUp = () => {
      setResizing(false);
      dragStartRef.current = null;
      try {
        localStorage.setItem(SIDEBAR_WIDTH_KEY, String(width));
      } catch {
        // Ignore storage errors
      }
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [resizing, width]);

  if (sidebarCollapsed) {
    return null;
  }

  const slotPct = Math.min(100, Math.round((connectedCount / Math.max(1, limit)) * 100));

  const envCounts: Record<EnvFilter, number> = {
    ALL: connections.length,
    LOCAL: connections.filter((c) => (c.env || 'LOCAL').toUpperCase() === 'LOCAL').length,
    DEV: connections.filter((c) => (c.env || 'LOCAL').toUpperCase() === 'DEV').length,
    UAT: connections.filter((c) => (c.env || 'LOCAL').toUpperCase() === 'UAT').length,
    PROD: connections.filter((c) => (c.env || 'LOCAL').toUpperCase() === 'PROD').length,
  };

  return (
    <aside
      style={{ width: `${width}px` }}
      className="relative flex h-full shrink-0 flex-col border-r border-border bg-surface select-none"
      data-testid="sidebar"
    >
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-3.5">
        <div className="flex items-center gap-2.5">
          <img src="/kvlens-icon.svg" alt="KVLens" className="size-6" />
          <span className="text-base font-bold tracking-tight text-foreground">KVLens</span>
        </div>
        <div className="flex items-center gap-1">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="size-8"
                aria-label="Reload YAML config"
                onClick={() => void reloadConfig()}
                data-testid="reload-yaml-btn"
              >
                <RefreshCw className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Reload connections.yaml</TooltipContent>
          </Tooltip>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 gap-1 px-2.5 text-xs font-medium"
            onClick={openCreateConnection}
            data-testid="add-connection-btn"
          >
            <Plus className="size-3.5" />
            <span>Add</span>
          </Button>
        </div>
      </div>

      {/* Capacity Meter & Limit */}
      <div className="border-b border-border px-3.5 py-2.5">
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="text-muted-foreground">
            Active Slots:{' '}
            <strong className="text-foreground" data-testid="active-slots-count">
              {connectedCount} / {limit}
            </strong>
          </span>
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span>Max</span>
            <select
              aria-label="Max simultaneous connections"
              className="rounded border border-input bg-background px-1.5 py-0.5 text-xs text-foreground"
              value={limit}
              onChange={(e) => void updateLimit(Number(e.target.value))}
              data-testid="max-limit-select"
            >
              {[1, 2, 3, 5, 10, 20].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div
            className={cn(
              'h-full rounded-full transition-all',
              slotPct >= 100 ? 'bg-amber-400' : 'bg-primary',
            )}
            style={{ width: `${slotPct}%` }}
          />
        </div>
      </div>

      {/* Search & Env Filter with Counts */}
      <div className="space-y-2.5 p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter connections..."
            className="h-9 pr-7 pl-8 text-sm"
            data-testid="sidebar-search-input"
          />
          {searchQuery ? (
            <button
              type="button"
              aria-label="Clear connection filter"
              onClick={() => setSearchQuery('')}
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
            >
              <X className="size-3.5" />
            </button>
          ) : null}
        </div>

        <fieldset className="flex flex-wrap gap-1 border-0 p-0" aria-label="Environment filter">
          {ENV_FILTERS.map((env) => (
            <button
              key={env}
              type="button"
              onClick={() => setEnvFilter(env)}
              className={cn(
                'rounded px-1.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer',
                envFilter === env
                  ? 'bg-primary/20 text-primary'
                  : 'bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
              data-testid={`env-filter-${env}`}
            >
              {env} ({envCounts[env]})
            </button>
          ))}
        </fieldset>
      </div>

      <Separator />

      {/* Pinned Active Cluster Banner — stays visible even when searching/filtering */}
      {activeConnection ? (
        <div
          className="flex shrink-0 items-center justify-between gap-2 border-b border-primary/25 bg-primary/10 px-3 py-1.5 text-xs"
          data-testid="sidebar-active-banner"
        >
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="size-2 shrink-0 rounded-full bg-emerald-500 animate-pulse" />
            <span className="shrink-0 font-mono text-[9px] font-bold uppercase tracking-wider text-primary">
              Active
            </span>
            <span
              className="truncate font-semibold text-foreground"
              title={`${activeConnection.name} (${activeConnection.host}:${activeConnection.port})`}
            >
              {activeConnection.name}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <EnvBadge env={activeConnection.env} />
            {searchQuery || envFilter !== 'ALL' ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setEnvFilter('ALL');
                }}
                className="rounded px-1 py-0.5 text-[10px] font-medium text-primary hover:bg-primary/15 cursor-pointer"
                title="Clear search & filter to reveal active connection"
              >
                Show
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Connection List */}
      <div className="flex-1 overflow-y-auto pt-2">
        <ConnectionList />
      </div>

      {/* Drag-to-resize right edge handle */}
      <hr
        aria-orientation="vertical"
        aria-label="Resize sidebar"
        onMouseDown={startResize}
        title="Drag to resize sidebar (240px–480px)"
        className={cn(
          'absolute top-0 right-0 z-30 h-full w-1.5 translate-x-1/2 cursor-col-resize border-0 bg-transparent transition-colors',
          resizing ? 'bg-primary/60' : 'hover:bg-primary/40',
        )}
        data-testid="sidebar-resize-handle"
      />
    </aside>
  );
}

import { Plus, RefreshCw, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { ConnectionList } from '@/features/connections/ConnectionList';
import { cn } from '@/lib/utils';
import { type EnvFilter, useConnectionStore } from '@/stores/connection-store';
import { useUiStore } from '@/stores/ui-store';

const ENV_FILTERS: EnvFilter[] = ['ALL', 'LOCAL', 'DEV', 'UAT', 'PROD'];

export function Sidebar() {
  const sidebarCollapsed = useUiStore((s) => s.sidebarCollapsed);
  const openCreateConnection = useUiStore((s) => s.openCreateConnection);

  const searchQuery = useConnectionStore((s) => s.searchQuery);
  const setSearchQuery = useConnectionStore((s) => s.setSearchQuery);
  const envFilter = useConnectionStore((s) => s.envFilter);
  const setEnvFilter = useConnectionStore((s) => s.setEnvFilter);
  const limit = useConnectionStore((s) => s.limit);
  const connectedCount = useConnectionStore((s) => s.connectedCount);
  const updateLimit = useConnectionStore((s) => s.updateLimit);
  const reloadConfig = useConnectionStore((s) => s.reloadConfig);

  if (sidebarCollapsed) {
    return null;
  }

  const slotPct = Math.min(100, Math.round((connectedCount / Math.max(1, limit)) * 100));

  return (
    <aside
      className="flex h-full w-56 shrink-0 flex-col border-r border-border bg-surface"
      data-testid="sidebar"
    >
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-border px-2.5">
        <div className="flex items-center gap-1.5">
          <img src="/kvlens-icon.svg" alt="KVLens" className="size-4.5" />
          <span className="text-[13px] font-semibold tracking-tight text-foreground">KVLens</span>
        </div>
        <div className="flex items-center gap-0.5">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="size-6"
                aria-label="Reload YAML config"
                onClick={() => void reloadConfig()}
                data-testid="reload-yaml-btn"
              >
                <RefreshCw className="size-3" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Reload connections.yaml</TooltipContent>
          </Tooltip>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 px-1.5 text-[11px] font-medium"
            onClick={openCreateConnection}
            data-testid="add-connection-btn"
          >
            <Plus className="size-3" />
            <span>Add</span>
          </Button>
        </div>
      </div>

      {/* Capacity Meter & Limit */}
      <div className="border-b border-border px-3 py-2">
        <div className="mb-1 flex items-center justify-between text-[11px]">
          <span className="text-muted-foreground">
            Active Slots:{' '}
            <strong className="text-foreground" data-testid="active-slots-count">
              {connectedCount} / {limit}
            </strong>
          </span>
          <label className="flex items-center gap-1 text-[11px] text-muted-foreground">
            <span>Max</span>
            <select
              aria-label="Max simultaneous connections"
              className="rounded border border-input bg-background px-1 py-0.5 text-[11px] text-foreground"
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
        <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
          <div
            className={cn(
              'h-full rounded-full transition-all',
              slotPct >= 100 ? 'bg-amber-400' : 'bg-primary',
            )}
            style={{ width: `${slotPct}%` }}
          />
        </div>
      </div>

      {/* Search & Env Filter */}
      <div className="space-y-2 p-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter connections..."
            className="h-7 pl-7 text-xs"
            data-testid="sidebar-search-input"
          />
        </div>

        <fieldset className="flex flex-wrap gap-1 border-0 p-0" aria-label="Environment filter">
          {ENV_FILTERS.map((env) => (
            <button
              key={env}
              type="button"
              onClick={() => setEnvFilter(env)}
              className={cn(
                'rounded px-1.5 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer',
                envFilter === env
                  ? 'bg-primary/20 text-primary'
                  : 'bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
              data-testid={`env-filter-${env}`}
            >
              {env}
            </button>
          ))}
        </fieldset>
      </div>

      <Separator />

      {/* Connection List */}
      <div className="flex-1 overflow-y-auto pt-2">
        <ConnectionList />
      </div>
    </aside>
  );
}

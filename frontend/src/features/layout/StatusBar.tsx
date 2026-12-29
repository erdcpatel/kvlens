import { EnvBadge } from '@/components/shared/EnvBadge';
import { ReadOnlyLock } from '@/components/shared/ReadOnlyLock';
import { useKeysStore } from '@/features/keys/keys-store';
import { usePermissions } from '@/hooks/usePermissions';
import { formatDurationMs, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useConnectionStore } from '@/stores/connection-store';
import { useUiStore } from '@/stores/ui-store';

export function StatusBar() {
  const activeTab = useUiStore((s) => s.activeTab);
  const setActiveTab = useUiStore((s) => s.setActiveTab);

  const status = useConnectionStore((s) => s.status);
  const activeConnectionId = useConnectionStore((s) => s.activeConnectionId);
  const connections = useConnectionStore((s) => s.connections);

  const keysCount = useKeysStore((s) => s.keys.length);
  const totalEstimate = useKeysStore((s) => s.totalEstimate);

  const { isReadOnly, env } = usePermissions();

  const activeConn = connections.find((c) => c.id === activeConnectionId);
  const isConnected = Boolean(activeConn || status?.connected);
  const nodeCount = status?.is_cluster ? (status.cluster_nodes_count ?? 1) : 1;

  return (
    <footer
      className="flex h-7 shrink-0 items-center justify-between gap-3 border-t border-border bg-surface px-3 text-[11px] text-muted-foreground select-none"
      data-testid="status-bar"
    >
      {/* Left: Single Source of Truth Active Connection Telemetry */}
      <div className="flex min-w-0 items-center gap-2 overflow-hidden whitespace-nowrap">
        {isConnected ? (
          <div
            className="flex min-w-0 items-center gap-2 overflow-hidden whitespace-nowrap"
            data-testid="vitals-capsule"
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <span
                className={cn(
                  'size-1.5 shrink-0 rounded-full',
                  status?.connected ? 'bg-emerald-500' : 'bg-amber-500',
                )}
                aria-hidden="true"
              />
              <span className="max-w-44 truncate font-medium text-foreground">
                {status?.connection_name ?? activeConn?.name}
              </span>
            </span>

            <EnvBadge env={env} />
            {isReadOnly ? <ReadOnlyLock /> : null}

            <span className="text-border" aria-hidden="true">
              |
            </span>

            <button
              type="button"
              onClick={() => setActiveTab('topology')}
              className={cn(
                'shrink-0 whitespace-nowrap rounded px-1.5 py-0 font-mono text-[10px] font-medium transition-colors cursor-pointer',
                status?.is_cluster
                  ? 'text-purple-700 hover:bg-purple-500/15 dark:text-purple-300'
                  : 'text-sky-700 hover:bg-sky-500/15 dark:text-sky-300',
              )}
              data-testid="vitals-nodes-btn"
              title="Open Cluster Topology"
            >
              {nodeCount} {nodeCount === 1 ? 'Node' : 'Nodes'}
            </button>

            {status?.dbsize !== null && status?.dbsize !== undefined ? (
              <>
                <span className="text-border" aria-hidden="true">
                  ·
                </span>
                <span
                  className="shrink-0 whitespace-nowrap font-mono tabular-nums"
                  data-testid="vitals-dbsize"
                >
                  {formatNumber(status.dbsize)} keys
                </span>
              </>
            ) : null}

            {status?.used_memory_human ? (
              <>
                <span className="text-border" aria-hidden="true">
                  ·
                </span>
                <span
                  className="shrink-0 whitespace-nowrap font-mono tabular-nums"
                  data-testid="vitals-memory"
                >
                  {status.used_memory_human}
                </span>
              </>
            ) : null}

            {status?.latency_ms !== null && status?.latency_ms !== undefined ? (
              <>
                <span className="text-border" aria-hidden="true">
                  ·
                </span>
                <span
                  className="shrink-0 whitespace-nowrap font-mono font-medium tabular-nums text-emerald-700 dark:text-emerald-400"
                  data-testid="vitals-latency"
                >
                  {formatDurationMs(status.latency_ms)}
                </span>
              </>
            ) : null}
          </div>
        ) : (
          <span
            className="flex items-center gap-1.5 whitespace-nowrap text-muted-foreground"
            data-testid="vitals-disconnected"
          >
            <span className="size-1.5 rounded-full bg-muted-foreground/50" aria-hidden="true" />
            <span>No active connection</span>
          </span>
        )}
      </div>

      {/* Right: Loaded Keys Telemetry & Keyboard Hints */}
      <div className="flex shrink-0 items-center gap-3 whitespace-nowrap text-[10px] text-muted-foreground">
        {isConnected && activeTab === 'keys' ? (
          <span className="font-mono tabular-nums" data-testid="keys-loaded-telemetry">
            Loaded {formatNumber(keysCount)}
            {totalEstimate !== null ? ` / ${formatNumber(totalEstimate)}` : ''}
          </span>
        ) : null}
        <span className="hidden items-center gap-1 lg:inline-flex">
          <kbd className="rounded border border-border bg-background/60 px-1 py-0 font-mono text-[9px]">
            ↑↓
          </kbd>
          <span>Navigate</span>
          <span className="mx-1 text-border">·</span>
          <kbd className="rounded border border-border bg-background/60 px-1 py-0 font-mono text-[9px]">
            ⌘K
          </kbd>
          <span>Palette</span>
          <span className="mx-1 text-border">·</span>
          <kbd className="rounded border border-border bg-background/60 px-1 py-0 font-mono text-[9px]">
            ⌥B
          </kbd>
          <span>Sidebar</span>
        </span>
      </div>
    </footer>
  );
}

import { Edit2, Loader2, Network, Plug, Power, Server, Trash2 } from 'lucide-react';
import { EnvBadge } from '@/components/shared/EnvBadge';
import { ReadOnlyLock } from '@/components/shared/ReadOnlyLock';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { ConnectionOut } from '@/stores/connection-store';

export interface ConnectionCardProps {
  connection: ConnectionOut;
  isSelected: boolean;
  isConnecting: boolean;
  onSelect: () => void;
  onConnect: () => void;
  onDisconnect: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

export function ConnectionCard({
  connection,
  isSelected,
  isConnecting,
  onSelect,
  onConnect,
  onDisconnect,
  onEdit,
  onDelete,
}: ConnectionCardProps) {
  const isCluster = connection.conn_type === 'cluster';
  const isConnected = Boolean(connection.is_connected);

  return (
    <div
      data-testid={`connection-card-${connection.id}`}
      data-selected={isSelected ? 'true' : 'false'}
      data-connected={isConnected ? 'true' : 'false'}
      className={cn(
        'group relative flex flex-col gap-1 rounded-md border p-2 text-left transition-colors',
        isSelected
          ? 'border-primary/60 border-l-[3px] border-l-primary bg-primary/15 ring-1 ring-primary/25 shadow-xs'
          : isConnected
            ? 'border-emerald-500/25 border-l-2 border-l-emerald-500/70 bg-card/80 hover:border-primary/40 hover:bg-accent/50'
            : 'border-border/70 bg-card/50 hover:border-border hover:bg-accent/40',
      )}
    >
      <button
        type="button"
        onClick={() => (isConnected ? onSelect() : onConnect())}
        className="flex w-full flex-col gap-1 text-left cursor-pointer"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            {isCluster ? (
              <Network className="size-3.5 shrink-0 text-purple-600 dark:text-purple-400" />
            ) : (
              <Server className="size-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
            )}
            <span className="truncate text-[13px] font-semibold text-foreground">
              {connection.name}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {isSelected ? (
              <span
                className="inline-flex items-center gap-1 rounded bg-primary/20 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-primary"
                data-testid="connection-active-badge"
              >
                <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Active
              </span>
            ) : isConnected ? (
              <span
                className="inline-flex items-center gap-1 rounded bg-emerald-500/12 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400"
                title="Connected in background — click to switch"
              >
                <span className="size-1.5 rounded-full bg-emerald-500" />
                Live
              </span>
            ) : null}
            <EnvBadge env={connection.env} />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pl-5">
          <span className="truncate font-mono text-xs text-muted-foreground">
            {connection.host}:{connection.port}
            {!isCluster && connection.db ? ` / DB${connection.db}` : ''}
          </span>
          <div className="flex shrink-0 items-center gap-1">
            {connection.read_only ? <ReadOnlyLock label="RO" className="px-1 text-[9px]" /> : null}
            {connection.source === 'config' ? (
              <span
                className="rounded border border-border bg-muted/60 px-1 py-0 font-mono text-[9px] font-semibold uppercase text-muted-foreground"
                title="Loaded from YAML/JSON config file"
              >
                CFG
              </span>
            ) : null}
          </div>
        </div>
      </button>

      <div className="flex items-center justify-between gap-1 pl-5">
        <div className="flex items-center gap-1">
          {isConnecting ? (
            <span className="inline-flex items-center gap-1 text-[10px] text-primary">
              <Loader2 className="size-3 animate-spin" />
              Connecting...
            </span>
          ) : isConnected ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-5 px-1.5 text-[10px] text-muted-foreground hover:bg-red-500/12 hover:text-destructive"
              onClick={(e) => {
                e.stopPropagation();
                onDisconnect();
              }}
              data-testid={`disconnect-btn-${connection.id}`}
            >
              <Power className="size-3" />
              Disconnect
            </Button>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-5 px-1.5 text-[10px] text-emerald-700 hover:bg-emerald-500/15 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300"
              onClick={(e) => {
                e.stopPropagation();
                onConnect();
              }}
              data-testid={`connect-btn-${connection.id}`}
            >
              <Plug className="size-3" />
              Connect
            </Button>
          )}
        </div>

        <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="size-6 text-muted-foreground hover:text-foreground"
            aria-label={`Edit ${connection.name}`}
            onClick={(e) => {
              e.stopPropagation();
              onEdit();
            }}
          >
            <Edit2 className="size-3" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="size-6 text-muted-foreground hover:text-destructive"
            aria-label={`Delete ${connection.name}`}
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
          >
            <Trash2 className="size-3" />
          </Button>
        </div>
      </div>
    </div>
  );
}

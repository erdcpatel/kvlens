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
        'group relative flex flex-col gap-1.5 rounded-lg border p-2.5 text-left transition-colors',
        isSelected
          ? 'border-primary/60 bg-primary/10 shadow-xs'
          : isConnected
            ? 'border-emerald-500/30 bg-card/90 hover:border-primary/40 hover:bg-accent/50'
            : 'border-border/70 bg-card/50 hover:border-border hover:bg-accent/40',
      )}
    >
      <button
        type="button"
        onClick={() => (isConnected ? onSelect() : onConnect())}
        className="flex w-full flex-col gap-1.5 text-left cursor-pointer"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <span
              className={cn(
                'size-2 shrink-0 rounded-full',
                isConnected
                  ? isSelected
                    ? 'bg-primary shadow-[0_0_8px_rgba(56,189,248,0.8)]'
                    : 'bg-emerald-400'
                  : 'bg-muted-foreground/40',
              )}
            />
            {isCluster ? (
              <Network className="size-3.5 shrink-0 text-purple-400" />
            ) : (
              <Server className="size-3.5 shrink-0 text-sky-400" />
            )}
            <span className="truncate text-xs font-medium text-foreground">{connection.name}</span>
          </div>
          <EnvBadge env={connection.env} />
        </div>

        <div className="flex items-center justify-between gap-2 pl-3.5">
          <span className="truncate font-mono text-[11px] text-muted-foreground">
            {connection.host}:{connection.port}
            {!isCluster && connection.db ? ` / DB${connection.db}` : ''}
          </span>
          {connection.read_only ? <ReadOnlyLock label="RO" className="px-1 text-[9px]" /> : null}
        </div>
      </button>

      <div className="mt-0.5 flex items-center justify-between gap-1 pl-3.5">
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
              className="h-6 px-1.5 text-[10px] text-amber-300 hover:bg-amber-500/15 hover:text-amber-200"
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
              className="h-6 px-1.5 text-[10px] text-emerald-300 hover:bg-emerald-500/15 hover:text-emerald-200"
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

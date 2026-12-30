import { cn } from '@/lib/utils';
import { useConnectionStore } from '@/stores/connection-store';

export function Footer() {
  const status = useConnectionStore((s) => s.status);
  const activeConnectionId = useConnectionStore((s) => s.activeConnectionId);
  const connections = useConnectionStore((s) => s.connections);

  const activeConn = connections.find((c) => c.id === activeConnectionId);
  const endpoint = activeConn
    ? `${activeConn.host}:${activeConn.port}${activeConn.db ? ` / DB${activeConn.db}` : ''}`
    : null;

  return (
    <footer
      className="flex h-7 shrink-0 items-center justify-between gap-3 border-t border-border bg-surface px-4 text-[11px] text-muted-foreground select-none"
      data-testid="app-footer"
    >
      <div className="flex min-w-0 items-center gap-2 overflow-hidden whitespace-nowrap">
        <span
          className={cn(
            'size-1.5 shrink-0 rounded-full',
            status?.connected ? 'bg-emerald-500' : 'bg-muted-foreground/50',
          )}
          aria-hidden="true"
        />
        <span className="font-medium text-foreground/80">KVLens</span>
        {endpoint ? (
          <>
            <span className="text-border">·</span>
            <span className="truncate font-mono text-muted-foreground">{endpoint}</span>
          </>
        ) : (
          <>
            <span className="text-border">·</span>
            <span>Ready</span>
          </>
        )}
      </div>

      <div className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap text-[11px] sm:flex">
        <kbd className="rounded border border-border bg-background/70 px-1.5 py-0 font-mono text-[10px]">
          ↑↓
        </kbd>
        <span>Navigate</span>
        <span className="mx-1 text-border">·</span>
        <kbd className="rounded border border-border bg-background/70 px-1.5 py-0 font-mono text-[10px]">
          ⌘K
        </kbd>
        <span>Palette</span>
        <span className="mx-1 text-border">·</span>
        <kbd className="rounded border border-border bg-background/70 px-1.5 py-0 font-mono text-[10px]">
          ⌥B
        </kbd>
        <span>Sidebar</span>
      </div>
    </footer>
  );
}

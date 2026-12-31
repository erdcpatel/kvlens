import {
  Activity,
  ChevronDown,
  Clock,
  Cpu,
  Gauge,
  KeyRound,
  Moon,
  Network,
  PanelLeft,
  Radio,
  Search,
  Sun,
  Users,
} from 'lucide-react';
import { EnvBadge } from '@/components/shared/EnvBadge';
import { ReadOnlyLock } from '@/components/shared/ReadOnlyLock';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { usePermissions } from '@/hooks/usePermissions';
import { formatDurationMs, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useConnectionStore } from '@/stores/connection-store';
import { useUiStore, type WorkspaceTab } from '@/stores/ui-store';

const PRIMARY_TABS: Array<{
  id: WorkspaceTab;
  label: string;
  icon: typeof KeyRound;
  shortcut: string;
}> = [
  { id: 'keys', label: 'Keys', icon: KeyRound, shortcut: 'Alt+1' },
  { id: 'pubsub', label: 'Pub/Sub', icon: Radio, shortcut: 'Alt+2' },
  { id: 'slowlog', label: 'Slowlog', icon: Clock, shortcut: 'Alt+3' },
  { id: 'memory', label: 'Memory', icon: Cpu, shortcut: 'Alt+4' },
];

const DIAGNOSTIC_TABS: Array<{
  id: WorkspaceTab;
  label: string;
  icon: typeof Gauge;
  shortcut: string;
}> = [
  { id: 'benchmark', label: 'Benchmark Studio', icon: Gauge, shortcut: 'Alt+5' },
  { id: 'clients', label: 'Connected Clients', icon: Users, shortcut: 'Alt+6' },
  { id: 'topology', label: 'Cluster Topology', icon: Network, shortcut: 'Alt+7' },
];

export function TopNavbar() {
  const activeTab = useUiStore((s) => s.activeTab);
  const setActiveTab = useUiStore((s) => s.setActiveTab);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const setCommandPaletteOpen = useUiStore((s) => s.setCommandPaletteOpen);
  const theme = useUiStore((s) => s.theme);
  const toggleTheme = useUiStore((s) => s.toggleTheme);

  const status = useConnectionStore((s) => s.status);
  const activeConnectionId = useConnectionStore((s) => s.activeConnectionId);
  const connections = useConnectionStore((s) => s.connections);
  const { isReadOnly, env } = usePermissions();

  const activeConn = connections.find((c) => c.id === activeConnectionId);
  const isConnected = Boolean(activeConn || status?.connected);
  const isDiagActive = DIAGNOSTIC_TABS.some((t) => t.id === activeTab);
  const activeDiagLabel = DIAGNOSTIC_TABS.find((t) => t.id === activeTab)?.label ?? 'Diagnostics';
  const nodeCount = status?.is_cluster ? (status.cluster_nodes_count ?? 1) : 1;

  return (
    <header
      className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border bg-surface px-3 2xl:px-4"
      data-testid="top-navbar"
    >
      {/* Left: Sidebar toggle + Primary Tabs + Diagnostics Menu */}
      <div className="flex shrink-0 items-center gap-1.5">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="size-8"
              aria-label="Toggle sidebar"
              onClick={toggleSidebar}
              data-testid="toggle-sidebar-btn"
            >
              <PanelLeft className="size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Toggle Sidebar (Alt+B)</TooltipContent>
        </Tooltip>

        <nav className="flex items-center gap-1 pl-1" aria-label="Primary workspace tabs">
          {PRIMARY_TABS.map(({ id, label, icon: Icon, shortcut }) => (
            <Button
              key={id}
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setActiveTab(id)}
              className={cn(
                'h-9 gap-1.5 px-2 text-[13px] font-medium 2xl:px-3',
                activeTab === id
                  ? 'bg-accent text-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
              title={`${label} (${shortcut})`}
              data-testid={`nav-tab-${id}`}
            >
              <Icon className={cn('size-4', activeTab === id ? 'text-primary' : 'opacity-80')} />
              <span>{label}</span>
            </Button>
          ))}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className={cn(
                  'h-9 gap-1.5 px-2 text-[13px] font-medium 2xl:px-3',
                  isDiagActive
                    ? 'bg-accent text-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
                data-testid="nav-diagnostics-menu"
              >
                <Activity className={cn('size-4', isDiagActive ? 'text-primary' : 'opacity-80')} />
                <span>{isDiagActive ? activeDiagLabel : 'Diagnostics'}</span>
                <ChevronDown className="size-3.5 opacity-70" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuLabel>Diagnostics & Observability</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {DIAGNOSTIC_TABS.map(({ id, label, icon: Icon, shortcut }) => (
                <DropdownMenuItem
                  key={id}
                  className="text-sm"
                  onSelect={() => setActiveTab(id)}
                  data-testid={`nav-tab-${id}`}
                >
                  <Icon className="size-4" />
                  <span>{label}</span>
                  <span className="ml-auto font-mono text-xs text-muted-foreground">
                    {shortcut}
                  </span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </nav>
      </div>

      {/* Right: Top-level Active Cluster Stats + Command Palette + Theme Toggle */}
      <div className="flex min-w-0 shrink items-center gap-2.5">
        {isConnected ? (
          <div
            className="hidden min-w-0 items-center gap-1.5 overflow-hidden whitespace-nowrap rounded-md border border-border bg-card/80 px-2 py-1.5 text-xs xl:flex 2xl:gap-2 2xl:px-2.5"
            data-testid="vitals-capsule"
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <span
                className={cn(
                  'size-2 shrink-0 rounded-full',
                  status?.connected ? 'bg-emerald-500' : 'bg-amber-500',
                )}
                aria-hidden="true"
              />
              <span
                className="max-w-36 truncate font-semibold text-foreground 2xl:max-w-44"
                title={status?.connection_name ?? activeConn?.name ?? ''}
              >
                {status?.connection_name ?? activeConn?.name}
              </span>
            </span>
            <EnvBadge env={env} />
            {isReadOnly ? (
              <span className="hidden shrink-0 2xl:inline-flex">
                <ReadOnlyLock />
              </span>
            ) : null}
            <span className="text-border" aria-hidden="true">
              |
            </span>
            <button
              type="button"
              onClick={() => setActiveTab('topology')}
              className={cn(
                'shrink-0 whitespace-nowrap rounded px-1.5 py-0.5 font-mono text-xs font-medium transition-colors cursor-pointer',
                status?.is_cluster
                  ? 'bg-purple-500/15 text-purple-700 hover:bg-purple-500/25 dark:text-purple-300'
                  : 'bg-sky-500/15 text-sky-700 hover:bg-sky-500/25 dark:text-sky-300',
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
                  className="shrink-0 whitespace-nowrap font-mono tabular-nums text-muted-foreground"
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
                  className="shrink-0 whitespace-nowrap font-mono tabular-nums text-muted-foreground"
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
            {status?.connected_clients !== null && status?.connected_clients !== undefined ? (
              <>
                <span className="hidden text-border 2xl:inline" aria-hidden="true">
                  ·
                </span>
                <span
                  className="hidden shrink-0 items-center gap-1 whitespace-nowrap font-mono tabular-nums text-muted-foreground 2xl:inline-flex"
                  title="Connected Redis clients"
                >
                  <Users className="size-3" />
                  {formatNumber(status.connected_clients)}
                </span>
              </>
            ) : null}
            {status?.redis_version ? (
              <>
                <span className="hidden text-border 2xl:inline" aria-hidden="true">
                  ·
                </span>
                <span
                  className="hidden shrink-0 whitespace-nowrap font-mono text-muted-foreground 2xl:inline"
                  title="Redis server version"
                >
                  v{status.redis_version}
                </span>
              </>
            ) : null}
          </div>
        ) : (
          <span
            className="hidden whitespace-nowrap text-xs text-muted-foreground lg:inline"
            data-testid="vitals-disconnected"
          >
            No active connection
          </span>
        )}

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-9 shrink-0 gap-2 px-2.5 text-xs text-muted-foreground hover:text-foreground"
          aria-label="Open command palette"
          onClick={() => setCommandPaletteOpen(true)}
          data-testid="command-palette-trigger"
        >
          <Search className="size-3.5" />
          <kbd className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[11px] text-foreground/80">
            ⌘K
          </kbd>
        </Button>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="size-9 shrink-0"
              aria-label="Toggle color theme"
              onClick={toggleTheme}
            >
              {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </Button>
          </TooltipTrigger>
          <TooltipContent>Switch to {theme === 'dark' ? 'Light' : 'Dark'} mode</TooltipContent>
        </Tooltip>
      </div>
    </header>
  );
}

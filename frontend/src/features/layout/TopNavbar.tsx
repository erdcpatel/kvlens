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
  const isDiagActive = DIAGNOSTIC_TABS.some((t) => t.id === activeTab);
  const activeDiagLabel = DIAGNOSTIC_TABS.find((t) => t.id === activeTab)?.label ?? 'Diagnostics';

  const nodeCount = status?.is_cluster ? (status.cluster_nodes_count ?? 1) : 1;

  return (
    <header
      className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border bg-surface/95 px-3"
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
              aria-label="Toggle sidebar"
              onClick={toggleSidebar}
              data-testid="toggle-sidebar-btn"
            >
              <PanelLeft className="size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Toggle Sidebar (Alt+B)</TooltipContent>
        </Tooltip>

        <nav className="flex items-center gap-0.5" aria-label="Primary workspace tabs">
          {PRIMARY_TABS.map(({ id, label, icon: Icon, shortcut }) => (
            <Button
              key={id}
              type="button"
              variant={activeTab === id ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setActiveTab(id)}
              className={cn(
                'h-7 px-2.5 text-xs',
                activeTab === id && 'bg-primary/15 text-primary hover:bg-primary/20',
              )}
              title={`${label} (${shortcut})`}
              data-testid={`nav-tab-${id}`}
            >
              <Icon className="size-3.5" />
              <span>{label}</span>
            </Button>
          ))}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant={isDiagActive ? 'secondary' : 'ghost'}
                size="sm"
                className={cn(
                  'h-7 px-2.5 text-xs',
                  isDiagActive && 'bg-primary/15 text-primary hover:bg-primary/20',
                )}
                data-testid="nav-diagnostics-menu"
              >
                <Activity className="size-3.5" />
                <span>{isDiagActive ? activeDiagLabel : 'Diagnostics'}</span>
                <ChevronDown className="size-3 opacity-70" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuLabel>Diagnostics & Observability</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {DIAGNOSTIC_TABS.map(({ id, label, icon: Icon, shortcut }) => (
                <DropdownMenuItem
                  key={id}
                  onSelect={() => setActiveTab(id)}
                  data-testid={`nav-tab-${id}`}
                >
                  <Icon className="size-3.5" />
                  <span>{label}</span>
                  <span className="ml-auto font-mono text-[10px] text-muted-foreground">
                    {shortcut}
                  </span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </nav>
      </div>

      {/* Right: Single Source of Truth Vitals Capsule + Cmd+K + Theme */}
      <div className="flex min-w-0 shrink items-center gap-2">
        {activeConn || status?.connected ? (
          <div
            className="hidden min-w-0 items-center gap-1.5 overflow-hidden whitespace-nowrap rounded-md border border-border bg-card/80 px-2 py-1 text-[11px] xl:flex"
            data-testid="vitals-capsule"
          >
            <span className="hidden max-w-36 truncate font-semibold text-foreground 2xl:inline">
              {status?.connection_name ?? activeConn?.name}
            </span>
            <span className="shrink-0">
              <EnvBadge env={env} />
            </span>
            {isReadOnly ? (
              <span className="hidden shrink-0 2xl:inline-flex">
                <ReadOnlyLock />
              </span>
            ) : null}
            <span className="text-border">|</span>
            <button
              type="button"
              onClick={() => setActiveTab('topology')}
              className={cn(
                'shrink-0 whitespace-nowrap rounded px-1.5 py-0.5 font-mono text-[11px] font-medium transition-colors cursor-pointer',
                status?.is_cluster
                  ? 'bg-purple-500/15 text-purple-700 hover:bg-purple-500/25 dark:text-purple-300'
                  : 'bg-sky-500/15 text-sky-700 hover:bg-sky-500/25 dark:text-sky-300',
              )}
              data-testid="vitals-nodes-btn"
            >
              {nodeCount} {nodeCount === 1 ? 'Node' : 'Nodes'}
            </button>
            {status?.dbsize !== null && status?.dbsize !== undefined ? (
              <>
                <span className="text-border" aria-hidden="true">
                  ·
                </span>
                <span
                  className="shrink-0 whitespace-nowrap font-mono text-muted-foreground"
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
                  className="shrink-0 whitespace-nowrap font-mono text-muted-foreground"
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
                  className="shrink-0 whitespace-nowrap font-mono font-medium text-emerald-700 dark:text-emerald-400"
                  data-testid="vitals-latency"
                >
                  {formatDurationMs(status.latency_ms)}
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
          className="h-7 shrink-0 gap-2 px-2 text-xs text-muted-foreground hover:text-foreground"
          aria-label="Open command palette"
          onClick={() => setCommandPaletteOpen(true)}
          data-testid="command-palette-trigger"
        >
          <Search className="size-3" />
          <span className="hidden 2xl:inline">Command</span>
          <kbd className="rounded border border-border/80 bg-background px-1.5 py-0.5 font-mono text-[10px] text-foreground/80">
            ⌘K
          </kbd>
        </Button>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="shrink-0"
              aria-label="Toggle color theme"
              onClick={toggleTheme}
            >
              {theme === 'dark' ? <Sun className="size-3.5" /> : <Moon className="size-3.5" />}
            </Button>
          </TooltipTrigger>
          <TooltipContent>Switch to {theme === 'dark' ? 'Light' : 'Dark'} mode</TooltipContent>
        </Tooltip>
      </div>
    </header>
  );
}

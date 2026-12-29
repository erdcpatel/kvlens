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
import { cn } from '@/lib/utils';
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

  const isDiagActive = DIAGNOSTIC_TABS.some((t) => t.id === activeTab);
  const activeDiagLabel = DIAGNOSTIC_TABS.find((t) => t.id === activeTab)?.label ?? 'Diagnostics';

  return (
    <header
      className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-border bg-surface px-3"
      data-testid="top-navbar"
    >
      {/* Left: Sidebar toggle + Primary Tabs + Diagnostics Menu */}
      <div className="flex shrink-0 items-center gap-1">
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

        <nav className="flex items-center gap-0.5 pl-1" aria-label="Primary workspace tabs">
          {PRIMARY_TABS.map(({ id, label, icon: Icon, shortcut }) => (
            <Button
              key={id}
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setActiveTab(id)}
              className={cn(
                'h-7 px-2.5 text-xs font-medium',
                activeTab === id
                  ? 'bg-accent text-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
              title={`${label} (${shortcut})`}
              data-testid={`nav-tab-${id}`}
            >
              <Icon className={cn('size-3.5', activeTab === id ? 'text-primary' : 'opacity-80')} />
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
                  'h-7 px-2.5 text-xs font-medium',
                  isDiagActive
                    ? 'bg-accent text-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
                data-testid="nav-diagnostics-menu"
              >
                <Activity
                  className={cn('size-3.5', isDiagActive ? 'text-primary' : 'opacity-80')}
                />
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

      {/* Right: Command Palette + Theme Toggle */}
      <div className="flex shrink-0 items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 shrink-0 gap-2 px-2.5 text-xs text-muted-foreground hover:text-foreground"
          aria-label="Open command palette"
          onClick={() => setCommandPaletteOpen(true)}
          data-testid="command-palette-trigger"
        >
          <Search className="size-3" />
          <span className="hidden sm:inline">Search commands…</span>
          <kbd className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] text-foreground/80">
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

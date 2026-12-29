import {
  Clock,
  Cpu,
  Gauge,
  KeyRound,
  Moon,
  Network,
  PanelLeft,
  Plus,
  Radio,
  RefreshCw,
  Server,
  Sun,
  Users,
} from 'lucide-react';
import { EnvBadge } from '@/components/shared/EnvBadge';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from '@/components/ui/command';
import { useConnectionStore } from '@/stores/connection-store';
import { useUiStore, type WorkspaceTab } from '@/stores/ui-store';

const TABS: Array<{ id: WorkspaceTab; label: string; icon: typeof KeyRound; shortcut: string }> = [
  { id: 'keys', label: 'Keys Browser', icon: KeyRound, shortcut: 'Alt+1' },
  { id: 'pubsub', label: 'Live Pub/Sub Studio', icon: Radio, shortcut: 'Alt+2' },
  { id: 'slowlog', label: 'Slowlog Profiler', icon: Clock, shortcut: 'Alt+3' },
  { id: 'memory', label: 'Memory & BigKeys Studio', icon: Cpu, shortcut: 'Alt+4' },
  { id: 'benchmark', label: 'Benchmark Studio', icon: Gauge, shortcut: 'Alt+5' },
  { id: 'clients', label: 'Connected Clients', icon: Users, shortcut: 'Alt+6' },
  { id: 'topology', label: 'Cluster Topology', icon: Network, shortcut: 'Alt+7' },
];

export function CommandPalette() {
  const open = useUiStore((s) => s.commandPaletteOpen);
  const setOpen = useUiStore((s) => s.setCommandPaletteOpen);
  const setActiveTab = useUiStore((s) => s.setActiveTab);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const openCreateConnection = useUiStore((s) => s.openCreateConnection);
  const openKeyCreate = useUiStore((s) => s.openKeyCreate);
  const theme = useUiStore((s) => s.theme);
  const toggleTheme = useUiStore((s) => s.toggleTheme);

  const connections = useConnectionStore((s) => s.connections);
  const activeConnectionId = useConnectionStore((s) => s.activeConnectionId);
  const selectCluster = useConnectionStore((s) => s.selectCluster);
  const reloadConfig = useConnectionStore((s) => s.reloadConfig);

  const run = (fn: () => void) => {
    setOpen(false);
    fn();
  };

  return (
    <CommandDialog open={open} onOpenChange={setOpen}>
      <CommandInput placeholder="Jump to workspace, switch connection, or run action..." />
      <CommandList>
        <CommandEmpty>No matching commands.</CommandEmpty>

        <CommandGroup heading="Workspaces">
          {TABS.map(({ id, label, icon: Icon, shortcut }) => (
            <CommandItem key={id} onSelect={() => run(() => setActiveTab(id))}>
              <Icon />
              <span>{label}</span>
              <CommandShortcut>{shortcut}</CommandShortcut>
            </CommandItem>
          ))}
        </CommandGroup>

        {connections.length > 0 ? (
          <>
            <CommandSeparator />
            <CommandGroup heading="Connections">
              {connections.map((conn) => (
                <CommandItem
                  key={conn.id}
                  value={`connection ${conn.name} ${conn.host}:${conn.port} ${conn.env}`}
                  onSelect={() => run(() => void selectCluster(conn.id))}
                >
                  {conn.conn_type === 'cluster' ? <Network /> : <Server />}
                  <span>{conn.name}</span>
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {conn.host}:{conn.port}
                  </span>
                  <div className="ml-auto flex items-center gap-1.5">
                    <EnvBadge env={conn.env} />
                    {conn.id === activeConnectionId ? (
                      <span className="text-[10px] font-semibold text-primary">Active</span>
                    ) : null}
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        ) : null}

        <CommandSeparator />
        <CommandGroup heading="Quick Actions">
          <CommandItem onSelect={() => run(() => openKeyCreate())}>
            <Plus />
            <span>New Redis Key</span>
          </CommandItem>
          <CommandItem onSelect={() => run(openCreateConnection)}>
            <Plus />
            <span>Add Redis Connection</span>
          </CommandItem>
          <CommandItem onSelect={() => run(() => void reloadConfig())}>
            <RefreshCw />
            <span>Reload connections.yaml</span>
          </CommandItem>
          <CommandItem onSelect={() => run(toggleSidebar)}>
            <PanelLeft />
            <span>Toggle Sidebar</span>
            <CommandShortcut>Alt+B</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={() => run(toggleTheme)}>
            {theme === 'dark' ? <Sun /> : <Moon />}
            <span>Switch to {theme === 'dark' ? 'Light' : 'Dark'} Theme</span>
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}

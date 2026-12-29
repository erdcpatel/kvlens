import { Loader2 } from 'lucide-react';
import { lazy, Suspense, useEffect } from 'react';
import { ConnectionFormDialog } from '@/features/connections/ConnectionFormDialog';
import { CreateKeyDialog } from '@/features/inspector/CreateKeyDialog';
import { KeyInspectorSheet } from '@/features/inspector/KeyInspectorSheet';
import { useConnectionStore } from '@/stores/connection-store';
import { useUiStore, type WorkspaceTab } from '@/stores/ui-store';
import { CommandPalette } from './CommandPalette';
import { Sidebar } from './Sidebar';
import { StatusBar } from './StatusBar';
import { TopNavbar } from './TopNavbar';

const KeysWorkspace = lazy(() => import('@/features/keys/KeysWorkspace'));
const PubSubWorkspace = lazy(() => import('@/features/pubsub/PubSubWorkspace'));
const SlowlogWorkspace = lazy(() => import('@/features/slowlog/SlowlogWorkspace'));
const MemoryWorkspace = lazy(() => import('@/features/memory/MemoryWorkspace'));
const BenchmarkWorkspace = lazy(() => import('@/features/benchmark/BenchmarkWorkspace'));
const ClientsWorkspace = lazy(() => import('@/features/clients/ClientsWorkspace'));
const TopologyWorkspace = lazy(() => import('@/features/topology/TopologyWorkspace'));

const ALT_TAB_MAP: Record<string, WorkspaceTab> = {
  '1': 'keys',
  '2': 'pubsub',
  '3': 'slowlog',
  '4': 'memory',
  '5': 'benchmark',
  '6': 'clients',
  '7': 'topology',
};

function WorkspaceLoader() {
  return (
    <div className="flex flex-1 items-center justify-center p-8 text-xs text-muted-foreground">
      <Loader2 className="mr-2 size-4 animate-spin text-primary" />
      <span>Loading workspace...</span>
    </div>
  );
}

export function AppShell() {
  const activeTab = useUiStore((s) => s.activeTab);
  const setActiveTab = useUiStore((s) => s.setActiveTab);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const setCommandPaletteOpen = useUiStore((s) => s.setCommandPaletteOpen);
  const syncFromHash = useUiStore((s) => s.syncFromHash);

  const initConnections = useConnectionStore((s) => s.init);
  const activeConnectionId = useConnectionStore((s) => s.activeConnectionId);

  // Initial connections load
  useEffect(() => {
    void initConnections();
  }, [initConnections]);

  // 15s background health heartbeat: verify connection is still open before polling /api/status
  // so we never reopen a connection that another tab explicitly disconnected.
  useEffect(() => {
    if (!activeConnectionId) return;
    const timer = window.setInterval(() => {
      void (async () => {
        const store = useConnectionStore.getState();
        await store.fetchConnections();
        const latest = useConnectionStore
          .getState()
          .connections.find((c) => c.id === activeConnectionId);
        if (latest?.is_connected) {
          await useConnectionStore.getState().fetchStatus();
        } else if (useConnectionStore.getState().activeConnectionId === activeConnectionId) {
          useConnectionStore.setState({ status: null });
        }
      })();
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [activeConnectionId]);

  // URL hash sync
  useEffect(() => {
    const onHashChange = () => syncFromHash();
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [syncFromHash]);

  // Global keyboard shortcuts (non-conflicting Alt+1..7, Alt+B, Ctrl/Cmd+\, Cmd/Ctrl+K)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen(true);
        return;
      }
      if (mod && e.key === '\\') {
        e.preventDefault();
        toggleSidebar();
        return;
      }
      if (e.altKey && !mod && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        toggleSidebar();
        return;
      }
      if (e.altKey && !mod && ALT_TAB_MAP[e.key]) {
        e.preventDefault();
        setActiveTab(ALT_TAB_MAP[e.key]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setActiveTab, setCommandPaletteOpen, toggleSidebar]);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-background text-foreground">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopNavbar />
        <main className="flex min-h-0 flex-1 flex-col overflow-hidden" data-testid="workspace-main">
          <Suspense fallback={<WorkspaceLoader />}>
            {activeTab === 'keys' ? <KeysWorkspace /> : null}
            {activeTab === 'pubsub' ? <PubSubWorkspace /> : null}
            {activeTab === 'slowlog' ? <SlowlogWorkspace /> : null}
            {activeTab === 'memory' ? <MemoryWorkspace /> : null}
            {activeTab === 'benchmark' ? <BenchmarkWorkspace /> : null}
            {activeTab === 'clients' ? <ClientsWorkspace /> : null}
            {activeTab === 'topology' ? <TopologyWorkspace /> : null}
          </Suspense>
        </main>
        <StatusBar />
      </div>
      <CommandPalette />
      <ConnectionFormDialog />
      {activeTab !== 'keys' ? <KeyInspectorSheet /> : null}
      <CreateKeyDialog />
    </div>
  );
}

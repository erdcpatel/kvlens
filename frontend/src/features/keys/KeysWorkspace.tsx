import { KeyRound } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { EmptyState } from '@/components/shared/EmptyState';
import { buildKeyMatcher } from '@/lib/matchers';
import { useConnectionStore } from '@/stores/connection-store';
import { BulkDeleteDialog } from './BulkDeleteDialog';
import { ExportKeysDialog } from './ExportKeysDialog';
import { KeysTable } from './KeysTable';
import { KeysToolbar } from './KeysToolbar';
import { KeysTree } from './KeysTree';
import { useKeysStore } from './keys-store';
import { NamespaceHygieneDialog } from './NamespaceHygieneDialog';
import { SelectionActionBar } from './SelectionActionBar';

export default function KeysWorkspace() {
  const activeConnectionId = useConnectionStore((s) => s.activeConnectionId);
  const keys = useKeysStore((s) => s.keys);
  const searchQuery = useKeysStore((s) => s.searchQuery);
  const searchScope = useKeysStore((s) => s.searchScope);
  const ttlFilter = useKeysStore((s) => s.ttlFilter);
  const viewMode = useKeysStore((s) => s.viewMode);
  const sortBy = useKeysStore((s) => s.sortBy);
  const sortDir = useKeysStore((s) => s.sortDir);
  const autoRefresh = useKeysStore((s) => s.autoRefresh);
  const resetAndScan = useKeysStore((s) => s.resetAndScan);

  const [namespacesOpen, setNamespacesOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);

  // Trigger initial scan if we landed on Keys with an active connection and empty keys
  useEffect(() => {
    if (
      activeConnectionId &&
      useKeysStore.getState().keys.length === 0 &&
      !useKeysStore.getState().scanning
    ) {
      void resetAndScan();
    }
  }, [activeConnectionId, resetAndScan]);

  // Optional 10s auto-refresh
  useEffect(() => {
    if (!autoRefresh || !activeConnectionId) return;
    const id = window.setInterval(() => {
      if (!useKeysStore.getState().scanning) {
        void resetAndScan();
      }
    }, 10_000);
    return () => window.clearInterval(id);
  }, [autoRefresh, activeConnectionId, resetAndScan]);

  const visibleKeys = useMemo(() => {
    const matcher =
      searchScope === 'local' && searchQuery.trim() ? buildKeyMatcher(searchQuery) : null;

    const filtered = keys.filter((k) => {
      if (ttlFilter === 'expiring' && k.ttl < 0) return false;
      if (ttlFilter === 'persistent' && k.ttl !== -1) return false;
      if (matcher && !matcher(k.name)) return false;
      return true;
    });

    const mult = sortDir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name) * mult;
      if (sortBy === 'type') return a.type.localeCompare(b.type) * mult;
      return (a.ttl - b.ttl) * mult;
    });
  }, [keys, searchQuery, searchScope, ttlFilter, sortBy, sortDir]);

  if (!activeConnectionId) {
    return (
      <div className="flex flex-1 items-center justify-center p-6" data-testid="workspace-keys">
        <EmptyState
          icon={KeyRound}
          title="Select a Redis Connection"
          description="Connect to a standalone, cluster, or sentinel instance from the sidebar to browse keys."
        />
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden" data-testid="workspace-keys">
      <KeysToolbar
        visibleCount={visibleKeys.length}
        onOpenNamespaces={() => setNamespacesOpen(true)}
        onOpenExport={() => setExportOpen(true)}
        onOpenBulkDelete={() => setBulkDeleteOpen(true)}
      />

      {viewMode === 'table' ? (
        <KeysTable visibleKeys={visibleKeys} />
      ) : (
        <KeysTree visibleKeys={visibleKeys} />
      )}

      <SelectionActionBar />

      <NamespaceHygieneDialog open={namespacesOpen} onOpenChange={setNamespacesOpen} />
      <ExportKeysDialog open={exportOpen} onOpenChange={setExportOpen} />
      <BulkDeleteDialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen} />
    </div>
  );
}

import { KeyRound } from 'lucide-react';
import { EmptyState } from '@/components/shared/EmptyState';
import { useConnectionStore } from '@/stores/connection-store';

export default function KeysWorkspace() {
  const activeConnectionId = useConnectionStore((s) => s.activeConnectionId);
  const connections = useConnectionStore((s) => s.connections);
  const activeConn = connections.find((c) => c.id === activeConnectionId);

  return (
    <div className="flex flex-1 flex-col p-6" data-testid="workspace-keys">
      <EmptyState
        icon={KeyRound}
        title={activeConn ? `Keys Browser — ${activeConn.name}` : 'Select a Redis Connection'}
        description={
          activeConn
            ? `Connected to ${activeConn.host}:${activeConn.port}. Phase 2 adds virtualized key table, multi-delimiter tree, local/remote search, multi-select, and namespace hygiene studio.`
            : 'Choose or add a Redis standalone, cluster, or sentinel connection from the sidebar.'
        }
        className="m-auto max-w-lg"
      />
    </div>
  );
}

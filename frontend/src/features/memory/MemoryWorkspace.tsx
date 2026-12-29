import { Cpu } from 'lucide-react';
import { ClusterPromptCard } from '@/components/shared/ClusterPromptCard';
import { EmptyState } from '@/components/shared/EmptyState';
import { useConnectionStore } from '@/stores/connection-store';

export default function MemoryWorkspace() {
  const activeConnectionId = useConnectionStore((s) => s.activeConnectionId);
  const connections = useConnectionStore((s) => s.connections);
  const activeConn = connections.find((c) => c.id === activeConnectionId);

  if (!activeConn) {
    return (
      <div className="flex flex-1 items-center justify-center p-6" data-testid="workspace-memory">
        <EmptyState
          icon={Cpu}
          title="No active connection"
          description="Connect to a Redis instance to open Memory & BigKeys Studio."
        />
      </div>
    );
  }

  return (
    <div className="flex flex-1 items-center justify-center p-6" data-testid="workspace-memory">
      <ClusterPromptCard
        icon={Cpu}
        title="Memory & BigKeys Studio"
        description="Inspect memory usage, TTL expiry horizon, BigKeys, and namespace breakdown on demand."
        connectionName={activeConn.name}
        endpoint={`${activeConn.host}:${activeConn.port}`}
        env={activeConn.env}
        ctaLabel="Load Memory Overview"
        onAction={() => {}}
      />
    </div>
  );
}

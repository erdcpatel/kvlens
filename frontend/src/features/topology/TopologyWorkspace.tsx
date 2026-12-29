import { Network } from 'lucide-react';
import { ClusterPromptCard } from '@/components/shared/ClusterPromptCard';
import { EmptyState } from '@/components/shared/EmptyState';
import { useConnectionStore } from '@/stores/connection-store';

export default function TopologyWorkspace() {
  const activeConnectionId = useConnectionStore((s) => s.activeConnectionId);
  const connections = useConnectionStore((s) => s.connections);
  const activeConn = connections.find((c) => c.id === activeConnectionId);

  if (!activeConn) {
    return (
      <div className="flex flex-1 items-center justify-center p-6" data-testid="workspace-topology">
        <EmptyState
          icon={Network}
          title="No active connection"
          description="Connect to a Redis instance to view Cluster Topology."
        />
      </div>
    );
  }

  return (
    <div className="flex flex-1 items-center justify-center p-6" data-testid="workspace-topology">
      <ClusterPromptCard
        icon={Network}
        title="Cluster Topology"
        description="Visualize master/replica shards, hash-slot ownership, and keyspace balance on demand."
        connectionName={activeConn.name}
        endpoint={`${activeConn.host}:${activeConn.port}`}
        env={activeConn.env}
        ctaLabel="Load Cluster Topology"
        onAction={() => {}}
      />
    </div>
  );
}

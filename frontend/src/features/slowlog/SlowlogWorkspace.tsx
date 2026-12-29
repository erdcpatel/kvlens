import { Clock } from 'lucide-react';
import { ClusterPromptCard } from '@/components/shared/ClusterPromptCard';
import { EmptyState } from '@/components/shared/EmptyState';
import { useConnectionStore } from '@/stores/connection-store';

export default function SlowlogWorkspace() {
  const activeConnectionId = useConnectionStore((s) => s.activeConnectionId);
  const connections = useConnectionStore((s) => s.connections);
  const activeConn = connections.find((c) => c.id === activeConnectionId);

  if (!activeConn) {
    return (
      <div className="flex flex-1 items-center justify-center p-6" data-testid="workspace-slowlog">
        <EmptyState
          icon={Clock}
          title="No active connection"
          description="Connect to a Redis instance to inspect Slowlog entries."
        />
      </div>
    );
  }

  return (
    <div className="flex flex-1 items-center justify-center p-6" data-testid="workspace-slowlog">
      <ClusterPromptCard
        icon={Clock}
        title="Slowlog Profiler"
        description="Fetch slow command entries across standalone or cluster nodes on demand."
        connectionName={activeConn.name}
        endpoint={`${activeConn.host}:${activeConn.port}`}
        env={activeConn.env}
        ctaLabel="Fetch Slowlog Entries"
        onAction={() => {}}
      />
    </div>
  );
}

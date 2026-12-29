import { Radio } from 'lucide-react';
import { ClusterPromptCard } from '@/components/shared/ClusterPromptCard';
import { EmptyState } from '@/components/shared/EmptyState';
import { useConnectionStore } from '@/stores/connection-store';

export default function PubSubWorkspace() {
  const activeConnectionId = useConnectionStore((s) => s.activeConnectionId);
  const connections = useConnectionStore((s) => s.connections);
  const activeConn = connections.find((c) => c.id === activeConnectionId);

  if (!activeConn) {
    return (
      <div className="flex flex-1 items-center justify-center p-6" data-testid="workspace-pubsub">
        <EmptyState
          icon={Radio}
          title="No active connection"
          description="Connect to a Redis instance to open Live Pub/Sub Studio."
        />
      </div>
    );
  }

  return (
    <div className="flex flex-1 items-center justify-center p-6" data-testid="workspace-pubsub">
      <ClusterPromptCard
        icon={Radio}
        title="Live Pub/Sub Studio"
        description="Subscribe to channels or glob patterns via WebSocket without firing background commands on cluster switch."
        connectionName={activeConn.name}
        endpoint={`${activeConn.host}:${activeConn.port}`}
        env={activeConn.env}
        ctaLabel="Connect Pub/Sub Stream"
        onAction={() => {}}
      />
    </div>
  );
}

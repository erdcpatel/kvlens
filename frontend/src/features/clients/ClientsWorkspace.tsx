import { Users } from 'lucide-react';
import { ClusterPromptCard } from '@/components/shared/ClusterPromptCard';
import { EmptyState } from '@/components/shared/EmptyState';
import { useConnectionStore } from '@/stores/connection-store';

export default function ClientsWorkspace() {
  const activeConnectionId = useConnectionStore((s) => s.activeConnectionId);
  const connections = useConnectionStore((s) => s.connections);
  const activeConn = connections.find((c) => c.id === activeConnectionId);

  if (!activeConn) {
    return (
      <div className="flex flex-1 items-center justify-center p-6" data-testid="workspace-clients">
        <EmptyState
          icon={Users}
          title="No active connection"
          description="Connect to a Redis instance to inspect connected clients."
        />
      </div>
    );
  }

  return (
    <div className="flex flex-1 items-center justify-center p-6" data-testid="workspace-clients">
      <ClusterPromptCard
        icon={Users}
        title="Connected Clients"
        description="Inspect active client connections, idle times, memory buffers, and [THIS APP] markers on demand."
        connectionName={activeConn.name}
        endpoint={`${activeConn.host}:${activeConn.port}`}
        env={activeConn.env}
        ctaLabel="Fetch Connected Clients"
        onAction={() => {}}
      />
    </div>
  );
}

import { Gauge } from 'lucide-react';
import { ClusterPromptCard } from '@/components/shared/ClusterPromptCard';
import { EmptyState } from '@/components/shared/EmptyState';
import { useConnectionStore } from '@/stores/connection-store';

export default function BenchmarkWorkspace() {
  const activeConnectionId = useConnectionStore((s) => s.activeConnectionId);
  const connections = useConnectionStore((s) => s.connections);
  const activeConn = connections.find((c) => c.id === activeConnectionId);

  if (!activeConn) {
    return (
      <div
        className="flex flex-1 items-center justify-center p-6"
        data-testid="workspace-benchmark"
      >
        <EmptyState
          icon={Gauge}
          title="No active connection"
          description="Connect to a Redis instance to open Benchmark Studio."
        />
      </div>
    );
  }

  return (
    <div className="flex flex-1 items-center justify-center p-6" data-testid="workspace-benchmark">
      <ClusterPromptCard
        icon={Gauge}
        title="Benchmark Studio"
        description="Run non-destructive latency probes, core synthetic suites, Lua profiler, or cluster node matrices."
        connectionName={activeConn.name}
        endpoint={`${activeConn.host}:${activeConn.port}`}
        env={activeConn.env}
        ctaLabel="Open Benchmark Controls"
        onAction={() => {}}
      />
    </div>
  );
}

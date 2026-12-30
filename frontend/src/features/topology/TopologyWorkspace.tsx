import { Loader2, Network, RefreshCw, Server } from 'lucide-react';
import { Fragment, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ClusterPromptCard } from '@/components/shared/ClusterPromptCard';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ApiError, apiClient, isAbortOrStaleError } from '@/lib/api-client';
import type { components } from '@/lib/api-types';
import { formatNumber } from '@/lib/format';
import { useConnectionStore } from '@/stores/connection-store';

type ClusterTopologyResponse = components['schemas']['ClusterTopologyResponse'];
type ActiveConnectionStatus = components['schemas']['ActiveConnectionStatus'];
type NodeStat = components['schemas']['NodeStat'];

export default function TopologyWorkspace() {
  const activeConnectionId = useConnectionStore((s) => s.activeConnectionId);
  const connections = useConnectionStore((s) => s.connections);

  const activeConn = connections.find((c) => c.id === activeConnectionId) ?? null;

  const [topology, setTopology] = useState<ClusterTopologyResponse | null>(null);
  const [nodeStats, setNodeStats] = useState<NodeStat[]>([]);
  const [loading, setLoading] = useState(false);

  // Rule 6: reset cleanly on cluster switch, NEVER auto-fetch
  useEffect(() => {
    void activeConnectionId;
    setTopology(null);
    setNodeStats([]);
    setLoading(false);
  }, [activeConnectionId]);

  const fetchTopology = async () => {
    if (!activeConnectionId) return;
    setLoading(true);
    try {
      const [topoRes, statusRes] = await Promise.all([
        apiClient.get<ClusterTopologyResponse>('/api/topology', {
          connId: activeConnectionId,
          dropIfStale: true,
          tag: 'topology-fetch',
        }),
        apiClient
          .get<ActiveConnectionStatus>('/api/status', {
            connId: activeConnectionId,
            dropIfStale: true,
            tag: 'topology-fetch',
          })
          .catch(() => null),
      ]);
      setTopology(topoRes);
      setNodeStats(statusRes?.node_stats ?? []);
    } catch (err) {
      if (!isAbortOrStaleError(err)) {
        toast.error(err instanceof ApiError ? err.detail : 'Failed to load topology');
      }
    } finally {
      setLoading(false);
    }
  };

  if (!activeConn) {
    return (
      <div className="p-6 text-sm text-muted-foreground">
        Select a Redis connection from the sidebar to inspect cluster topology.
      </div>
    );
  }

  if (!topology && !loading) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <ClusterPromptCard
          title="Cluster Topology & Node Map"
          description="Inspect master/replica hierarchy, keyspace distribution, replication sync drift, 16,384 hash-slot distribution, and link health on demand."
          connectionName={activeConn.name}
          endpoint={`${activeConn.host}:${activeConn.port}`}
          env={activeConn.env}
          ctaLabel="Load Cluster Topology"
          icon={Network}
          onAction={() => void fetchTopology()}
        />
      </div>
    );
  }

  const masterStats = nodeStats.filter((n) => n.role === 'master');
  const totalMasterKeys = masterStats.reduce((sum, n) => sum + (n.keys ?? 0), 0);

  return (
    <div className="h-full space-y-4 overflow-y-auto p-4" data-testid="topology-workspace">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card/60 px-3 py-2">
        <div className="flex items-center gap-2 text-xs">
          <Network className="size-4 text-primary" />
          <span className="font-semibold text-foreground">Topology & Node Distribution</span>
          {topology ? (
            <Badge variant={topology.is_cluster ? 'default' : 'outline'} className="text-[10px]">
              {topology.is_cluster ? 'Redis Cluster' : 'Standalone / Replication'}
            </Badge>
          ) : null}
          {topology?.cluster_state ? (
            <Badge
              variant={
                topology.cluster_state === 'ok'
                  ? 'success'
                  : topology.cluster_state === 'standalone'
                    ? 'outline'
                    : 'destructive'
              }
              className={
                topology.cluster_state === 'standalone'
                  ? 'border-sky-500/30 bg-sky-500/15 text-[10px] uppercase text-sky-700 dark:text-sky-300'
                  : 'text-[10px] uppercase'
              }
            >
              state: {topology.cluster_state}
            </Badge>
          ) : null}
        </div>
        <Button size="sm" variant="outline" disabled={loading} onClick={() => void fetchTopology()}>
          <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </Button>
      </div>

      {loading && !topology ? (
        <div className="flex items-center justify-center py-12 text-xs text-muted-foreground">
          <Loader2 className="mr-2 size-4 animate-spin text-primary" />
          Loading cluster topology...
        </div>
      ) : topology ? (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Card>
              <CardContent className="p-3">
                <div className="text-xs text-muted-foreground">Total Nodes</div>
                <div className="mt-1 font-mono text-lg font-bold text-foreground">
                  {formatNumber(topology.total_nodes)}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-3">
                <div className="text-xs text-muted-foreground">Masters</div>
                <div className="mt-1 font-mono text-lg font-bold text-emerald-700 dark:text-emerald-400">
                  {formatNumber(topology.masters_count)}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-3">
                <div className="text-xs text-muted-foreground">Replicas</div>
                <div className="mt-1 font-mono text-lg font-bold text-cyan-700 dark:text-cyan-400">
                  {formatNumber(topology.replicas_count)}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-3">
                <div className="text-xs text-muted-foreground">Slots Assigned</div>
                <div className="mt-1 font-mono text-lg font-bold text-foreground">
                  {formatNumber(topology.slots_assigned)} / 16,384
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Restored: Keyspace Distribution & Master/Replica Sync Drift */}
          {masterStats.length > 0 ? (
            <Card data-testid="keyspace-distribution-card">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2">
                    <Server className="size-4 text-primary" />
                    <span>Keyspace Distribution & Master/Replica Sync</span>
                  </span>
                  <Badge variant="outline" className="font-mono text-xs">
                    {formatNumber(totalMasterKeys)} total keys
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-y border-border bg-muted/40 text-[11px] uppercase text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2">Node</th>
                        <th className="w-40 px-3 py-2 text-right">Keys / Sync</th>
                        <th className="w-24 px-3 py-2 text-right">Share</th>
                        <th className="w-28 px-3 py-2 text-right">Memory</th>
                        <th className="w-24 px-3 py-2 text-right">Clients</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50 font-mono">
                      {masterStats.map((m) => {
                        const share =
                          totalMasterKeys > 0 && m.keys !== null && m.keys !== undefined
                            ? ((m.keys / totalMasterKeys) * 100).toFixed(1)
                            : '0.0';
                        const replicas = nodeStats.filter(
                          (n) => n.role === 'replica' && n.master === m.node,
                        );
                        return (
                          <Fragment key={m.node}>
                            <tr className="hover:bg-muted/30">
                              <td className="px-3 py-2">
                                <Badge variant="default" className="mr-2 text-[10px] uppercase">
                                  master
                                </Badge>
                                <span className="font-semibold text-foreground">{m.node}</span>
                              </td>
                              <td className="px-3 py-2 text-right font-semibold text-foreground">
                                {m.error ? (
                                  <span className="text-destructive" title={m.error}>
                                    unreachable
                                  </span>
                                ) : m.keys !== null && m.keys !== undefined ? (
                                  formatNumber(m.keys)
                                ) : (
                                  '—'
                                )}
                              </td>
                              <td className="px-3 py-2 text-right text-muted-foreground">
                                {share}%
                              </td>
                              <td className="px-3 py-2 text-right text-purple-700 dark:text-purple-300">
                                {m.used_memory_human || '—'}
                              </td>
                              <td className="px-3 py-2 text-right text-sky-700 dark:text-sky-300">
                                {m.connected_clients !== null && m.connected_clients !== undefined
                                  ? formatNumber(m.connected_clients)
                                  : '—'}
                              </td>
                            </tr>
                            {replicas.map((r) => {
                              const drift =
                                r.keys !== null &&
                                r.keys !== undefined &&
                                m.keys !== null &&
                                m.keys !== undefined
                                  ? r.keys - m.keys
                                  : null;
                              return (
                                <tr key={r.node} className="bg-muted/15 hover:bg-muted/30">
                                  <td className="px-3 py-2 pl-7">
                                    <span className="mr-1.5 text-muted-foreground">↳</span>
                                    <Badge variant="outline" className="mr-2 text-[10px] uppercase">
                                      replica
                                    </Badge>
                                    <span className="text-muted-foreground">{r.node}</span>
                                  </td>
                                  <td className="px-3 py-2 text-right text-muted-foreground">
                                    {r.error ? (
                                      <span className="text-destructive" title={r.error}>
                                        unreachable
                                      </span>
                                    ) : (
                                      <>
                                        {r.keys !== null && r.keys !== undefined
                                          ? formatNumber(r.keys)
                                          : '—'}
                                        {drift === 0 ? (
                                          <span className="ml-2 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                            in sync
                                          </span>
                                        ) : drift !== null ? (
                                          <span
                                            className="ml-2 text-[11px] font-semibold text-amber-700 dark:text-amber-400"
                                            title="Replica key count differs from master (replication lag or expiring keys)"
                                          >
                                            {drift > 0 ? '+' : ''}
                                            {formatNumber(drift)}
                                          </span>
                                        ) : null}
                                      </>
                                    )}
                                  </td>
                                  <td className="px-3 py-2 text-right text-muted-foreground/50">
                                    —
                                  </td>
                                  <td className="px-3 py-2 text-right text-muted-foreground">
                                    {r.used_memory_human || '—'}
                                  </td>
                                  <td className="px-3 py-2 text-right text-muted-foreground">
                                    {r.connected_clients !== null &&
                                    r.connected_clients !== undefined
                                      ? formatNumber(r.connected_clients)
                                      : '—'}
                                  </td>
                                </tr>
                              );
                            })}
                          </Fragment>
                        );
                      })}
                    </tbody>
                    <tfoot className="border-t border-border bg-muted/30 font-mono text-xs">
                      <tr>
                        <td className="px-3 py-2 font-sans text-muted-foreground">
                          Cluster total (masters)
                        </td>
                        <td className="px-3 py-2 text-right font-bold text-primary">
                          {formatNumber(totalMasterKeys)}
                        </td>
                        <td className="px-3 py-2 text-right text-muted-foreground">100%</td>
                        <td className="px-3 py-2" colSpan={2} />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Server className="size-4 text-primary" />
                <span>Nodes & Hash Slots ({topology.nodes.length})</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-y border-border bg-muted/40 text-[11px] uppercase text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2">Node Address</th>
                      <th className="w-24 px-3 py-2">Role</th>
                      <th className="w-28 px-3 py-2">Link State</th>
                      <th className="px-3 py-2">Hash Slots</th>
                      <th className="w-24 px-3 py-2 text-right">Slot Count</th>
                      <th className="w-24 px-3 py-2 text-right">Keys</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50 font-mono">
                    {topology.nodes.map((node) => (
                      <tr key={node.id || node.addr} className="hover:bg-muted/30">
                        <td className="px-3 py-2">
                          <div className="text-foreground">{node.addr}</div>
                          {node.id ? (
                            <div className="text-[10px] text-muted-foreground">
                              {node.id.slice(0, 12)}
                            </div>
                          ) : null}
                        </td>
                        <td className="px-3 py-2">
                          <Badge
                            variant={node.role === 'master' ? 'default' : 'outline'}
                            className="text-[10px] uppercase"
                          >
                            {node.role}
                          </Badge>
                        </td>
                        <td className="px-3 py-2">
                          <Badge
                            variant={node.link_state === 'connected' ? 'success' : 'destructive'}
                            className="text-[10px]"
                          >
                            {node.link_state}
                          </Badge>
                        </td>
                        <td className="max-w-[260px] truncate px-3 py-2 text-[11px] text-muted-foreground">
                          {node.slots || '—'}
                        </td>
                        <td className="px-3 py-2 text-right text-foreground">
                          {formatNumber(node.slot_count)}
                        </td>
                        <td className="px-3 py-2 text-right text-cyan-700 dark:text-cyan-300">
                          {node.keys !== null && node.keys !== undefined
                            ? formatNumber(node.keys)
                            : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}

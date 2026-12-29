import { Activity, AlertTriangle, Code2, Gauge, Loader2, Network, Play, Zap } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ClusterPromptCard } from '@/components/shared/ClusterPromptCard';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { usePermissions } from '@/hooks/usePermissions';
import { ApiError, apiClient, isAbortOrStaleError } from '@/lib/api-client';
import type { components } from '@/lib/api-types';
import { formatNumber } from '@/lib/format';
import { useConnectionStore } from '@/stores/connection-store';

type BenchmarkProbeResponse = components['schemas']['BenchmarkProbeResponse'];
type CommandBenchmarkResponse = components['schemas']['CommandBenchmarkResponse'];
type LuaBenchmarkResponse = components['schemas']['LuaBenchmarkResponse'];
type ClusterMatrixResponse = components['schemas']['ClusterMatrixResponse'];
type HistogramBucket = components['schemas']['HistogramBucket'];
type LatencyPercentiles = components['schemas']['LatencyPercentiles'];

type BenchTab = 'probe' | 'commands' | 'lua' | 'matrix';

function PercentilesStrip({ p }: { p: LatencyPercentiles }) {
  const items = [
    { label: 'Min', val: p.min_ms },
    { label: 'P50', val: p.p50_ms },
    { label: 'P90', val: p.p90_ms },
    { label: 'P95', val: p.p95_ms },
    { label: 'P99', val: p.p99_ms },
    { label: 'Max', val: p.max_ms },
    { label: 'Jitter', val: p.jitter_ms },
  ];
  return (
    <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
      {items.map((item) => (
        <div
          key={item.label}
          className="rounded-md border border-border bg-muted/30 px-2.5 py-2 text-center"
        >
          <div className="text-[10px] uppercase text-muted-foreground">{item.label}</div>
          <div className="mt-0.5 font-mono text-xs font-bold text-foreground">
            {item.val.toFixed(2)} ms
          </div>
        </div>
      ))}
    </div>
  );
}

function HistogramChart({ buckets }: { buckets: HistogramBucket[] }) {
  if (!buckets.length) return null;
  return (
    <div className="space-y-1.5">
      <div className="text-[11px] font-semibold uppercase text-muted-foreground">
        Latency Distribution
      </div>
      {buckets.map((b) => (
        <div key={b.label} className="grid grid-cols-12 items-center gap-2 text-[11px]">
          <span className="col-span-3 truncate font-mono text-muted-foreground">{b.label}</span>
          <div className="col-span-7 h-2 overflow-hidden rounded-full bg-muted">
            {b.count > 0 ? (
              <div
                className="h-full rounded-full bg-sky-500 dark:bg-cyan-400"
                style={{ width: `${Math.min(100, Math.max(1.5, b.percentage))}%` }}
              />
            ) : null}
          </div>
          <span className="col-span-2 text-right font-mono text-foreground">
            {formatNumber(b.count)} ({b.percentage.toFixed(0)}%)
          </span>
        </div>
      ))}
    </div>
  );
}

export default function BenchmarkWorkspace() {
  const activeConnectionId = useConnectionStore((s) => s.activeConnectionId);
  const connections = useConnectionStore((s) => s.connections);
  const { isReadOnly } = usePermissions();

  const activeConn = connections.find((c) => c.id === activeConnectionId) ?? null;

  const [unlocked, setUnlocked] = useState(false);
  const [tab, setTab] = useState<BenchTab>('probe');

  // Probe state
  const [probeCount, setProbeCount] = useState(100);
  const [probeRunning, setProbeRunning] = useState(false);
  const [probeResult, setProbeResult] = useState<BenchmarkProbeResponse | null>(null);

  // Command suite state
  const [preset, setPreset] = useState<'read' | 'write' | 'balanced' | 'structures'>('read');
  const [requests, setRequests] = useState(1000);
  const [concurrency, setConcurrency] = useState(5);
  const [pipeline, setPipeline] = useState(1);
  const [cmdRunning, setCmdRunning] = useState(false);
  const [cmdResult, setCmdResult] = useState<CommandBenchmarkResponse | null>(null);

  // Lua profiler state
  const [luaScript, setLuaScript] = useState('return redis.call("PING")');
  const [luaKeys, setLuaKeys] = useState('');
  const [luaArgs, setLuaArgs] = useState('');
  const [luaMode, setLuaMode] = useState<'profile' | 'benchmark'>('profile');
  const [luaIterations, setLuaIterations] = useState(100);
  const [luaRunning, setLuaRunning] = useState(false);
  const [luaResult, setLuaResult] = useState<LuaBenchmarkResponse | null>(null);

  // Cluster matrix state
  const [matrixRunning, setMatrixRunning] = useState(false);
  const [matrixResult, setMatrixResult] = useState<ClusterMatrixResponse | null>(null);

  // Rule 6: reset cleanly on cluster switch, NEVER auto-run benchmarks
  useEffect(() => {
    void activeConnectionId;
    setUnlocked(false);
    setProbeResult(null);
    setCmdResult(null);
    setLuaResult(null);
    setMatrixResult(null);
  }, [activeConnectionId]);

  const runProbe = async () => {
    if (!activeConnectionId) return;
    setProbeRunning(true);
    try {
      const res = await apiClient.post<BenchmarkProbeResponse>(
        '/api/benchmark/probe',
        { count: probeCount },
        { connId: activeConnectionId, dropIfStale: true, tag: 'bench-probe' },
      );
      setProbeResult(res);
    } catch (err) {
      if (!isAbortOrStaleError(err)) {
        toast.error(err instanceof ApiError ? err.detail : 'Latency probe failed');
      }
    } finally {
      setProbeRunning(false);
    }
  };

  const runCommandBench = async () => {
    if (!activeConnectionId) return;
    setCmdRunning(true);
    try {
      const res = await apiClient.post<CommandBenchmarkResponse>(
        '/api/benchmark/commands',
        { preset, requests, concurrency, pipeline },
        { connId: activeConnectionId, dropIfStale: true, tag: 'bench-commands' },
      );
      setCmdResult(res);
    } catch (err) {
      if (!isAbortOrStaleError(err)) {
        toast.error(err instanceof ApiError ? err.detail : 'Command benchmark failed');
      }
    } finally {
      setCmdRunning(false);
    }
  };

  const runLuaBench = async () => {
    if (!activeConnectionId || !luaScript.trim()) return;
    setLuaRunning(true);
    try {
      const res = await apiClient.post<LuaBenchmarkResponse>(
        '/api/benchmark/lua',
        {
          script: luaScript,
          keys: luaKeys
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          args: luaArgs
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          mode: luaMode,
          iterations: luaIterations,
          concurrency: 5,
        },
        { connId: activeConnectionId, dropIfStale: true, tag: 'bench-lua' },
      );
      setLuaResult(res);
    } catch (err) {
      if (!isAbortOrStaleError(err)) {
        toast.error(err instanceof ApiError ? err.detail : 'Lua benchmark failed');
      }
    } finally {
      setLuaRunning(false);
    }
  };

  const runMatrix = async () => {
    if (!activeConnectionId) return;
    setMatrixRunning(true);
    try {
      const res = await apiClient.get<ClusterMatrixResponse>('/api/benchmark/cluster-matrix', {
        connId: activeConnectionId,
        dropIfStale: true,
        tag: 'bench-matrix',
      });
      setMatrixResult(res);
    } catch (err) {
      if (!isAbortOrStaleError(err)) {
        toast.error(err instanceof ApiError ? err.detail : 'Cluster matrix benchmark failed');
      }
    } finally {
      setMatrixRunning(false);
    }
  };

  if (!activeConn) {
    return (
      <div className="p-6 text-sm text-muted-foreground">
        Select a Redis connection from the sidebar to open Benchmark Studio.
      </div>
    );
  }

  if (!unlocked) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <ClusterPromptCard
          title="Benchmark & Latency Studio"
          description="Run on-demand RTT latency probes, synthetic command workloads, Lua script profiling, and multi-node cluster matrix benchmarks."
          connectionName={activeConn.name}
          endpoint={`${activeConn.host}:${activeConn.port}`}
          env={activeConn.env}
          ctaLabel="Open Benchmark Studio"
          icon={Gauge}
          onAction={() => setUnlocked(true)}
        />
      </div>
    );
  }

  return (
    <div className="h-full space-y-4 overflow-y-auto p-4" data-testid="benchmark-workspace">
      {/* Mode Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-border bg-card/60 p-1.5">
        {(
          [
            { id: 'probe', label: 'Latency Probe', icon: Activity },
            { id: 'commands', label: 'Command Suite', icon: Zap },
            { id: 'lua', label: 'Lua Profiler', icon: Code2 },
            { id: 'matrix', label: 'Cluster Matrix', icon: Network },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                tab === item.id
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              <Icon className="size-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. Latency Probe */}
      {tab === 'probe' ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Baseline PING Latency Probe</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-end gap-3">
              <div className="w-40 space-y-1">
                <Label htmlFor="probe-count">Probe Requests</Label>
                <Input
                  id="probe-count"
                  type="number"
                  min={10}
                  max={2000}
                  value={probeCount}
                  onChange={(e) => setProbeCount(Number(e.target.value) || 100)}
                />
              </div>
              <Button size="sm" disabled={probeRunning} onClick={() => void runProbe()}>
                {probeRunning ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Play className="size-3.5" />
                )}
                <span>{probeRunning ? 'Probing...' : 'Run Latency Probe'}</span>
              </Button>
            </div>

            {probeResult ? (
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-md border border-border bg-muted/30 p-3">
                    <div className="text-[11px] text-muted-foreground">Avg RTT</div>
                    <div className="mt-0.5 font-mono text-lg font-bold text-cyan-700 dark:text-cyan-300">
                      {probeResult.avg_rtt_ms.toFixed(2)} ms
                    </div>
                  </div>
                  <div className="rounded-md border border-border bg-muted/30 p-3">
                    <div className="text-[11px] text-muted-foreground">Throughput</div>
                    <div className="mt-0.5 font-mono text-lg font-bold text-emerald-700 dark:text-emerald-400">
                      {formatNumber(Math.round(probeResult.ops_per_sec))} ops/s
                    </div>
                  </div>
                  <div className="rounded-md border border-border bg-muted/30 p-3">
                    <div className="text-[11px] text-muted-foreground">Duration</div>
                    <div className="mt-0.5 font-mono text-lg font-bold text-foreground">
                      {probeResult.duration_ms.toFixed(1)} ms
                    </div>
                  </div>
                </div>
                <PercentilesStrip p={probeResult.percentiles} />
                <HistogramChart buckets={probeResult.histogram} />
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {/* 2. Command Suite */}
      {tab === 'commands' ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Core Command Benchmark Suite</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="space-y-1">
                <Label htmlFor="bench-preset">Preset</Label>
                <select
                  id="bench-preset"
                  value={preset}
                  onChange={(e) => setPreset(e.target.value as typeof preset)}
                  className="flex h-8 w-full rounded-md border border-input bg-background px-2 text-xs text-foreground"
                >
                  <option value="read">read (safe read-only)</option>
                  <option value="write" disabled={isReadOnly}>
                    write {isReadOnly ? '(read-only)' : ''}
                  </option>
                  <option value="balanced" disabled={isReadOnly}>
                    balanced {isReadOnly ? '(read-only)' : ''}
                  </option>
                  <option value="structures" disabled={isReadOnly}>
                    structures {isReadOnly ? '(read-only)' : ''}
                  </option>
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="bench-requests">Requests</Label>
                <Input
                  id="bench-requests"
                  type="number"
                  min={50}
                  max={50000}
                  value={requests}
                  onChange={(e) => setRequests(Number(e.target.value) || 1000)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="bench-concurrency">Concurrency</Label>
                <Input
                  id="bench-concurrency"
                  type="number"
                  min={1}
                  max={50}
                  value={concurrency}
                  onChange={(e) => setConcurrency(Number(e.target.value) || 5)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="bench-pipeline">Pipeline</Label>
                <Input
                  id="bench-pipeline"
                  type="number"
                  min={1}
                  max={100}
                  value={pipeline}
                  onChange={(e) => setPipeline(Number(e.target.value) || 1)}
                />
              </div>
            </div>

            <Button size="sm" disabled={cmdRunning} onClick={() => void runCommandBench()}>
              {cmdRunning ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Play className="size-3.5" />
              )}
              <span>{cmdRunning ? 'Running...' : 'Run Command Benchmark'}</span>
            </Button>

            {cmdResult ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-md border border-border bg-muted/30 p-3">
                    <div className="text-[11px] text-muted-foreground">Throughput</div>
                    <div className="mt-0.5 font-mono text-lg font-bold text-emerald-700 dark:text-emerald-400">
                      {formatNumber(Math.round(cmdResult.ops_per_sec))} ops/s
                    </div>
                  </div>
                  <div className="rounded-md border border-border bg-muted/30 p-3">
                    <div className="text-[11px] text-muted-foreground">Avg Latency</div>
                    <div className="mt-0.5 font-mono text-lg font-bold text-cyan-700 dark:text-cyan-300">
                      {cmdResult.avg_latency_ms.toFixed(2)} ms
                    </div>
                  </div>
                  <div className="rounded-md border border-border bg-muted/30 p-3">
                    <div className="text-[11px] text-muted-foreground">Duration</div>
                    <div className="mt-0.5 font-mono text-lg font-bold text-foreground">
                      {cmdResult.duration_ms.toFixed(1)} ms
                    </div>
                  </div>
                  <div className="rounded-md border border-border bg-muted/30 p-3">
                    <div className="text-[11px] text-muted-foreground">Auto-Cleaned Keys</div>
                    <div className="mt-0.5 font-mono text-lg font-bold text-foreground">
                      {formatNumber(cmdResult.cleaned_keys_count)}
                    </div>
                  </div>
                </div>
                <PercentilesStrip p={cmdResult.percentiles} />
                <HistogramChart buckets={cmdResult.histogram} />
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {/* 3. Lua Profiler */}
      {tab === 'lua' ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Lua Script Sandbox & Profiler</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="lua-script">Lua Script</Label>
              <textarea
                id="lua-script"
                rows={5}
                value={luaScript}
                onChange={(e) => setLuaScript(e.target.value)}
                className="w-full rounded-md border border-input bg-background p-2.5 font-mono text-xs text-foreground"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div className="space-y-1">
                <Label htmlFor="lua-keys">KEYS (comma-separated)</Label>
                <Input
                  id="lua-keys"
                  value={luaKeys}
                  onChange={(e) => setLuaKeys(e.target.value)}
                  placeholder="key:1, key:2"
                  className="font-mono"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="lua-args">ARGV (comma-separated)</Label>
                <Input
                  id="lua-args"
                  value={luaArgs}
                  onChange={(e) => setLuaArgs(e.target.value)}
                  placeholder="arg1, arg2"
                  className="font-mono"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="lua-mode">Mode</Label>
                <select
                  id="lua-mode"
                  value={luaMode}
                  onChange={(e) => setLuaMode(e.target.value as 'profile' | 'benchmark')}
                  className="flex h-8 w-full rounded-md border border-input bg-background px-2 text-xs text-foreground"
                >
                  <option value="profile">Profile (1 run)</option>
                  <option value="benchmark">Benchmark (N runs)</option>
                </select>
              </div>
              {luaMode === 'benchmark' ? (
                <div className="space-y-1">
                  <Label htmlFor="lua-iters">Iterations</Label>
                  <Input
                    id="lua-iters"
                    type="number"
                    min={10}
                    max={5000}
                    value={luaIterations}
                    onChange={(e) => setLuaIterations(Number(e.target.value) || 100)}
                  />
                </div>
              ) : null}
            </div>

            <Button size="sm" disabled={luaRunning} onClick={() => void runLuaBench()}>
              {luaRunning ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Play className="size-3.5" />
              )}
              <span>{luaRunning ? 'Executing...' : 'Execute Lua Script'}</span>
            </Button>

            {luaResult ? (
              <div className="space-y-3">
                {luaResult.atomicity_warning && luaResult.warning_message ? (
                  <div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-800 dark:text-amber-300">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                    <span>{luaResult.warning_message}</span>
                  </div>
                ) : null}
                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-md border border-border bg-muted/30 p-3">
                    <div className="text-[11px] text-muted-foreground">Total Duration</div>
                    <div className="mt-0.5 font-mono text-base font-bold text-foreground">
                      {luaResult.duration_ms.toFixed(2)} ms
                    </div>
                  </div>
                  <div className="rounded-md border border-border bg-muted/30 p-3">
                    <div className="text-[11px] text-muted-foreground">Server Time</div>
                    <div className="mt-0.5 font-mono text-base font-bold text-cyan-700 dark:text-cyan-300">
                      {luaResult.server_duration_ms.toFixed(2)} ms
                    </div>
                  </div>
                  <div className="rounded-md border border-border bg-muted/30 p-3">
                    <div className="text-[11px] text-muted-foreground">Network Overhead</div>
                    <div className="mt-0.5 font-mono text-base font-bold text-muted-foreground">
                      {luaResult.network_overhead_ms.toFixed(2)} ms
                    </div>
                  </div>
                </div>
                {luaResult.percentiles ? <PercentilesStrip p={luaResult.percentiles} /> : null}
                {luaResult.result !== undefined ? (
                  <pre className="max-h-48 overflow-auto rounded-md border border-border bg-muted/40 p-2.5 font-mono text-xs text-foreground">
                    {JSON.stringify(luaResult.result, null, 2)}
                  </pre>
                ) : null}
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {/* 4. Cluster Matrix */}
      {tab === 'matrix' ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Cluster Node Latency Matrix</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Button size="sm" disabled={matrixRunning} onClick={() => void runMatrix()}>
              {matrixRunning ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Play className="size-3.5" />
              )}
              <span>{matrixRunning ? 'Probing Nodes...' : 'Run Cluster Matrix'}</span>
            </Button>

            {matrixResult ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Badge variant="outline" className="font-mono">
                    Cluster Avg: {matrixResult.cluster_avg_latency_ms.toFixed(2)} ms
                  </Badge>
                  {matrixResult.fastest_node ? (
                    <Badge variant="success" className="font-mono">
                      Fastest: {matrixResult.fastest_node}
                    </Badge>
                  ) : null}
                  {matrixResult.slowest_node ? (
                    <Badge variant="warning" className="font-mono">
                      Slowest: {matrixResult.slowest_node}
                    </Badge>
                  ) : null}
                </div>

                {matrixResult.message ? (
                  <p className="text-xs text-muted-foreground">{matrixResult.message}</p>
                ) : null}

                {matrixResult.nodes.length > 0 ? (
                  <div className="overflow-x-auto rounded-md border border-border">
                    <table className="w-full text-left font-mono text-xs">
                      <thead className="border-b border-border bg-muted/40 text-[11px] uppercase text-muted-foreground">
                        <tr>
                          <th className="px-3 py-2">Node</th>
                          <th className="px-3 py-2">Role</th>
                          <th className="px-3 py-2 text-right">Ops/s</th>
                          <th className="px-3 py-2 text-right">Avg (ms)</th>
                          <th className="px-3 py-2 text-right">P99 (ms)</th>
                          <th className="px-3 py-2 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/50">
                        {matrixResult.nodes.map((n) => (
                          <tr key={n.node} className="hover:bg-muted/30">
                            <td className="px-3 py-2 text-foreground">{n.node}</td>
                            <td className="px-3 py-2 text-muted-foreground">{n.role}</td>
                            <td className="px-3 py-2 text-right text-emerald-700 dark:text-emerald-400">
                              {formatNumber(Math.round(n.ops_per_sec))}
                            </td>
                            <td className="px-3 py-2 text-right text-cyan-700 dark:text-cyan-300">
                              {n.avg_latency_ms.toFixed(2)}
                            </td>
                            <td className="px-3 py-2 text-right text-foreground">
                              {n.p99_latency_ms.toFixed(2)}
                            </td>
                            <td className="px-3 py-2 text-right">
                              {n.outlier ? (
                                <Badge variant="destructive" className="text-[10px]">
                                  Outlier
                                </Badge>
                              ) : (
                                <Badge variant="success" className="text-[10px]">
                                  Normal
                                </Badge>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

import {
  Activity,
  AlertTriangle,
  Database,
  Eye,
  Filter,
  Flame,
  HardDrive,
  Loader2,
  RefreshCw,
  Square,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ClusterPromptCard } from '@/components/shared/ClusterPromptCard';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useKeysStore } from '@/features/keys/keys-store';
import { ApiError, apiClient, isAbortOrStaleError } from '@/lib/api-client';
import type { components } from '@/lib/api-types';
import { abortByTag } from '@/lib/connection-lifecycle';
import { formatNumber, formatTtl } from '@/lib/format';
import { useConnectionStore } from '@/stores/connection-store';
import { useUiStore } from '@/stores/ui-store';

type MemoryOverviewResponse = components['schemas']['MemoryOverviewResponse'];
type MemoryAnalysisResponse = components['schemas']['MemoryAnalysisResponse'];

export default function MemoryWorkspace() {
  const setActiveTab = useUiStore((s) => s.setActiveTab);
  const setSearchQuery = useKeysStore((s) => s.setSearchQuery);
  const setSearchScope = useKeysStore((s) => s.setSearchScope);
  const setTtlFilter = useKeysStore((s) => s.setTtlFilter);
  const activeConnectionId = useConnectionStore((s) => s.activeConnectionId);
  const connections = useConnectionStore((s) => s.connections);
  const setActiveDetailKey = useUiStore((s) => s.setActiveDetailKey);

  const activeConn = connections.find((c) => c.id === activeConnectionId) ?? null;

  const [overview, setOverview] = useState<MemoryOverviewResponse | null>(null);
  const [analysis, setAnalysis] = useState<MemoryAnalysisResponse | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [scanning, setScanning] = useState(false);

  const [pattern, setPattern] = useState('*');
  const [sampleSize, setSampleSize] = useState(500);
  const [deepConfirmOpen, setDeepConfirmOpen] = useState(false);

  // Rule 6: reset cleanly on cluster switch, NEVER auto-fire Redis queries
  useEffect(() => {
    void activeConnectionId;
    setOverview(null);
    setAnalysis(null);
    setLoadingOverview(false);
    setScanning(false);
    setDeepConfirmOpen(false);
  }, [activeConnectionId]);

  const loadOverview = async () => {
    if (!activeConnectionId) return;
    setLoadingOverview(true);
    try {
      const res = await apiClient.get<MemoryOverviewResponse>('/api/memory/overview', {
        connId: activeConnectionId,
        dropIfStale: true,
        tag: 'memory-overview',
      });
      setOverview(res);
    } catch (err) {
      if (!isAbortOrStaleError(err)) {
        toast.error(err instanceof ApiError ? err.detail : 'Failed to load memory overview');
      }
    } finally {
      setLoadingOverview(false);
    }
  };

  const runAnalysis = async (scanMode: 'sample' | 'full') => {
    if (!activeConnectionId) return;
    setScanning(true);
    try {
      const res = await apiClient.post<MemoryAnalysisResponse>(
        '/api/memory/analyze',
        {
          pattern: pattern.trim() || '*',
          sample_size:
            scanMode === 'full' ? Math.max(sampleSize, overview?.dbsize ?? 0, 100_000) : sampleSize,
          scan_mode: scanMode,
        },
        {
          connId: activeConnectionId,
          dropIfStale: true,
          tag: 'memory-scan',
        },
      );
      setAnalysis(res);
      toast.success(
        `Profiled ${formatNumber(res.sampled_count)} keys in ${formatNumber(Math.round(res.scan_duration_ms))} ms`,
      );
    } catch (err) {
      if (isAbortOrStaleError(err)) {
        toast.info('Memory scan cancelled');
      } else {
        toast.error(err instanceof ApiError ? err.detail : 'Memory analysis failed');
      }
    } finally {
      setScanning(false);
    }
  };

  const handleCancelScan = () => {
    abortByTag('memory-scan');
  };

  if (!activeConn) {
    return (
      <div className="p-6 text-sm text-muted-foreground">
        Select a Redis connection from the sidebar to inspect memory diagnostics.
      </div>
    );
  }

  if (!overview && !loadingOverview) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <ClusterPromptCard
          title="Memory & BigKeys Studio"
          description="Inspect memory fragmentation, hit ratio, BigKeys distribution, and TTL reclaim horizons on demand without firing background commands."
          connectionName={activeConn.name}
          endpoint={`${activeConn.host}:${activeConn.port}`}
          env={activeConn.env}
          ctaLabel="Load Memory Overview"
          icon={HardDrive}
          onAction={() => void loadOverview()}
        />
      </div>
    );
  }

  return (
    <div className="h-full space-y-4 overflow-y-auto p-4" data-testid="memory-workspace">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card/60 px-3 py-2">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <HardDrive className="size-4 text-primary" />
          <span className="font-semibold text-foreground">Memory & BigKeys Studio</span>
          {overview ? (
            <Badge variant="outline" className="font-mono text-[10px]">
              Policy: {overview.maxmemory_policy}
            </Badge>
          ) : null}
        </div>
        <Button
          size="sm"
          variant="outline"
          disabled={loadingOverview}
          onClick={() => void loadOverview()}
        >
          <RefreshCw className={`size-3.5 ${loadingOverview ? 'animate-spin' : ''}`} />
          <span>Refresh Overview</span>
        </Button>
      </div>

      {/* Overview KPIs */}
      {overview ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
          <Card>
            <CardContent className="p-3">
              <div className="text-[11px] text-muted-foreground">Used Memory</div>
              <div className="mt-1 font-mono text-lg font-bold text-foreground">
                {overview.used_memory_human}
              </div>
              <div className="text-[10px] text-muted-foreground">
                Peak: {overview.used_memory_peak_human}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-3">
              <div className="text-[11px] text-muted-foreground">RSS Memory</div>
              <div className="mt-1 font-mono text-lg font-bold text-foreground">
                {overview.used_memory_rss_human}
              </div>
              <div className="text-[10px] text-muted-foreground">OS Resident Set</div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-3">
              <div className="text-[11px] text-muted-foreground">Fragmentation</div>
              <div className="mt-1 flex items-center gap-1.5">
                <span className="font-mono text-lg font-bold text-foreground">
                  {overview.fragmentation_ratio.toFixed(2)}x
                </span>
                <Badge
                  variant={
                    overview.used_memory_bytes < 10 * 1024 * 1024
                      ? 'secondary'
                      : overview.fragmentation_status === 'healthy'
                        ? 'success'
                        : overview.fragmentation_status === 'warning'
                          ? 'warning'
                          : 'destructive'
                  }
                  title="RSS / Used memory ratio. Values below 10 MB used memory reflect OS allocator baseline."
                  className="text-[9px]"
                >
                  {overview.used_memory_bytes < 10 * 1024 * 1024
                    ? 'low sample'
                    : overview.fragmentation_status}
                </Badge>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-3">
              <div className="text-[11px] text-muted-foreground">Maxmemory</div>
              <div className="mt-1 font-mono text-lg font-bold text-foreground">
                {overview.maxmemory_bytes > 0 ? overview.maxmemory_human : 'Unlimited'}
              </div>
              <div className="truncate text-[10px] text-muted-foreground">
                {overview.maxmemory_policy}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-3">
              <div className="text-[11px] text-muted-foreground">Cache Hit Ratio</div>
              <div className="mt-1 font-mono text-lg font-bold text-emerald-700 dark:text-emerald-400">
                {overview.hit_ratio_percent.toFixed(1)}%
              </div>
              <div className="text-[10px] text-muted-foreground">
                {formatNumber(overview.keyspace_hits)} hits /{' '}
                {formatNumber(overview.keyspace_misses)} miss
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-3">
              <div className="text-[11px] text-muted-foreground">Total Keys</div>
              <div className="mt-1 font-mono text-lg font-bold text-foreground">
                {formatNumber(overview.dbsize)}
              </div>
              <div className="text-[10px] text-muted-foreground">DBSIZE</div>
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="flex items-center justify-center py-12 text-xs text-muted-foreground">
          <Loader2 className="mr-2 size-4 animate-spin text-primary" />
          Loading memory overview...
        </div>
      )}

      {/* BigKeys & TTL Horizon Profiler Controls */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Flame className="size-4 text-amber-600 dark:text-amber-400" />
            <span>BigKeys & TTL Expiry Horizon Profiler</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[180px] flex-1 space-y-1">
              <Label htmlFor="mem-pattern">Key Pattern</Label>
              <Input
                id="mem-pattern"
                value={pattern}
                onChange={(e) => setPattern(e.target.value)}
                placeholder="*"
                className="font-mono"
              />
            </div>

            <div className="w-36 space-y-1">
              <Label htmlFor="mem-sample-size">Sample Size</Label>
              <select
                id="mem-sample-size"
                value={sampleSize}
                onChange={(e) => setSampleSize(Number(e.target.value))}
                className="flex h-8 w-full rounded-md border border-input bg-background px-2 text-xs text-foreground"
              >
                <option value={200}>200 keys</option>
                <option value={500}>500 keys</option>
                <option value={1000}>1,000 keys</option>
                <option value={5000}>5,000 keys</option>
                <option value={10000}>10,000 keys</option>
              </select>
            </div>

            {scanning ? (
              <Button
                variant="destructive"
                size="sm"
                onClick={handleCancelScan}
                data-testid="cancel-memory-scan"
              >
                <Square className="size-3.5" />
                <span>Cancel Scan</span>
              </Button>
            ) : (
              <>
                <Button
                  size="sm"
                  onClick={() => void runAnalysis('sample')}
                  data-testid="run-sample-scan"
                >
                  <Activity className="size-3.5" />
                  <span>Run Sampled Scan</span>
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setDeepConfirmOpen(true)}
                  data-testid="run-deep-scan"
                >
                  <Database className="size-3.5" />
                  <span>Full Cluster Scan</span>
                </Button>
              </>
            )}
          </div>

          {scanning ? (
            <div className="flex items-center gap-2 rounded-md border border-primary/30 bg-primary/5 px-3 py-2 text-xs text-primary">
              <Loader2 className="size-4 animate-spin" />
              <span>
                Scanning keyspace with throttled cursor iteration... Click{' '}
                <strong>Cancel Scan</strong> at any time to abort immediately.
              </span>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Analysis Results */}
      {analysis ? (
        <div className="space-y-4">
          {/* TTL Expiry Forecast */}
          {analysis.ttl_forecast ? (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">
                  TTL Expiry Horizon & Persistent Leak Audit (
                  {formatNumber(analysis.ttl_forecast.total_keys_profiled)} keys profiled,{' '}
                  {analysis.ttl_forecast.total_memory_profiled_human})
                </CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <div className="rounded-md border border-amber-500/30 bg-amber-500/5 p-3">
                  <div className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
                    Persistent (No TTL)
                  </div>
                  <div className="mt-1 font-mono text-base font-bold text-foreground">
                    {analysis.ttl_forecast.persistent_memory_human}
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    {formatNumber(analysis.ttl_forecast.persistent_keys_count)} keys (
                    {analysis.ttl_forecast.persistent_memory_percent.toFixed(1)}% mem)
                  </div>
                </div>
                <div className="rounded-md border border-border bg-muted/30 p-3">
                  <div className="text-[11px] text-muted-foreground">Reclaimable &lt; 1h</div>
                  <div className="mt-1 font-mono text-base font-bold text-foreground">
                    {analysis.ttl_forecast.reclaim_1h_human}
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    {analysis.ttl_forecast.reclaim_1h_percent.toFixed(1)}% of profiled memory
                  </div>
                </div>
                <div className="rounded-md border border-border bg-muted/30 p-3">
                  <div className="text-[11px] text-muted-foreground">Reclaimable &lt; 24h</div>
                  <div className="mt-1 font-mono text-base font-bold text-foreground">
                    {analysis.ttl_forecast.reclaim_24h_human}
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    {analysis.ttl_forecast.reclaim_24h_percent.toFixed(1)}% of profiled memory
                  </div>
                </div>
                <div className="rounded-md border border-border bg-muted/30 p-3">
                  <div className="text-[11px] text-muted-foreground">Reclaimable &lt; 7d</div>
                  <div className="mt-1 font-mono text-base font-bold text-foreground">
                    {analysis.ttl_forecast.reclaim_7d_human}
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    {analysis.ttl_forecast.reclaim_7d_percent.toFixed(1)}% of profiled memory
                  </div>
                </div>
              </CardContent>
            </Card>
          ) : null}

          {/* Restored: Persistent Keys Leak Audit */}
          {analysis.ttl_forecast && analysis.ttl_forecast.top_leak_namespaces.length > 0 ? (
            <Card data-testid="persistent-leak-audit-card">
              <CardHeader className="pb-2">
                <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="flex items-center gap-2 text-red-700 dark:text-red-300">
                    <AlertTriangle className="size-4" />
                    <span>Persistent Keys Leak Audit (Missing Expiration TTL)</span>
                  </span>
                  <Badge variant="outline" className="font-mono text-xs">
                    {analysis.ttl_forecast.top_leak_namespaces.length} leak sources
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-y border-border bg-muted/40 text-[11px] uppercase text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2">Offending Namespace / Pattern</th>
                        <th className="w-28 px-3 py-2 text-right">Key Count</th>
                        <th className="w-36 px-3 py-2 text-right">Unreclaimed RAM</th>
                        <th className="w-36 px-3 py-2">% of Leaks</th>
                        <th className="w-32 px-3 py-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50 font-mono">
                      {analysis.ttl_forecast.top_leak_namespaces.map((leak) => (
                        <tr key={leak.namespace} className="hover:bg-muted/30">
                          <td className="px-3 py-2">
                            <code className="rounded bg-sky-500/10 px-1.5 py-0.5 font-semibold text-sky-700 dark:text-sky-300">
                              {leak.namespace}
                            </code>
                          </td>
                          <td className="px-3 py-2 text-right font-semibold text-foreground">
                            {formatNumber(leak.key_count)}
                          </td>
                          <td className="px-3 py-2 text-right font-bold text-red-700 dark:text-red-400">
                            {leak.total_memory_human}
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex items-center gap-2">
                              <span className="w-12 text-muted-foreground">
                                {leak.percentage_of_leaks}%
                              </span>
                              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                                <div
                                  className="h-full rounded-full bg-rose-500"
                                  style={{ width: `${Math.min(100, leak.percentage_of_leaks)}%` }}
                                />
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-2 text-right">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 gap-1 px-2 text-xs"
                              onClick={() => {
                                setSearchScope('local');
                                setTtlFilter('persistent');
                                setSearchQuery(leak.namespace);
                                setActiveTab('keys');
                              }}
                            >
                              <Filter className="size-3" />
                              <span>Filter in Keys</span>
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          ) : null}

          {/* Type Breakdown + Recommendations */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Memory Breakdown by Type</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {analysis.types_breakdown.map((tb) => (
                  <div key={tb.type} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-medium uppercase text-foreground">
                        {tb.type}
                      </span>
                      <span className="font-mono text-muted-foreground">
                        {tb.total_human} ({formatNumber(tb.count)} keys · {tb.percentage.toFixed(1)}
                        %)
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${Math.min(100, Math.max(2, tb.percentage))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Optimization Recommendations</CardTitle>
              </CardHeader>
              <CardContent>
                {analysis.recommendations.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No memory anomalies detected in this sample.
                  </p>
                ) : (
                  <ul className="space-y-2 text-xs text-foreground">
                    {analysis.recommendations.map((rec) => (
                      <li
                        key={rec}
                        className="flex items-start gap-2 rounded-md border border-border bg-muted/30 p-2"
                      >
                        <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                        <span>{rec}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Top BigKeys Table */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Top BigKeys ({analysis.top_bigkeys.length})</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-y border-border bg-muted/40 text-[11px] uppercase text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2">Key</th>
                      <th className="w-24 px-3 py-2">Type</th>
                      <th className="w-28 px-3 py-2 text-right">Memory</th>
                      <th className="w-24 px-3 py-2 text-right">Length</th>
                      <th className="w-24 px-3 py-2 text-right">TTL</th>
                      <th className="w-16 px-3 py-2 text-right">Inspect</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50 font-mono">
                    {analysis.top_bigkeys.map((bk) => (
                      <tr key={bk.key} className="hover:bg-muted/30">
                        <td className="max-w-[360px] truncate px-3 py-2 text-foreground">
                          {bk.key}
                        </td>
                        <td className="px-3 py-2">
                          <Badge variant="outline" className="text-[10px]">
                            {bk.type}
                          </Badge>
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-amber-700 dark:text-amber-300">
                          {bk.memory_human}
                        </td>
                        <td className="px-3 py-2 text-right text-muted-foreground">
                          {formatNumber(bk.length)}
                        </td>
                        <td className="px-3 py-2 text-right text-muted-foreground">
                          {formatTtl(bk.ttl)}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <Button
                            size="icon"
                            variant="ghost"
                            className="size-7"
                            aria-label={`Inspect ${bk.key}`}
                            onClick={() => setActiveDetailKey(bk.key)}
                          >
                            <Eye className="size-3.5" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* Deep Scan Safety Confirmation */}
      <AlertDialog open={deepConfirmOpen} onOpenChange={setDeepConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Run Full Cluster Memory Scan?</AlertDialogTitle>
            <AlertDialogDescription>
              A full scan iterates across the keyspace using throttled cursor SCAN and MEMORY USAGE.
              You can click <strong>Cancel Scan</strong> at any time to abort immediately.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setDeepConfirmOpen(false);
                void runAnalysis('full');
              }}
            >
              Start Full Scan
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

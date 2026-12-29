import {
  Clock,
  Download,
  Loader2,
  RefreshCw,
  Search,
  Terminal,
  Trash2,
  ZoomIn,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ClusterPromptCard } from '@/components/shared/ClusterPromptCard';
import { CopyButton } from '@/components/shared/CopyButton';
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { usePermissions } from '@/hooks/usePermissions';
import { ApiError, apiClient, isAbortOrStaleError } from '@/lib/api-client';
import type { components } from '@/lib/api-types';
import { formatNumber, formatRelativeTime } from '@/lib/format';
import { useConnectionStore } from '@/stores/connection-store';
import {
  buildSlowlogCsv,
  extractLuaInfo,
  filterSlowlogEntries,
  type SlowlogEntry,
  type TimeHorizon,
  tokenizeSlowlogCommand,
} from './slowlog-utils';

type SlowlogResponse = components['schemas']['SlowlogResponse'];

const HORIZONS: Array<{ id: TimeHorizon; label: string }> = [
  { id: 'all', label: 'All' },
  { id: '5m', label: '5m' },
  { id: '15m', label: '15m' },
  { id: '1h', label: '1h' },
  { id: '24h', label: '24h' },
];

export default function SlowlogWorkspace() {
  const activeConnectionId = useConnectionStore((s) => s.activeConnectionId);
  const connections = useConnectionStore((s) => s.connections);
  const { isReadOnly } = usePermissions();

  const activeConn = connections.find((c) => c.id === activeConnectionId) ?? null;

  const [data, setData] = useState<SlowlogResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [count, setCount] = useState(128);
  const [horizon, setHorizon] = useState<TimeHorizon>('all');
  const [query, setQuery] = useState('');

  const [zoomEntry, setZoomEntry] = useState<SlowlogEntry | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState<'json' | 'csv'>('json');
  const [exportScope, setExportScope] = useState<'filtered' | 'all'>('filtered');
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  // Rule 6: reset cleanly on cluster switch, NEVER auto-fetch
  useEffect(() => {
    void activeConnectionId;
    setData(null);
    setLoading(false);
    setZoomEntry(null);
    setExportOpen(false);
    setResetOpen(false);
    setQuery('');
    setHorizon('all');
  }, [activeConnectionId]);

  const fetchSlowlog = async (limit = count) => {
    if (!activeConnectionId) return;
    setLoading(true);
    try {
      const res = await apiClient.get<SlowlogResponse>(`/api/slowlog?limit=${limit}`, {
        connId: activeConnectionId,
        dropIfStale: true,
        tag: 'slowlog-fetch',
      });
      setData(res);
    } catch (err) {
      if (!isAbortOrStaleError(err)) {
        toast.error(err instanceof ApiError ? err.detail : 'Failed to fetch slowlog');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async () => {
    if (!activeConnectionId) return;
    setResetting(true);
    try {
      await apiClient.post('/api/slowlog/reset', undefined, {
        connId: activeConnectionId,
        dropIfStale: true,
      });
      toast.success('Slowlog buffer cleared');
      setResetOpen(false);
      await fetchSlowlog();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.detail : 'Failed to reset slowlog');
    } finally {
      setResetting(false);
    }
  };

  const filteredEntries = useMemo(
    () => (data ? filterSlowlogEntries(data.entries, horizon, query) : []),
    [data, horizon, query],
  );

  const handleExport = () => {
    if (!data) return;
    const rows = exportScope === 'filtered' ? filteredEntries : data.entries;
    const content = exportFormat === 'json' ? JSON.stringify(rows, null, 2) : buildSlowlogCsv(rows);
    const mime = exportFormat === 'json' ? 'application/json' : 'text/csv;charset=utf-8';
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kvlens-slowlog-${Date.now()}.${exportFormat}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast.success(
      `Exported ${formatNumber(rows.length)} slowlog entries (${exportFormat.toUpperCase()})`,
    );
    setExportOpen(false);
  };

  const luaInfo = zoomEntry ? extractLuaInfo(zoomEntry.command) : null;

  if (!activeConn) {
    return (
      <div className="p-6 text-sm text-muted-foreground">
        Select a Redis connection from the sidebar to inspect Slowlog entries.
      </div>
    );
  }

  if (!data && !loading) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <ClusterPromptCard
          title="Slowlog Profiler"
          description="Fetch slow command entries across standalone or cluster nodes with Time Horizon filtering, Command Zoom, Lua extraction, and JSON/CSV export."
          connectionName={activeConn.name}
          endpoint={`${activeConn.host}:${activeConn.port}`}
          env={activeConn.env}
          ctaLabel="Fetch Slowlog Entries"
          icon={Clock}
          onAction={() => void fetchSlowlog()}
        />
      </div>
    );
  }

  return (
    <div className="h-full space-y-3 overflow-y-auto p-4" data-testid="slowlog-workspace">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card/60 p-2.5">
        {/* Time Horizon Selector */}
        <div className="flex items-center gap-1 rounded-md border border-border bg-background p-0.5">
          {HORIZONS.map((h) => (
            <button
              key={h.id}
              type="button"
              onClick={() => setHorizon(h.id)}
              className={`rounded px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                horizon === h.id
                  ? 'bg-cyan-500/15 text-cyan-700 ring-1 ring-cyan-500/40 dark:bg-cyan-500/20 dark:text-cyan-300'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {h.label}
            </button>
          ))}
        </div>

        {/* Search */}
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter command, client IP, node..."
            className="h-8 pl-8 text-xs"
          />
        </div>

        {/* Count */}
        <select
          aria-label="Slowlog fetch count"
          value={count}
          onChange={(e) => {
            const next = Number(e.target.value);
            setCount(next);
            void fetchSlowlog(next);
          }}
          className="h-8 rounded-md border border-input bg-background px-2 text-xs text-foreground"
        >
          <option value={50}>Last 50</option>
          <option value={128}>Last 128</option>
          <option value={256}>Last 256</option>
          <option value={512}>Last 512</option>
        </select>

        <Button size="sm" variant="outline" disabled={loading} onClick={() => void fetchSlowlog()}>
          <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </Button>

        <Button
          size="sm"
          variant="outline"
          disabled={!data || data.entries.length === 0}
          onClick={() => setExportOpen(true)}
        >
          <Download className="size-3.5" />
          <span>Export</span>
        </Button>

        <Button
          size="sm"
          variant="outline"
          className="border-red-500/30 text-red-700 hover:border-red-500/50 hover:bg-red-500/15 hover:text-red-800 dark:text-red-300 dark:hover:text-red-200"
          disabled={isReadOnly}
          onClick={() => setResetOpen(true)}
        >
          <Trash2 className="size-3.5" />
          <span>Reset</span>
        </Button>
      </div>

      {/* Telemetry */}
      {data ? (
        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <span>
            Showing{' '}
            <strong className="text-foreground">{formatNumber(filteredEntries.length)}</strong> of{' '}
            {formatNumber(data.entries.length)} loaded (buffer len: {formatNumber(data.total_len)})
          </span>
          {data.slower_than_us !== null && data.slower_than_us !== undefined ? (
            <Badge variant="outline" className="font-mono text-[10px]">
              slowlog-log-slower-than: {formatNumber(data.slower_than_us)} µs
            </Badge>
          ) : null}
          {data.max_len !== null && data.max_len !== undefined ? (
            <Badge variant="outline" className="font-mono text-[10px]">
              slowlog-max-len: {formatNumber(data.max_len)}
            </Badge>
          ) : null}
        </div>
      ) : null}

      {/* Entries Table */}
      {loading && !data ? (
        <div className="flex items-center justify-center py-12 text-xs text-muted-foreground">
          <Loader2 className="mr-2 size-4 animate-spin text-primary" />
          Fetching slowlog entries...
        </div>
      ) : filteredEntries.length === 0 ? (
        <div className="rounded-lg border border-border bg-card/40 p-8 text-center text-xs text-muted-foreground">
          No slowlog entries match the current time horizon and filter.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-card/40">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/40 text-[11px] uppercase text-muted-foreground">
              <tr>
                <th className="w-16 px-3 py-2">ID</th>
                <th className="w-44 px-3 py-2">Time</th>
                <th className="w-28 px-3 py-2 text-right">Duration</th>
                <th className="px-3 py-2">Command</th>
                <th className="w-36 px-3 py-2">Client</th>
                <th className="w-20 px-3 py-2 text-right">Zoom</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50 font-mono">
              {filteredEntries.map((entry) => (
                <tr key={`${entry.node ?? 'local'}-${entry.id}`} className="hover:bg-muted/30">
                  <td className="px-3 py-2 text-muted-foreground">#{entry.id}</td>
                  <td className="px-3 py-2">
                    <div className="text-[11px] text-foreground">{entry.time_str}</div>
                    <div className="text-[10px] text-cyan-700 dark:text-cyan-400">
                      {formatRelativeTime(entry.timestamp)}
                    </div>
                  </td>
                  <td className="px-3 py-2 text-right">
                    <Badge
                      variant={
                        entry.duration_ms >= 50
                          ? 'destructive'
                          : entry.duration_ms >= 10
                            ? 'warning'
                            : 'outline'
                      }
                      className="font-mono text-[10px]"
                    >
                      {entry.duration_ms.toFixed(2)} ms
                    </Badge>
                  </td>
                  <td className="max-w-[420px] truncate px-3 py-2 text-foreground">
                    {entry.command.join(' ')}
                  </td>
                  <td className="truncate px-3 py-2 text-[11px] text-muted-foreground">
                    {entry.client_name || entry.client_ip || '—'}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-7"
                      aria-label={`Inspect command #${entry.id}`}
                      onClick={() => setZoomEntry(entry)}
                    >
                      <ZoomIn className="size-3.5" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Command Zoom Inspector Dialog */}
      <Dialog open={zoomEntry !== null} onOpenChange={(o) => !o && setZoomEntry(null)}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          {zoomEntry ? (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Terminal className="size-4 text-primary" />
                  <span>Slowlog Command #{zoomEntry.id}</span>
                  <Badge variant="warning" className="font-mono text-[10px]">
                    {zoomEntry.duration_ms.toFixed(2)} ms ({formatNumber(zoomEntry.duration_us)} µs)
                  </Badge>
                </DialogTitle>
                <DialogDescription>
                  Executed {zoomEntry.time_str} ({formatRelativeTime(zoomEntry.timestamp)})
                  {zoomEntry.client_ip ? ` · Client ${zoomEntry.client_ip}` : ''}
                  {zoomEntry.node ? ` · Node ${zoomEntry.node}` : ''}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3 py-1">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase text-muted-foreground">
                      Full Command
                    </span>
                    <CopyButton
                      value={zoomEntry.command.join(' ')}
                      label="Copy Command"
                      size="sm"
                    />
                  </div>
                  <pre className="max-h-40 overflow-auto rounded-md border border-border bg-muted/40 p-2.5 font-mono text-xs text-foreground whitespace-pre-wrap break-all">
                    {zoomEntry.command.join(' ')}
                  </pre>
                </div>

                {luaInfo ? (
                  <div className="space-y-2 rounded-md border border-cyan-500/30 bg-cyan-500/5 p-3">
                    <div className="flex items-center justify-between text-xs font-semibold text-cyan-700 dark:text-cyan-300">
                      <span>Lua Script Zoom ({luaInfo.verb})</span>
                      <Badge variant="outline" className="font-mono text-[10px]">
                        KEYS: {luaInfo.keys.length} · ARGV: {luaInfo.argv.length}
                      </Badge>
                    </div>
                    <pre className="max-h-48 overflow-auto rounded bg-background/80 p-2 font-mono text-[11px] text-foreground whitespace-pre-wrap">
                      {luaInfo.scriptOrSha}
                    </pre>
                    {luaInfo.keys.length > 0 ? (
                      <div className="text-[11px]">
                        <span className="font-semibold text-muted-foreground">KEYS: </span>
                        <span className="font-mono text-foreground">{luaInfo.keys.join(', ')}</span>
                      </div>
                    ) : null}
                    {luaInfo.argv.length > 0 ? (
                      <div className="text-[11px]">
                        <span className="font-semibold text-muted-foreground">ARGV: </span>
                        <span className="font-mono text-foreground">{luaInfo.argv.join(', ')}</span>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {/* Arguments Breakdown */}
                <div className="space-y-1">
                  <span className="text-[11px] font-semibold uppercase text-muted-foreground">
                    Arguments Breakdown ({tokenizeSlowlogCommand(zoomEntry.command).length})
                  </span>
                  <div className="max-h-48 overflow-auto rounded-md border border-border">
                    <table className="w-full text-left font-mono text-[11px]">
                      <thead className="border-b border-border bg-muted/40 text-muted-foreground">
                        <tr>
                          <th className="w-12 px-2.5 py-1.5">#</th>
                          <th className="px-2.5 py-1.5">Token</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/50">
                        {tokenizeSlowlogCommand(zoomEntry.command).map((arg, idx) => (
                          <tr key={`${idx}-${arg}`}>
                            <td className="px-2.5 py-1 text-muted-foreground">{idx}</td>
                            <td className="break-all px-2.5 py-1 text-foreground">{arg}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <p className="rounded-md border border-border bg-muted/30 px-2.5 py-1.5 text-[11px] text-muted-foreground">
                  Note: Redis truncates individual slowlog argument strings at 128 bytes (
                  <code>SLOWLOG_ENTRY_MAX_STRING = 128</code>) and caps logged argument count at 31
                  server-side.
                </p>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Export Dialog */}
      <Dialog open={exportOpen} onOpenChange={setExportOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Export Slowlog</DialogTitle>
            <DialogDescription>
              Download slowlog entries as structured JSON or spreadsheet-ready CSV.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <div className="space-y-1.5">
              <Label>Format</Label>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={exportFormat === 'json' ? 'default' : 'outline'}
                  onClick={() => setExportFormat('json')}
                >
                  JSON
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={exportFormat === 'csv' ? 'default' : 'outline'}
                  onClick={() => setExportFormat('csv')}
                >
                  CSV
                </Button>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Scope</Label>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={exportScope === 'filtered' ? 'default' : 'outline'}
                  onClick={() => setExportScope('filtered')}
                >
                  Filtered ({filteredEntries.length})
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={exportScope === 'all' ? 'default' : 'outline'}
                  onClick={() => setExportScope('all')}
                >
                  All Loaded ({data?.entries.length ?? 0})
                </Button>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setExportOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" onClick={handleExport}>
              <Download className="size-3.5" />
              <span>Download</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reset Confirmation */}
      <AlertDialog open={resetOpen} onOpenChange={setResetOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reset Redis Slowlog?</AlertDialogTitle>
            <AlertDialogDescription>
              This runs <code>SLOWLOG RESET</code> on the active connection and clears all recorded
              slow command entries.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={resetting} onClick={() => void handleReset()}>
              {resetting ? 'Resetting...' : 'Reset Slowlog'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

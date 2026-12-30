import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Loader2, Network, PlugZap, Plus, X, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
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
import { Switch } from '@/components/ui/switch';
import { ApiError, apiClient } from '@/lib/api-client';
import {
  type ClusterDiscoveryResponse,
  type ConnectionTestResponse,
  useConnectionStore,
} from '@/stores/connection-store';
import { useUiStore } from '@/stores/ui-store';

const STANDARD_ENVS = ['LOCAL', 'DEV', 'UAT', 'PROD'] as const;

const connectionSchema = z.object({
  name: z.string().min(1, 'Name is required').max(100),
  host: z.string().min(1, 'Host is required'),
  port: z
    .number()
    .int('Port must be a whole number')
    .min(1, 'Port must be 1-65535')
    .max(65535, 'Port must be 1-65535'),
  db: z
    .number()
    .int('DB must be a whole number')
    .min(0, 'DB must be 0-15')
    .max(15, 'DB must be 0-15'),
  username: z.string().optional(),
  password: z.string().optional(),
  env: z.string().min(1, 'Environment is required'),
  conn_type: z.enum(['standalone', 'cluster', 'sentinel']),
  cluster_nodes: z.string().optional(),
  sentinel_master: z.string().optional(),
  use_tls: z.boolean(),
  read_only: z.boolean(),
});

type ConnectionFormValues = z.infer<typeof connectionSchema>;

function parseSeedNodesList(raw: string | undefined): string[] {
  if (!raw?.trim()) return [];
  const trimmed = raw.trim();
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed
          .map((item) => {
            if (typeof item === 'string') return item.trim();
            if (item && typeof item === 'object' && 'host' in item && 'port' in item) {
              return `${String((item as { host: unknown }).host)}:${String((item as { port: unknown }).port)}`;
            }
            return '';
          })
          .filter(Boolean);
      }
    } catch {
      // Fall through to comma-separated parse
    }
  }
  return trimmed
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function ConnectionFormDialog() {
  const dialog = useUiStore((s) => s.connectionDialog);
  const closeDialog = useUiStore((s) => s.closeConnectionDialog);
  const createConnection = useConnectionStore((s) => s.createConnection);
  const updateConnection = useConnectionStore((s) => s.updateConnection);

  const isEdit = dialog.open && dialog.mode === 'edit';
  const editConn = isEdit ? dialog.connection : null;

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ConnectionTestResponse | null>(null);
  const [discovering, setDiscovering] = useState(false);
  const [discoveryResult, setDiscoveryResult] = useState<ClusterDiscoveryResponse | null>(null);
  const [newSeedNode, setNewSeedNode] = useState('');
  const [saving, setSaving] = useState(false);

  const form = useForm<ConnectionFormValues>({
    resolver: zodResolver(connectionSchema),
    defaultValues: {
      name: '',
      host: '127.0.0.1',
      port: 6379,
      db: 0,
      username: '',
      password: '',
      env: 'LOCAL',
      conn_type: 'standalone',
      cluster_nodes: '',
      sentinel_master: '',
      use_tls: false,
      read_only: false,
    },
  });

  useEffect(() => {
    if (!dialog.open) return;
    setTestResult(null);
    setDiscoveryResult(null);
    if (dialog.mode === 'edit') {
      const c = dialog.connection;
      form.reset({
        name: c.name,
        host: c.host ?? '127.0.0.1',
        port: c.port ?? 6379,
        db: c.db ?? 0,
        username: c.username ?? '',
        password: '',
        env: (c.env || 'LOCAL').toUpperCase(),
        conn_type: (['standalone', 'cluster', 'sentinel'].includes(c.conn_type || 'standalone')
          ? c.conn_type
          : 'standalone') as ConnectionFormValues['conn_type'],
        cluster_nodes: c.cluster_nodes ?? '',
        sentinel_master: c.sentinel_master ?? '',
        use_tls: Boolean(c.use_tls),
        read_only: Boolean(c.read_only),
      });
    } else {
      form.reset({
        name: '',
        host: '127.0.0.1',
        port: 6379,
        db: 0,
        username: '',
        password: '',
        env: 'LOCAL',
        conn_type: 'standalone',
        cluster_nodes: '',
        sentinel_master: '',
        use_tls: false,
        read_only: false,
      });
    }
  }, [dialog, form]);

  const connType = form.watch('conn_type');
  const envVal = form.watch('env');
  const clusterNodesRaw = form.watch('cluster_nodes');
  const seedNodeChips = parseSeedNodesList(clusterNodesRaw);

  const addSeedNodeChip = () => {
    const cleaned = newSeedNode.trim();
    if (!cleaned) return;
    if (!seedNodeChips.includes(cleaned)) {
      form.setValue('cluster_nodes', [...seedNodeChips, cleaned].join(','));
    }
    setNewSeedNode('');
  };

  const removeSeedNodeChip = (nodeToRemove: string) => {
    form.setValue('cluster_nodes', seedNodeChips.filter((n) => n !== nodeToRemove).join(','));
  };

  const handleTest = async () => {
    const vals = form.getValues();
    setTesting(true);
    setTestResult(null);
    try {
      const endpoint = editConn ? `/api/connections/${editConn.id}/test` : '/api/connections/test';
      const payload = {
        host: vals.host,
        port: Number(vals.port),
        db: Number(vals.db),
        username: editConn ? (vals.username ?? '') : vals.username || undefined,
        password: vals.password ? vals.password : undefined,
        use_tls: vals.use_tls,
        conn_type: vals.conn_type,
        cluster_nodes: editConn ? (vals.cluster_nodes ?? '') : vals.cluster_nodes || undefined,
        sentinel_master: editConn
          ? (vals.sentinel_master ?? '')
          : vals.sentinel_master || undefined,
      };
      const res = await apiClient.post<ConnectionTestResponse>(endpoint, payload, {
        connId: null,
        dropIfStale: false,
      });
      setTestResult(res);
    } catch (err) {
      setTestResult({
        success: false,
        error: err instanceof ApiError ? err.detail : 'Connection test failed',
        is_cluster: false,
      });
    } finally {
      setTesting(false);
    }
  };

  const handleDiscoverCluster = async () => {
    const vals = form.getValues();
    setDiscovering(true);
    setDiscoveryResult(null);
    try {
      const endpoint = editConn
        ? `/api/connections/${editConn.id}/discover-cluster`
        : '/api/connections/discover-cluster';
      const res = await apiClient.post<ClusterDiscoveryResponse>(
        endpoint,
        {
          host: vals.host,
          port: Number(vals.port),
          username: editConn ? (vals.username ?? '') : vals.username || undefined,
          password: vals.password ? vals.password : undefined,
          use_tls: vals.use_tls,
        },
        { connId: null, dropIfStale: false },
      );
      setDiscoveryResult(res);
      if (res.success && res.nodes && res.nodes.length > 0) {
        const seedList = res.nodes.map((n) => `${n.host}:${n.port}`).join(',');
        form.setValue('cluster_nodes', seedList);
        form.setValue('conn_type', 'cluster');
        toast.success(`Discovered ${res.total_nodes} cluster nodes`);
      } else if (res.error) {
        toast.error(res.error);
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.detail : 'Cluster discovery failed');
    } finally {
      setDiscovering(false);
    }
  };

  const onSubmit = async (vals: ConnectionFormValues) => {
    setSaving(true);
    try {
      if (editConn) {
        const diff: Record<string, unknown> = {};
        if (vals.name !== editConn.name) diff.name = vals.name;
        if (vals.host !== (editConn.host ?? '127.0.0.1')) diff.host = vals.host;
        if (vals.port !== (editConn.port ?? 6379)) diff.port = vals.port;
        if (vals.db !== (editConn.db ?? 0)) diff.db = vals.db;
        if ((vals.username ?? '') !== (editConn.username ?? '')) {
          diff.username = vals.username || null;
        }
        if (vals.password) diff.password = vals.password;
        if (vals.env !== (editConn.env || 'LOCAL').toUpperCase()) diff.env = vals.env;
        if (vals.conn_type !== (editConn.conn_type || 'standalone'))
          diff.conn_type = vals.conn_type;
        if ((vals.cluster_nodes ?? '') !== (editConn.cluster_nodes ?? '')) {
          diff.cluster_nodes = vals.cluster_nodes || null;
        }
        if ((vals.sentinel_master ?? '') !== (editConn.sentinel_master ?? '')) {
          diff.sentinel_master = vals.sentinel_master || null;
        }
        if (vals.use_tls !== Boolean(editConn.use_tls)) diff.use_tls = vals.use_tls;
        if (vals.read_only !== Boolean(editConn.read_only) || diff.env !== undefined) {
          diff.read_only = vals.read_only;
        }
        if (
          diff.conn_type !== undefined ||
          diff.cluster_nodes !== undefined ||
          diff.sentinel_master !== undefined
        ) {
          diff.host = vals.host;
        }

        if (Object.keys(diff).length === 0) {
          closeDialog();
          return;
        }
        const updated = await updateConnection(editConn.id, diff);
        if (updated) closeDialog();
      } else {
        const created = await createConnection(
          {
            name: vals.name,
            host: vals.host,
            port: vals.port,
            db: vals.db,
            username: vals.username || null,
            password: vals.password || null,
            env: vals.env,
            conn_type: vals.conn_type,
            cluster_nodes: vals.cluster_nodes || null,
            sentinel_master: vals.sentinel_master || null,
            use_tls: vals.use_tls,
            read_only: vals.read_only,
            source: 'ui',
          },
          true,
        );
        if (created) closeDialog();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={dialog.open} onOpenChange={(o) => !o && closeDialog()}>
      <DialogContent
        className="max-h-[90vh] max-w-xl overflow-y-auto"
        data-testid="connection-dialog"
      >
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit Connection' : 'Add Redis Connection'}</DialogTitle>
          <DialogDescription>
            Configure a standalone, Redis Cluster, or Sentinel endpoint. Passwords are stored
            encrypted at rest.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="conn-name">Connection Name</Label>
              <Input id="conn-name" placeholder="e.g. Local Redis" {...form.register('name')} />
              {form.formState.errors.name ? (
                <p className="text-[11px] text-destructive">{form.formState.errors.name.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="conn-env">Environment</Label>
              <select
                id="conn-env"
                className="flex h-8 w-full rounded-md border border-input bg-background/70 px-2.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                {...form.register('env', {
                  onChange: (e) => {
                    if (e.target.value === 'PROD') {
                      form.setValue('read_only', true);
                    }
                  },
                })}
              >
                <option value="LOCAL">LOCAL</option>
                <option value="DEV">DEV</option>
                <option value="UAT">UAT</option>
                <option value="PROD">PROD (auto read-only)</option>
                {envVal && !STANDARD_ENVS.includes(envVal as (typeof STANDARD_ENVS)[number]) ? (
                  <option value={envVal}>{envVal}</option>
                ) : null}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-12 gap-2.5">
            <div className="col-span-6 space-y-1.5">
              <Label htmlFor="conn-host">Host / Seed IP</Label>
              <Input id="conn-host" placeholder="127.0.0.1" {...form.register('host')} />
              {form.formState.errors.host ? (
                <p className="text-[11px] text-destructive">{form.formState.errors.host.message}</p>
              ) : null}
            </div>
            <div className="col-span-3 space-y-1.5">
              <Label htmlFor="conn-port">Port</Label>
              <Input
                id="conn-port"
                type="number"
                {...form.register('port', { valueAsNumber: true })}
              />
              {form.formState.errors.port ? (
                <p className="text-[11px] text-destructive">{form.formState.errors.port.message}</p>
              ) : null}
            </div>
            <div className="col-span-3 space-y-1.5">
              <Label htmlFor="conn-db">DB</Label>
              <Input
                id="conn-db"
                type="number"
                disabled={connType === 'cluster'}
                {...form.register('db', { valueAsNumber: true })}
              />
              {form.formState.errors.db ? (
                <p className="text-[11px] text-destructive">{form.formState.errors.db.message}</p>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="conn-type">Topology</Label>
              <select
                id="conn-type"
                className="flex h-8 w-full rounded-md border border-input bg-background/70 px-2.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                {...form.register('conn_type')}
              >
                <option value="standalone">Standalone</option>
                <option value="cluster">Redis Cluster</option>
                <option value="sentinel">Sentinel</option>
              </select>
            </div>

            {connType === 'cluster' ? (
              <div className="flex items-end">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  disabled={discovering}
                  onClick={handleDiscoverCluster}
                >
                  {discovering ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Network className="size-3.5" />
                  )}
                  <span>Discover Cluster Nodes</span>
                </Button>
              </div>
            ) : null}
          </div>

          {connType === 'cluster' ? (
            <div className="space-y-2 rounded-md border border-border bg-muted/20 p-2.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="conn-seed-add" className="text-xs font-medium">
                  Cluster Seed Nodes ({seedNodeChips.length})
                </Label>
              </div>
              {seedNodeChips.length > 0 ? (
                <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
                  {seedNodeChips.map((node) => (
                    <span
                      key={node}
                      className="inline-flex items-center gap-1 rounded border border-border bg-background px-2 py-0.5 font-mono text-xs text-foreground"
                    >
                      <span>{node}</span>
                      <button
                        type="button"
                        aria-label={`Remove seed node ${node}`}
                        onClick={() => removeSeedNodeChip(node)}
                        className="rounded p-0.5 text-muted-foreground hover:text-destructive cursor-pointer"
                      >
                        <X className="size-3" />
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  No seed nodes configured yet. Click Discover Cluster Nodes or add manually.
                </p>
              )}
              <div className="flex gap-1.5">
                <Input
                  id="conn-seed-add"
                  value={newSeedNode}
                  onChange={(e) => setNewSeedNode(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addSeedNodeChip();
                    }
                  }}
                  placeholder="Add host:port (e.g. 127.0.0.1:7001)"
                  className="h-8 font-mono text-xs"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 shrink-0 gap-1 px-2.5 text-xs"
                  onClick={addSeedNodeChip}
                >
                  <Plus className="size-3.5" />
                  Add
                </Button>
              </div>
            </div>
          ) : null}

          {connType === 'sentinel' ? (
            <div className="space-y-1.5">
              <Label htmlFor="conn-sentinel-master">Sentinel Master Name</Label>
              <Input
                id="conn-sentinel-master"
                placeholder="mymaster"
                {...form.register('sentinel_master')}
              />
            </div>
          ) : null}

          {discoveryResult?.success ? (
            <div className="space-y-2 rounded-md border border-purple-500/30 bg-purple-500/10 p-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium text-purple-700 dark:text-purple-200">
                  Cluster State: {discoveryResult.cluster_state} ({discoveryResult.masters_count}{' '}
                  masters, {discoveryResult.replicas_count} replicas)
                </span>
                <Badge variant="purple">{discoveryResult.slots_assigned} slots</Badge>
              </div>
              {discoveryResult.nodes && discoveryResult.nodes.length > 0 ? (
                <div className="grid max-h-32 grid-cols-1 gap-1 overflow-y-auto pt-1 sm:grid-cols-2">
                  {discoveryResult.nodes.map((n) => (
                    <div
                      key={`${n.host}:${n.port}`}
                      className="flex items-center justify-between gap-2 rounded border border-border/60 bg-background/80 px-2 py-1 font-mono text-[11px]"
                    >
                      <span className="truncate text-foreground">
                        {n.host}:{n.port}
                      </span>
                      <Badge
                        variant={n.role === 'master' ? 'default' : 'outline'}
                        className="shrink-0 text-[9px] uppercase"
                      >
                        {n.role}
                      </Badge>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="conn-user">ACL Username (optional)</Label>
              <Input id="conn-user" placeholder="default" {...form.register('username')} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="conn-pass">
                Password {editConn?.has_password ? '(leave blank to keep stored)' : '(optional)'}
              </Label>
              <Input
                id="conn-pass"
                type="password"
                placeholder={editConn?.has_password ? '••••••••' : ''}
                {...form.register('password')}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 rounded-md border border-border bg-muted/40 px-3 py-2">
            <div className="flex items-center gap-2">
              <Switch
                id="conn-tls"
                checked={form.watch('use_tls')}
                onCheckedChange={(v) => form.setValue('use_tls', v)}
              />
              <Label htmlFor="conn-tls" className="cursor-pointer font-normal">
                TLS / SSL
              </Label>
            </div>
            <div className="flex items-center gap-2">
              <Switch
                id="conn-readonly"
                checked={form.watch('read_only')}
                onCheckedChange={(v) => form.setValue('read_only', v)}
              />
              <Label htmlFor="conn-readonly" className="cursor-pointer font-normal">
                Read-Only Mode {envVal === 'PROD' ? '(Recommended for PROD)' : ''}
              </Label>
            </div>
          </div>

          {testResult ? (
            <div
              className={`flex items-start gap-2 rounded-md border p-2.5 text-xs ${
                testResult.success
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300'
              }`}
              data-testid="connection-test-result"
            >
              {testResult.success ? (
                <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
              ) : (
                <XCircle className="mt-0.5 size-4 shrink-0" />
              )}
              <div>
                {testResult.success ? (
                  <span>
                    Connected! Redis {testResult.redis_version} • {testResult.latency_ms}ms
                    {testResult.is_cluster
                      ? ` • Cluster (${testResult.cluster_nodes_count ?? 0} nodes)`
                      : ''}
                  </span>
                ) : (
                  <span>{testResult.error || 'Connection failed'}</span>
                )}
              </div>
            </div>
          ) : null}

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" disabled={testing} onClick={handleTest}>
              {testing ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <PlugZap className="size-3.5" />
              )}
              <span>Test Connection</span>
            </Button>
            <Button type="button" variant="ghost" onClick={closeDialog}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? <Loader2 className="size-3.5 animate-spin" /> : null}
              <span>{isEdit ? 'Save Changes' : 'Save & Connect'}</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

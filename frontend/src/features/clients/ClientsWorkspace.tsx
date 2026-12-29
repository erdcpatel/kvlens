import { Loader2, RefreshCw, Search, ShieldAlert, Skull, Users } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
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
import { Input } from '@/components/ui/input';
import { usePermissions } from '@/hooks/usePermissions';
import { ApiError, apiClient, isAbortOrStaleError } from '@/lib/api-client';
import { formatNumber } from '@/lib/format';
import { useConnectionStore } from '@/stores/connection-store';

interface ClientRecord {
  id: string;
  addr: string;
  ip: string;
  port: string;
  name: string;
  is_current_app: boolean;
  age: number;
  age_human: string;
  idle: number;
  idle_human: string;
  flags: string;
  db: number | string;
  cmd: string;
  user: string;
}

export default function ClientsWorkspace() {
  const activeConnectionId = useConnectionStore((s) => s.activeConnectionId);
  const connections = useConnectionStore((s) => s.connections);
  const { isReadOnly } = usePermissions();

  const activeConn = connections.find((c) => c.id === activeConnectionId) ?? null;

  const [clients, setClients] = useState<ClientRecord[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState('');
  const [killTarget, setKillTarget] = useState<ClientRecord | null>(null);
  const [killing, setKilling] = useState(false);

  // Rule 6: reset cleanly on cluster switch, NEVER auto-fetch
  useEffect(() => {
    void activeConnectionId;
    setClients(null);
    setLoading(false);
    setQuery('');
    setKillTarget(null);
  }, [activeConnectionId]);

  const fetchClients = async () => {
    if (!activeConnectionId) return;
    setLoading(true);
    try {
      const res = await apiClient.get<ClientRecord[]>('/api/clients', {
        connId: activeConnectionId,
        dropIfStale: true,
        tag: 'clients-fetch',
      });
      setClients(Array.isArray(res) ? res : []);
    } catch (err) {
      if (!isAbortOrStaleError(err)) {
        toast.error(err instanceof ApiError ? err.detail : 'Failed to fetch connected clients');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleKillClient = async () => {
    if (!activeConnectionId || !killTarget) return;
    setKilling(true);
    try {
      await apiClient.delete(`/api/clients/${encodeURIComponent(killTarget.id)}`, {
        connId: activeConnectionId,
        dropIfStale: true,
      });
      toast.success(`Killed client #${killTarget.id} (${killTarget.addr})`);
      setClients((prev) => (prev ? prev.filter((c) => c.id !== killTarget.id) : prev));
      setKillTarget(null);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.detail : 'Failed to kill client');
    } finally {
      setKilling(false);
    }
  };

  const filtered = useMemo(() => {
    if (!clients) return [];
    const q = query.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.id.toLowerCase().includes(q) ||
        c.addr.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.cmd.toLowerCase().includes(q) ||
        c.user.toLowerCase().includes(q) ||
        c.flags.toLowerCase().includes(q),
    );
  }, [clients, query]);

  if (!activeConn) {
    return (
      <div className="p-6 text-sm text-muted-foreground">
        Select a Redis connection from the sidebar to inspect connected clients.
      </div>
    );
  }

  if (clients === null && !loading) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <ClusterPromptCard
          title="Connected Clients"
          description="Inspect active client connections, idle durations, last commands, and [THIS APP] session identification on demand."
          connectionName={activeConn.name}
          endpoint={`${activeConn.host}:${activeConn.port}`}
          env={activeConn.env}
          ctaLabel="Fetch Connected Clients"
          icon={Users}
          onAction={() => void fetchClients()}
        />
      </div>
    );
  }

  return (
    <div className="h-full space-y-3 overflow-y-auto p-4" data-testid="clients-workspace">
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card/60 p-2.5">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by IP, client name, command, user, flags..."
            className="h-8 pl-8 text-xs"
          />
        </div>
        <Badge variant="outline" className="font-mono text-[11px]">
          {formatNumber(filtered.length)} / {formatNumber(clients?.length ?? 0)} clients
        </Badge>
        <Button size="sm" variant="outline" disabled={loading} onClick={() => void fetchClients()}>
          <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </Button>
      </div>

      {loading && clients === null ? (
        <div className="flex items-center justify-center py-12 text-xs text-muted-foreground">
          <Loader2 className="mr-2 size-4 animate-spin text-primary" />
          Loading connected clients...
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-card/40">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/40 text-[11px] uppercase text-muted-foreground">
              <tr>
                <th className="w-20 px-3 py-2">ID</th>
                <th className="px-3 py-2">Address</th>
                <th className="px-3 py-2">Name</th>
                <th className="w-20 px-3 py-2">User</th>
                <th className="w-16 px-3 py-2">DB</th>
                <th className="w-24 px-3 py-2">Age / Idle</th>
                <th className="w-28 px-3 py-2">Last Cmd</th>
                <th className="w-20 px-3 py-2">Flags</th>
                <th className="w-20 px-3 py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50 font-mono">
              {filtered.map((c) => (
                <tr key={c.id} className="hover:bg-muted/30">
                  <td className="px-3 py-2 text-muted-foreground">#{c.id}</td>
                  <td className="px-3 py-2 text-foreground">{c.addr}</td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-1.5">
                      <span className="text-foreground">{c.name}</span>
                      {c.is_current_app ? (
                        <Badge variant="default" className="text-[9px]">
                          [THIS APP]
                        </Badge>
                      ) : null}
                    </div>
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">{c.user}</td>
                  <td className="px-3 py-2 text-muted-foreground">{c.db}</td>
                  <td className="px-3 py-2 text-[11px]">
                    <span className="text-foreground">{c.age_human}</span>
                    <span className="text-muted-foreground"> / {c.idle_human}</span>
                  </td>
                  <td className="px-3 py-2 text-cyan-700 dark:text-cyan-300">{c.cmd || '—'}</td>
                  <td className="px-3 py-2 text-muted-foreground">{c.flags || '—'}</td>
                  <td className="px-3 py-2 text-right">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-red-700 hover:text-red-800 dark:text-red-400 dark:hover:text-red-300"
                      disabled={isReadOnly || c.is_current_app}
                      title={
                        c.is_current_app
                          ? 'Cannot kill KVLens own connection'
                          : isReadOnly
                            ? 'Read-only connection'
                            : 'Kill client'
                      }
                      onClick={() => setKillTarget(c)}
                    >
                      <Skull className="size-3.5" />
                      <span>Kill</span>
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <AlertDialog open={killTarget !== null} onOpenChange={(o) => !o && setKillTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-red-700 dark:text-red-400">
              <ShieldAlert className="size-4" />
              <span>Kill Connected Client?</span>
            </AlertDialogTitle>
            <AlertDialogDescription>
              This runs <code>CLIENT KILL ID {killTarget?.id}</code> to immediately disconnect{' '}
              <strong className="font-mono text-foreground">{killTarget?.addr}</strong> (
              {killTarget?.name}).
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={killing} onClick={() => void handleKillClient()}>
              {killing ? 'Killing...' : 'Kill Client'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

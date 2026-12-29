import { Database } from 'lucide-react';
import { useMemo, useState } from 'react';
import { EmptyState } from '@/components/shared/EmptyState';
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
import { type ConnectionOut, useConnectionStore } from '@/stores/connection-store';
import { useUiStore } from '@/stores/ui-store';
import { ConnectionCard } from './ConnectionCard';

export function ConnectionList() {
  const connections = useConnectionStore((s) => s.connections);
  const activeConnectionId = useConnectionStore((s) => s.activeConnectionId);
  const connectingId = useConnectionStore((s) => s.connectingId);
  const searchQuery = useConnectionStore((s) => s.searchQuery);
  const envFilter = useConnectionStore((s) => s.envFilter);
  const connectCluster = useConnectionStore((s) => s.connectCluster);
  const selectCluster = useConnectionStore((s) => s.selectCluster);
  const disconnectCluster = useConnectionStore((s) => s.disconnectCluster);
  const deleteConnection = useConnectionStore((s) => s.deleteConnection);
  const openEditConnection = useUiStore((s) => s.openEditConnection);

  const [pendingDelete, setPendingDelete] = useState<ConnectionOut | null>(null);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return connections.filter((c) => {
      if (envFilter !== 'ALL' && (c.env || 'LOCAL').toUpperCase() !== envFilter) {
        return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.host.toLowerCase().includes(q) ||
        String(c.port).includes(q) ||
        (c.cluster_nodes || '').toLowerCase().includes(q)
      );
    });
  }, [connections, searchQuery, envFilter]);

  if (filtered.length === 0) {
    return (
      <EmptyState
        icon={Database}
        title="No matching connections"
        description={
          connections.length === 0
            ? 'Add a Redis standalone or cluster connection to begin.'
            : 'Adjust your search or environment filter.'
        }
        className="mx-2 my-4 py-6"
      />
    );
  }

  return (
    <>
      <div className="flex flex-col gap-1.5 px-2 pb-3" data-testid="connection-list">
        {filtered.map((conn) => (
          <ConnectionCard
            key={conn.id}
            connection={conn}
            isSelected={conn.id === activeConnectionId}
            isConnecting={conn.id === connectingId}
            onSelect={() => void selectCluster(conn.id)}
            onConnect={() => void connectCluster(conn.id)}
            onDisconnect={() => void disconnectCluster(conn.id)}
            onEdit={() => openEditConnection(conn)}
            onDelete={() => setPendingDelete(conn)}
          />
        ))}
      </div>

      <AlertDialog open={Boolean(pendingDelete)} onOpenChange={(o) => !o && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete connection?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes <strong className="text-foreground">{pendingDelete?.name}</strong> (
              {pendingDelete?.host}:{pendingDelete?.port}) from KVLens. Your Redis data is not
              affected.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (pendingDelete) {
                  void deleteConnection(pendingDelete.id);
                  setPendingDelete(null);
                }
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

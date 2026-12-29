import { Clock, Download, Loader2, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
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
import { ApiError, apiClient } from '@/lib/api-client';
import { formatNumber } from '@/lib/format';
import { useConnectionStore } from '@/stores/connection-store';
import { type BatchTTLResponse, type BatchUnlinkResponse, useKeysStore } from './keys-store';

export function SelectionActionBar() {
  const selectedKeys = useKeysStore((s) => s.selectedKeys);
  const clearSelection = useKeysStore((s) => s.clearSelection);
  const removeKeysSurgically = useKeysStore((s) => s.removeKeysSurgically);
  const updateKeysTtlSurgically = useKeysStore((s) => s.updateKeysTtlSurgically);
  const activeConnectionId = useConnectionStore((s) => s.activeConnectionId);
  const { isReadOnly, env, requiresTypedConfirm } = usePermissions();

  const [ttlOpen, setTtlOpen] = useState(false);
  const [ttlValue, setTtlValue] = useState('3600');
  const [ttlBusy, setTtlBusy] = useState(false);

  const [unlinkOpen, setUnlinkOpen] = useState(false);
  const [confirmEnvInput, setConfirmEnvInput] = useState('');
  const [unlinkBusy, setUnlinkBusy] = useState(false);

  // Reset open confirmation dialogs & typed env confirmation on cluster switch
  useEffect(() => {
    void activeConnectionId;
    setTtlOpen(false);
    setUnlinkOpen(false);
    setConfirmEnvInput('');
  }, [activeConnectionId]);

  const count = selectedKeys.size;
  if (count === 0) return null;

  const selectedArray = Array.from(selectedKeys);

  const CHUNK_SIZE = 500;

  const handleBatchTtl = async (seconds: number) => {
    if (!activeConnectionId) return;
    setTtlBusy(true);
    try {
      let totalUpdated = 0;
      const updatedKeys: string[] = [];
      for (let i = 0; i < selectedArray.length; i += CHUNK_SIZE) {
        const chunk = selectedArray.slice(i, i + CHUNK_SIZE);
        const res = await apiClient.post<BatchTTLResponse>(
          '/api/keys/batch/ttl',
          { keys: chunk, seconds },
          { connId: activeConnectionId, dropIfStale: true },
        );
        totalUpdated += res.updated;
        updatedKeys.push(...chunk);
      }
      updateKeysTtlSurgically(updatedKeys, seconds);
      toast.success(
        seconds === -1
          ? `Persisted ${formatNumber(totalUpdated)} keys`
          : `Updated TTL to ${seconds}s on ${formatNumber(totalUpdated)} keys`,
      );
      setTtlOpen(false);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.detail : 'Batch TTL update failed');
    } finally {
      setTtlBusy(false);
    }
  };

  const handleBatchUnlink = async () => {
    if (!activeConnectionId) return;
    setUnlinkBusy(true);
    try {
      let totalUnlinked = 0;
      const unlinkedKeys: string[] = [];
      for (let i = 0; i < selectedArray.length; i += CHUNK_SIZE) {
        const chunk = selectedArray.slice(i, i + CHUNK_SIZE);
        const res = await apiClient.post<BatchUnlinkResponse>(
          '/api/keys/batch/unlink',
          {
            keys: chunk,
            confirmed_env: requiresTypedConfirm ? confirmEnvInput.trim() : undefined,
          },
          { connId: activeConnectionId, dropIfStale: true },
        );
        totalUnlinked += res.unlinked_count;
        unlinkedKeys.push(...chunk);
      }
      removeKeysSurgically(unlinkedKeys);
      toast.success(`Unlinked ${formatNumber(totalUnlinked)} keys`);
      setUnlinkOpen(false);
      setConfirmEnvInput('');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.detail : 'Batch UNLINK failed');
    } finally {
      setUnlinkBusy(false);
    }
  };

  return (
    <>
      <div
        className="flex items-center justify-between gap-3 border-t border-primary/40 bg-card/95 px-4 py-2 text-xs shadow-[0_-8px_24px_rgba(0,0,0,0.28)] backdrop-blur-sm"
        data-testid="selection-action-bar"
      >
        <span className="font-medium text-foreground">
          <strong className="font-mono text-primary">{formatNumber(count)}</strong>{' '}
          {count === 1 ? 'key' : 'keys'} selected
        </span>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 px-2.5 text-xs"
            onClick={() => {
              const allKeys = useKeysStore.getState().keys;
              const byName = new Map(allKeys.map((k) => [k.name, k]));
              const lines = ['key,type,ttl_seconds'];
              for (const name of selectedKeys) {
                const row = byName.get(name);
                lines.push(
                  `"${String(name).replace(/"/g, '""')}",${row?.type ?? ''},${row?.ttl ?? ''}`,
                );
              }
              const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `kvlens-selected-${selectedKeys.size}.csv`;
              a.click();
              URL.revokeObjectURL(url);
              toast.success(`Exported ${selectedKeys.size} selected key(s) to CSV`);
            }}
            data-testid="batch-export-btn"
          >
            <Download className="size-3.5" />
            <span>Export CSV</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 px-2.5 text-xs"
            disabled={isReadOnly}
            onClick={() => setTtlOpen(true)}
            data-testid="batch-ttl-btn"
          >
            <Clock className="size-3.5" />
            <span>Batch TTL</span>
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            className="h-7 px-2.5 text-xs"
            disabled={isReadOnly}
            onClick={() => setUnlinkOpen(true)}
            data-testid="batch-unlink-btn"
          >
            <Trash2 className="size-3.5" />
            <span>UNLINK Selected</span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs"
            onClick={clearSelection}
          >
            <X className="size-3.5" />
            <span>Clear</span>
          </Button>
        </div>
      </div>

      {/* Batch TTL Dialog */}
      <Dialog open={ttlOpen} onOpenChange={setTtlOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Batch Update TTL ({formatNumber(count)} keys)</DialogTitle>
            <DialogDescription>
              Set an expiration in seconds across all selected keys, or persist them indefinitely.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="batch-ttl-seconds">TTL (seconds)</Label>
              <Input
                id="batch-ttl-seconds"
                type="number"
                min={1}
                value={ttlValue}
                onChange={(e) => setTtlValue(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: '5m', val: '300' },
                { label: '1h', val: '3600' },
                { label: '24h', val: '86400' },
                { label: '7d', val: '604800' },
              ].map((preset) => (
                <Button
                  key={preset.label}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-6 px-2 text-[11px]"
                  onClick={() => setTtlValue(preset.val)}
                >
                  {preset.label}
                </Button>
              ))}
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={ttlBusy}
              onClick={() => void handleBatchTtl(-1)}
            >
              Persist (No TTL)
            </Button>
            <Button
              type="button"
              disabled={ttlBusy || Number(ttlValue) <= 0}
              onClick={() => void handleBatchTtl(Number(ttlValue))}
            >
              {ttlBusy ? <Loader2 className="size-3.5 animate-spin" /> : null}
              <span>Apply TTL</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Batch UNLINK Dialog */}
      <Dialog open={unlinkOpen} onOpenChange={setUnlinkOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>UNLINK {formatNumber(count)} selected keys?</DialogTitle>
            <DialogDescription>
              Keys will be asynchronously unlinked (non-blocking, cross-slot safe). This cannot be
              undone.
            </DialogDescription>
          </DialogHeader>
          {requiresTypedConfirm ? (
            <div className="space-y-1.5 py-2">
              <Label htmlFor="batch-unlink-env">
                Type <strong className="font-mono text-destructive">{env}</strong> to confirm:
              </Label>
              <Input
                id="batch-unlink-env"
                value={confirmEnvInput}
                onChange={(e) => setConfirmEnvInput(e.target.value)}
                placeholder={env}
              />
            </div>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setUnlinkOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={
                unlinkBusy || (requiresTypedConfirm && confirmEnvInput.trim().toUpperCase() !== env)
              }
              onClick={() => void handleBatchUnlink()}
            >
              {unlinkBusy ? <Loader2 className="size-3.5 animate-spin" /> : null}
              <span>UNLINK {formatNumber(count)} Keys</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

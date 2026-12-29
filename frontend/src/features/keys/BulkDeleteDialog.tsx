import { AlertTriangle, Loader2, Search, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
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
import { formatNumber } from '@/lib/format';
import { useConnectionStore } from '@/stores/connection-store';
import {
  type BulkDeleteDryRunResponse,
  type BulkDeleteExecuteResponse,
  useKeysStore,
} from './keys-store';

export interface BulkDeleteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function BulkDeleteDialog({ open, onOpenChange }: BulkDeleteDialogProps) {
  const activeConnectionId = useConnectionStore((s) => s.activeConnectionId);
  const resetAndScan = useKeysStore((s) => s.resetAndScan);
  const { env, requiresTypedConfirm } = usePermissions();

  const [pattern, setPattern] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [simulating, setSimulating] = useState(false);
  const [dryRun, setDryRun] = useState<{
    pattern: string;
    typeFilter: string;
    data: BulkDeleteDryRunResponse;
  } | null>(null);
  const [confirmCount, setConfirmCount] = useState('');
  const [confirmEnv, setConfirmEnv] = useState('');
  const [executing, setExecuting] = useState(false);

  // Reset dry-run & confirmation state (and close) if the active connection switches
  useEffect(() => {
    void activeConnectionId;
    setDryRun(null);
    setConfirmCount('');
    setConfirmEnv('');
    onOpenChange(false);
  }, [activeConnectionId, onOpenChange]);

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen) {
      setDryRun(null);
      setConfirmCount('');
      setConfirmEnv('');
    }
    onOpenChange(nextOpen);
  };

  const handleDryRun = async () => {
    const targetPattern = pattern.trim();
    const targetType = typeFilter;
    if (!activeConnectionId || !targetPattern) return;
    setSimulating(true);
    setDryRun(null);
    try {
      const res = await apiClient.post<BulkDeleteDryRunResponse>(
        '/api/keys/bulk-delete/dry-run',
        {
          pattern: targetPattern,
          type_filter: targetType || undefined,
        },
        { connId: activeConnectionId, dropIfStale: true },
      );
      setDryRun({ pattern: targetPattern, typeFilter: targetType, data: res });
    } catch (err) {
      if (!isAbortOrStaleError(err)) {
        toast.error(err instanceof ApiError ? err.detail : 'Dry-run failed');
      }
    } finally {
      setSimulating(false);
    }
  };

  const handleExecute = async () => {
    if (!activeConnectionId || !dryRun) return;
    setExecuting(true);
    try {
      const res = await apiClient.post<BulkDeleteExecuteResponse>(
        '/api/keys/bulk-delete',
        {
          pattern: dryRun.pattern,
          type_filter: dryRun.typeFilter || undefined,
          expected_count: dryRun.data.matched_count,
          confirmed_count: Number(confirmCount),
          confirmed_env: requiresTypedConfirm ? confirmEnv.trim() : undefined,
        },
        { connId: activeConnectionId, dropIfStale: true },
      );
      toast.success(`Unlinked ${formatNumber(res.deleted_count)} keys`);
      handleClose(false);
      void resetAndScan();
    } catch (err) {
      if (!isAbortOrStaleError(err)) {
        toast.error(err instanceof ApiError ? err.detail : 'Bulk delete failed');
      }
    } finally {
      setExecuting(false);
    }
  };

  const canExecute =
    dryRun !== null &&
    dryRun.data.matched_count > 0 &&
    Number(confirmCount) === dryRun.data.matched_count &&
    (!requiresTypedConfirm || confirmEnv.trim().toUpperCase() === env);

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent
        className="max-h-[85vh] max-w-lg overflow-y-auto"
        data-testid="bulk-delete-dialog"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-red-700 dark:text-red-400">
            <AlertTriangle className="size-4" />
            <span>Bulk Delete Keys (Non-Blocking UNLINK)</span>
          </DialogTitle>
          <DialogDescription>
            Step 1: Run a dry-run SCAN to count matches. Step 2: Confirm the exact key count to
            asynchronously UNLINK across hash slots.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-1">
          <div className="grid grid-cols-12 gap-2">
            <div className="col-span-8 space-y-1.5">
              <Label htmlFor="bulk-pattern">Glob Pattern (e.g. cache:temp:*)</Label>
              <Input
                id="bulk-pattern"
                value={pattern}
                onChange={(e) => {
                  setPattern(e.target.value);
                  setDryRun(null);
                }}
                placeholder="temp:*"
              />
            </div>
            <div className="col-span-4 space-y-1.5">
              <Label htmlFor="bulk-type">Type (optional)</Label>
              <select
                id="bulk-type"
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value);
                  setDryRun(null);
                }}
                className="flex h-8 w-full rounded-md border border-input bg-background px-2 text-xs text-foreground"
              >
                <option value="">Any Type</option>
                <option value="string">string</option>
                <option value="hash">hash</option>
                <option value="list">list</option>
                <option value="set">set</option>
                <option value="zset">zset</option>
                <option value="stream">stream</option>
              </select>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={simulating || !pattern.trim()}
            onClick={() => void handleDryRun()}
            data-testid="bulk-dry-run-btn"
          >
            {simulating ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Search className="size-3.5" />
            )}
            <span>Run Dry-Run Simulation</span>
          </Button>

          {dryRun ? (
            <div className="space-y-3 rounded-md border border-border bg-muted/40 p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium text-foreground">
                  Matched Keys for <code className="font-mono">{dryRun.pattern}</code>:
                </span>
                <Badge variant={dryRun.data.matched_count > 0 ? 'destructive' : 'outline'}>
                  {formatNumber(dryRun.data.matched_count)}
                </Badge>
              </div>

              {dryRun.data.per_node_counts &&
              Object.values(dryRun.data.per_node_counts).some((c) => c > 0) ? (
                <div className="space-y-1" data-testid="bulk-per-node-counts">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Per-Node Breakdown
                  </div>
                  <div className="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
                    {Object.entries(dryRun.data.per_node_counts)
                      .filter(([, count]) => count > 0)
                      .map(([node, count]) => (
                        <Badge key={node} variant="purple" className="font-mono text-[10px]">
                          {node}: {formatNumber(count)}
                        </Badge>
                      ))}
                  </div>
                </div>
              ) : null}

              {dryRun.data.sample_keys && dryRun.data.sample_keys.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {dryRun.data.sample_keys.slice(0, 8).map((k) => (
                    <code
                      key={k}
                      className="rounded bg-background px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                    >
                      {k}
                    </code>
                  ))}
                </div>
              ) : null}

              {dryRun.data.matched_count > 0 ? (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="bulk-confirm-count">
                      Type <strong className="font-mono">{dryRun.data.matched_count}</strong> to
                      confirm
                    </Label>
                    <Input
                      id="bulk-confirm-count"
                      type="number"
                      value={confirmCount}
                      onChange={(e) => setConfirmCount(e.target.value)}
                      placeholder={String(dryRun.data.matched_count)}
                    />
                  </div>
                  {requiresTypedConfirm ? (
                    <div className="space-y-1">
                      <Label htmlFor="bulk-confirm-env">
                        Type <strong className="font-mono text-destructive">{env}</strong>
                      </Label>
                      <Input
                        id="bulk-confirm-env"
                        value={confirmEnv}
                        onChange={(e) => setConfirmEnv(e.target.value)}
                        placeholder={env}
                      />
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => handleClose(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={!canExecute || executing}
            onClick={() => void handleExecute()}
            data-testid="bulk-execute-btn"
          >
            {executing ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Trash2 className="size-3.5" />
            )}
            <span>Execute UNLINK</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

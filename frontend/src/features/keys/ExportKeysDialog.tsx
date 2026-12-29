import { Download, Loader2 } from 'lucide-react';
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
import { ApiError, apiClient } from '@/lib/api-client';
import { useConnectionStore } from '@/stores/connection-store';
import { useKeysStore } from './keys-store';

export interface ExportKeysDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ExportKeysDialog({ open, onOpenChange }: ExportKeysDialogProps) {
  const activeConnectionId = useConnectionStore((s) => s.activeConnectionId);
  const currentPattern = useKeysStore((s) => s.pattern);
  const currentType = useKeysStore((s) => s.typeFilter);
  const currentTtl = useKeysStore((s) => s.ttlFilter);

  const [pattern, setPattern] = useState(currentPattern || '*');
  const [format, setFormat] = useState<'csv' | 'txt'>('csv');
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (open) {
      setPattern(currentPattern || '*');
    }
  }, [open, currentPattern]);

  const handleExport = async () => {
    if (!activeConnectionId) return;
    setExporting(true);
    try {
      const params = new URLSearchParams({
        pattern: pattern.trim() || '*',
        format,
      });
      if (currentType && currentType !== 'all') params.set('type', currentType);
      if (currentTtl && currentTtl !== 'all') params.set('ttl_filter', currentTtl);

      const { blob, filename } = await apiClient.download(`/api/keys/export?${params.toString()}`, {
        connId: activeConnectionId,
      });

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename ?? `redis_keys.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      toast.success(`Exported keys as ${format.toUpperCase()}`);
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.detail : 'Failed to export keys');
    } finally {
      setExporting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md" data-testid="export-keys-dialog">
        <DialogHeader>
          <DialogTitle>Export Keys</DialogTitle>
          <DialogDescription>
            Export matching key names (with type & TTL in CSV) using cursor-based SCAN.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-1">
          <div className="space-y-1.5">
            <Label htmlFor="export-pattern">Glob Pattern</Label>
            <Input
              id="export-pattern"
              value={pattern}
              onChange={(e) => setPattern(e.target.value)}
              placeholder="*"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="export-format">Format</Label>
            <select
              id="export-format"
              value={format}
              onChange={(e) => setFormat(e.target.value as 'csv' | 'txt')}
              className="flex h-8 w-full rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
            >
              <option value="csv">CSV (Key, Type, TTL)</option>
              <option value="txt">TXT (One key name per line)</option>
            </select>
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" disabled={exporting} onClick={() => void handleExport()}>
            {exporting ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Download className="size-3.5" />
            )}
            <span>Download {format.toUpperCase()}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

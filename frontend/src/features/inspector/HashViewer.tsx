import { Edit2, Loader2, Plus, Search, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { CopyButton } from '@/components/shared/CopyButton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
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

interface HashFieldItem {
  field: string;
  value: string;
}

interface HashFieldPage {
  cursor: number;
  fields: HashFieldItem[] | Record<string, string>;
  total: number;
}

function normalizeHashFields(
  raw: HashFieldItem[] | Record<string, string> | null | undefined,
): Array<[string, string]> {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.map((item) => [String(item.field), String(item.value)]);
  }
  return Object.entries(raw).map(([k, v]) => [String(k), String(v)]);
}

export interface HashViewerProps {
  keyName: string;
  initialValue?: HashFieldItem[] | Record<string, string> | null;
  totalFields?: number | null;
}

export function HashViewer({ keyName, initialValue, totalFields }: HashViewerProps) {
  const activeConnectionId = useConnectionStore((s) => s.activeConnectionId);
  const { isReadOnly } = usePermissions();

  const [entries, setEntries] = useState<Array<[string, string]>>(() =>
    normalizeHashFields(initialValue),
  );
  const [cursor, setCursor] = useState<number>(0);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [total, setTotal] = useState<number>(totalFields ?? entries.length);
  const [matchQuery, setMatchQuery] = useState('');
  const [loading, setLoading] = useState(false);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingField, setEditingField] = useState('');
  const [editingValue, setEditingValue] = useState('');
  const [isNewField, setIsNewField] = useState(true);
  const [saving, setSaving] = useState(false);

  const scanPage = useCallback(
    async (nextCursor: number, reset: boolean, matchPattern: string) => {
      if (!activeConnectionId) return;
      setLoading(true);
      try {
        const params = new URLSearchParams({
          cursor: String(nextCursor),
          count: '100',
        });
        if (matchPattern.trim()) {
          const m = matchPattern.trim();
          params.set('match', m.includes('*') ? m : `*${m}*`);
        }

        const page = await apiClient.get<HashFieldPage>(
          `/api/keys/${encodeURIComponent(keyName)}/hash/fields?${params.toString()}`,
          { connId: activeConnectionId, dropIfStale: true, tag: 'hash-scan' },
        );

        const newPairs = normalizeHashFields(page.fields);
        setEntries((prev) => {
          if (reset) return newPairs;
          const map = new Map(prev);
          for (const [k, v] of newPairs) map.set(k, v);
          return Array.from(map.entries());
        });
        setCursor(page.cursor);
        setHasMore(page.cursor !== 0);
        setTotal(page.total ?? newPairs.length);
      } catch (err) {
        if (!isAbortOrStaleError(err)) {
          toast.error(err instanceof ApiError ? err.detail : 'Failed to scan hash fields');
        }
      } finally {
        setLoading(false);
      }
    },
    [activeConnectionId, keyName],
  );

  useEffect(() => {
    void scanPage(0, true, '');
  }, [scanPage]);

  const openAddField = () => {
    setIsNewField(true);
    setEditingField('');
    setEditingValue('');
    setEditorOpen(true);
  };

  const openEditField = (field: string, value: string) => {
    setIsNewField(false);
    setEditingField(field);
    setEditingValue(value);
    setEditorOpen(true);
  };

  const handleSaveField = async () => {
    if (!activeConnectionId || !editingField.trim()) return;
    setSaving(true);
    try {
      await apiClient.put(
        `/api/keys/${encodeURIComponent(keyName)}/field`,
        { field: editingField, value: editingValue },
        { connId: activeConnectionId, dropIfStale: true },
      );
      setEntries((prev) => {
        const map = new Map(prev);
        map.set(editingField, editingValue);
        return Array.from(map.entries());
      });
      toast.success(`Saved field "${editingField}"`);
      setEditorOpen(false);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.detail : 'Failed to save hash field');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteField = async (field: string) => {
    if (!activeConnectionId) return;
    try {
      await apiClient.delete(
        `/api/keys/${encodeURIComponent(keyName)}/field/${encodeURIComponent(field)}`,
        { connId: activeConnectionId, dropIfStale: true },
      );
      setEntries((prev) => prev.filter(([k]) => k !== field));
      setTotal((t) => Math.max(0, t - 1));
      toast.success(`Deleted field "${field}"`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.detail : 'Failed to delete hash field');
    }
  };

  return (
    <div className="flex flex-col gap-3" data-testid="hash-viewer">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={matchQuery}
            onChange={(e) => setMatchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void scanPage(0, true, matchQuery);
            }}
            placeholder="HSCAN field filter (Enter to scan)..."
            className="h-8 pl-8 text-xs"
          />
        </div>
        <Badge variant="outline" className="font-mono text-[11px]">
          {formatNumber(entries.length)} / {formatNumber(total)} fields
        </Badge>
        {!isReadOnly ? (
          <Button type="button" size="sm" className="h-8 px-2.5 text-xs" onClick={openAddField}>
            <Plus className="size-3.5" />
            <span>Add Field</span>
          </Button>
        ) : null}
      </div>

      <div className="overflow-hidden rounded-md border border-border">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="border-b border-border bg-muted/50 text-[11px] text-muted-foreground">
            <tr>
              <th className="w-1/3 px-3 py-2 font-medium">Field</th>
              <th className="px-3 py-2 font-medium">Value</th>
              <th className="w-24 px-3 py-2 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {entries.map(([field, val]) => (
              <tr key={field} className="border-b border-border/50 hover:bg-accent/30">
                <td className="break-all px-3 py-2 font-mono font-medium text-purple-700 dark:text-purple-300">
                  {field}
                </td>
                <td className="break-all px-3 py-2 font-mono text-foreground">{val}</td>
                <td className="px-3 py-2 text-right">
                  <div className="inline-flex items-center gap-0.5">
                    <CopyButton value={val} label="" className="size-6 px-0" />
                    {!isReadOnly ? (
                      <>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          className="size-6"
                          aria-label={`Edit field ${field}`}
                          onClick={() => openEditField(field, val)}
                        >
                          <Edit2 className="size-3" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          className="size-6 hover:text-destructive"
                          aria-label={`Delete field ${field}`}
                          onClick={() => void handleDeleteField(field)}
                        >
                          <Trash2 className="size-3" />
                        </Button>
                      </>
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {hasMore ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={loading}
          onClick={() => void scanPage(cursor, false, matchQuery)}
        >
          {loading ? <Loader2 className="size-3.5 animate-spin" /> : null}
          <span>Load More Fields (HSCAN)</span>
        </Button>
      ) : null}

      <Dialog open={editorOpen} onOpenChange={setEditorOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {isNewField ? 'Add Hash Field' : `Edit Field: ${editingField}`}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <div className="space-y-1.5">
              <Label htmlFor="hash-field-name">Field Name</Label>
              <Input
                id="hash-field-name"
                value={editingField}
                disabled={!isNewField}
                onChange={(e) => setEditingField(e.target.value)}
                placeholder="field_name"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="hash-field-val">Value</Label>
              <textarea
                id="hash-field-val"
                rows={4}
                value={editingValue}
                onChange={(e) => setEditingValue(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-2.5 py-2 font-mono text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setEditorOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={saving || !editingField.trim()}
              onClick={() => void handleSaveField()}
            >
              {saving ? <Loader2 className="size-3.5 animate-spin" /> : null}
              <span>Save Field</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

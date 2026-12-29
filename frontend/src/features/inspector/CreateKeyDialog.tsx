import { Braces, Loader2, Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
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
import { Switch } from '@/components/ui/switch';
import { useKeysStore } from '@/features/keys/keys-store';
import { ApiError, apiClient } from '@/lib/api-client';
import { useConnectionStore } from '@/stores/connection-store';
import { useUiStore } from '@/stores/ui-store';
import type { KeyDetailPayload } from './KeyInspectorSheet';

type CreatableType = 'string' | 'hash' | 'list' | 'set' | 'zset';

export function CreateKeyDialog() {
  const open = useUiStore((s) => s.keyCreateOpen);
  const duplicateSource = useUiStore((s) => s.keyDuplicateSource);
  const closeKeyCreate = useUiStore((s) => s.closeKeyCreate);
  const setActiveDetailKey = useUiStore((s) => s.setActiveDetailKey);
  const activeConnectionId = useConnectionStore((s) => s.activeConnectionId);
  const resetAndScan = useKeysStore((s) => s.resetAndScan);

  const [keyName, setKeyName] = useState('');
  const [keyType, setKeyType] = useState<CreatableType>('string');
  const [ttl, setTtl] = useState('');
  const [overwrite, setOverwrite] = useState(false);
  const [stringValue, setStringValue] = useState('');
  const [hashFields, setHashFields] = useState<Array<{ field: string; value: string }>>([
    { field: '', value: '' },
  ]);
  const [listItems, setListItems] = useState('');
  const [zsetMembers, setZsetMembers] = useState<Array<{ member: string; score: string }>>([
    { member: '', score: '0' },
  ]);
  const [saving, setSaving] = useState(false);
  const prevConnRef = useRef<string | null>(activeConnectionId);

  // Close dialog cleanly if active connection switches while open
  useEffect(() => {
    if (prevConnRef.current !== activeConnectionId) {
      prevConnRef.current = activeConnectionId;
      if (open) {
        closeKeyCreate();
      }
    }
  }, [activeConnectionId, open, closeKeyCreate]);

  useEffect(() => {
    if (!open) return;
    setOverwrite(false);
    if (!duplicateSource || !activeConnectionId) {
      setKeyName('');
      setKeyType('string');
      setTtl('');
      setStringValue('');
      setHashFields([{ field: '', value: '' }]);
      setListItems('');
      setZsetMembers([{ member: '', score: '0' }]);
      return;
    }

    // Prefill from duplicateSource
    setKeyName(`${duplicateSource}:copy`);
    void (async () => {
      try {
        const res = await apiClient.get<KeyDetailPayload>(
          `/api/keys/detail?key=${encodeURIComponent(duplicateSource)}`,
          { connId: activeConnectionId, dropIfStale: true },
        );
        setTtl(res.ttl > 0 ? String(res.ttl) : '');
        if (['string', 'hash', 'list', 'set', 'zset'].includes(res.type)) {
          const t = res.type as CreatableType;
          setKeyType(t);
          if (t === 'string') {
            setStringValue(
              typeof res.value === 'string' ? res.value : JSON.stringify(res.value ?? ''),
            );
          } else if (t === 'hash') {
            if (Array.isArray(res.fields) && res.fields.length > 0) {
              setHashFields(
                res.fields.map((f) => ({ field: String(f.field), value: String(f.value) })),
              );
            } else if (res.value && typeof res.value === 'object') {
              const pairs = Object.entries(res.value as Record<string, string>).map(
                ([field, value]) => ({
                  field,
                  value: String(value),
                }),
              );
              setHashFields(pairs.length ? pairs : [{ field: '', value: '' }]);
            } else {
              setHashFields([{ field: '', value: '' }]);
            }
          } else if ((t === 'list' || t === 'set') && Array.isArray(res.value)) {
            setListItems(res.value.map((x) => String(x)).join('\n'));
          } else if (t === 'zset' && Array.isArray(res.value)) {
            const members = res.value.map((entry) =>
              Array.isArray(entry)
                ? { member: String(entry[0]), score: String(entry[1]) }
                : {
                    member: String((entry as { member?: unknown }).member ?? ''),
                    score: String((entry as { score?: unknown }).score ?? '0'),
                  },
            );
            setZsetMembers(members.length ? members : [{ member: '', score: '0' }]);
          }
        }
      } catch {
        // Ignore prefill errors
      }
    })();
  }, [open, duplicateSource, activeConnectionId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConnectionId || !keyName.trim()) return;
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        key: keyName.trim(),
        type: keyType,
        overwrite,
      };
      if (ttl.trim() && Number(ttl) > 0) {
        payload.ttl = Number(ttl);
      }

      if (keyType === 'string') {
        payload.value = stringValue;
      } else if (keyType === 'hash') {
        const validFields = hashFields.filter((f) => f.field.trim().length > 0);
        if (validFields.length === 0) {
          toast.error('Hash key requires at least one field with a non-empty name');
          setSaving(false);
          return;
        }
        payload.fields = validFields;
      } else if (keyType === 'list' || keyType === 'set') {
        const validItems = listItems
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean);
        if (validItems.length === 0) {
          toast.error(`${keyType.toUpperCase()} key requires at least one non-empty item`);
          setSaving(false);
          return;
        }
        payload.items = validItems;
      } else if (keyType === 'zset') {
        const validMembers = zsetMembers
          .filter((m) => m.member.trim().length > 0)
          .map((m) => ({ member: m.member, score: Number(m.score) || 0 }));
        if (validMembers.length === 0) {
          toast.error('Sorted Set key requires at least one member');
          setSaving(false);
          return;
        }
        payload.members = validMembers;
      }

      await apiClient.post('/api/keys', payload, {
        connId: activeConnectionId,
        dropIfStale: true,
      });

      toast.success(`Created key "${keyName.trim()}"`);
      closeKeyCreate();
      void resetAndScan();
      setActiveDetailKey(keyName.trim());
    } catch (err) {
      toast.error(err instanceof ApiError ? err.detail : 'Failed to create key');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && closeKeyCreate()}>
      <DialogContent
        className="max-h-[88vh] max-w-lg overflow-y-auto"
        data-testid="create-key-dialog"
      >
        <DialogHeader>
          <DialogTitle>{duplicateSource ? 'Duplicate Redis Key' : 'Create Redis Key'}</DialogTitle>
          <DialogDescription>
            Create a new string, hash, list, set, or sorted set key in the active Redis connection.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="new-key-name">Key Name</Label>
            <Input
              id="new-key-name"
              value={keyName}
              onChange={(e) => setKeyName(e.target.value)}
              placeholder="e.g. user:1001:profile"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="new-key-type">Type</Label>
              <select
                id="new-key-type"
                value={keyType}
                onChange={(e) => setKeyType(e.target.value as CreatableType)}
                className="flex h-8 w-full rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
              >
                <option value="string">String</option>
                <option value="hash">Hash</option>
                <option value="list">List</option>
                <option value="set">Set</option>
                <option value="zset">Sorted Set (ZSet)</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-key-ttl">TTL (seconds, optional)</Label>
              <Input
                id="new-key-ttl"
                type="number"
                min={1}
                value={ttl}
                onChange={(e) => setTtl(e.target.value)}
                placeholder="No expiration"
              />
              <div className="flex flex-wrap gap-1">
                {[
                  { label: 'No TTL', val: '' },
                  { label: '5m', val: '300' },
                  { label: '1h', val: '3600' },
                  { label: '24h', val: '86400' },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setTtl(preset.val)}
                    className={`rounded border px-1.5 py-0.5 font-mono text-[10px] transition-colors cursor-pointer ${
                      ttl === preset.val
                        ? 'border-amber-500/50 bg-amber-500/15 text-amber-800 dark:text-amber-300'
                        : 'border-border bg-muted/40 text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {keyType === 'string' ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="new-key-val">Value</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-6 px-2 text-[11px]"
                  onClick={() => {
                    try {
                      const parsed = JSON.parse(stringValue);
                      setStringValue(JSON.stringify(parsed, null, 2));
                      toast.success('Formatted valid JSON');
                    } catch (err) {
                      toast.error(
                        `Invalid JSON: ${err instanceof Error ? err.message : 'parse error'}`,
                      );
                    }
                  }}
                >
                  <Braces className="size-3" />
                  <span>Format JSON</span>
                </Button>
              </div>
              <textarea
                id="new-key-val"
                rows={5}
                value={stringValue}
                onChange={(e) => setStringValue(e.target.value)}
                placeholder="String or JSON payload..."
                className="w-full rounded-md border border-input bg-background p-2.5 font-mono text-xs text-foreground"
              />
            </div>
          ) : null}

          {keyType === 'hash' ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Hash Fields</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-6 px-2 text-[11px]"
                  onClick={() => setHashFields((prev) => [...prev, { field: '', value: '' }])}
                >
                  <Plus className="size-3" /> Add Row
                </Button>
              </div>
              {hashFields.map((row, idx) => (
                <div key={idx} className="flex items-center gap-1.5">
                  <Input
                    value={row.field}
                    placeholder="field"
                    onChange={(e) =>
                      setHashFields((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, field: e.target.value } : r)),
                      )
                    }
                  />
                  <Input
                    value={row.value}
                    placeholder="value"
                    onChange={(e) =>
                      setHashFields((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, value: e.target.value } : r)),
                      )
                    }
                  />
                  {hashFields.length > 1 ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setHashFields((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <Trash2 className="size-3" />
                    </Button>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}

          {keyType === 'list' || keyType === 'set' ? (
            <div className="space-y-1.5">
              <Label htmlFor="new-key-items">Items (one per line)</Label>
              <textarea
                id="new-key-items"
                rows={5}
                value={listItems}
                onChange={(e) => setListItems(e.target.value)}
                placeholder={'item-1\nitem-2'}
                className="w-full rounded-md border border-input bg-background p-2.5 font-mono text-xs text-foreground"
              />
            </div>
          ) : null}

          {keyType === 'zset' ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Sorted Set Members</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-6 px-2 text-[11px]"
                  onClick={() => setZsetMembers((prev) => [...prev, { member: '', score: '0' }])}
                >
                  <Plus className="size-3" /> Add Member
                </Button>
              </div>
              {zsetMembers.map((row, idx) => (
                <div key={idx} className="flex items-center gap-1.5">
                  <Input
                    value={row.member}
                    placeholder="member"
                    onChange={(e) =>
                      setZsetMembers((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, member: e.target.value } : r)),
                      )
                    }
                  />
                  <Input
                    type="number"
                    className="w-28"
                    value={row.score}
                    placeholder="score"
                    onChange={(e) =>
                      setZsetMembers((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, score: e.target.value } : r)),
                      )
                    }
                  />
                  {zsetMembers.length > 1 ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setZsetMembers((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <Trash2 className="size-3" />
                    </Button>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}

          <div className="flex items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-2">
            <Switch id="new-key-overwrite" checked={overwrite} onCheckedChange={setOverwrite} />
            <Label htmlFor="new-key-overwrite" className="cursor-pointer font-normal">
              Overwrite if key already exists
            </Label>
          </div>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={closeKeyCreate}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving || !keyName.trim()}>
              {saving ? <Loader2 className="size-3.5 animate-spin" /> : null}
              <span>{duplicateSource ? 'Create Duplicate' : 'Create Key'}</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

import { Clock, CopyPlus, Download, Loader2, RefreshCw, Save, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { CopyButton } from '@/components/shared/CopyButton';
import { JsonViewer } from '@/components/shared/JsonViewer';
import { TypeBadge } from '@/components/shared/TypeBadge';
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
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { useKeysStore } from '@/features/keys/keys-store';
import { usePermissions } from '@/hooks/usePermissions';
import { ApiError, apiClient, isAbortOrStaleError } from '@/lib/api-client';
import { formatBytes, formatIdleTime, formatNumber, formatTtl } from '@/lib/format';
import { useConnectionStore } from '@/stores/connection-store';
import { useUiStore } from '@/stores/ui-store';
import { HashViewer } from './HashViewer';
import { StreamViewer } from './StreamViewer';

export interface KeyDetailPayload {
  idle_time_seconds?: number | null;
  slot?: number | null;
  node?: string | null;
  name: string;
  type: string;
  ttl: number;
  encoding?: string | null;
  memory_bytes?: number | null;
  length?: number | null;
  value: unknown;
  fields?: Array<{ field: string; value: string }>;
}

function tryFormatJson(val: string): { formatted: string; isJson: boolean } {
  try {
    const parsed = JSON.parse(val);
    if (parsed !== null && typeof parsed === 'object') {
      return { formatted: JSON.stringify(parsed, null, 2), isJson: true };
    }
  } catch {
    // Not JSON
  }
  return { formatted: val, isJson: false };
}

export function KeyInspectorPanel({ mode = 'sheet' }: { mode?: 'docked' | 'sheet' }) {
  const activeDetailKey = useUiStore((s) => s.activeDetailKey);
  const setActiveDetailKey = useUiStore((s) => s.setActiveDetailKey);
  const openKeyCreate = useUiStore((s) => s.openKeyCreate);
  const activeConnectionId = useConnectionStore((s) => s.activeConnectionId);
  const deleteSingleKey = useKeysStore((s) => s.deleteSingleKey);
  const updateKeysTtlSurgically = useKeysStore((s) => s.updateKeysTtlSurgically);
  const { isReadOnly } = usePermissions();

  const [detail, setDetail] = useState<KeyDetailPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [ttlInput, setTtlInput] = useState('');
  const [savingTtl, setSavingTtl] = useState(false);
  const [prettyJson, setPrettyJson] = useState(true);
  const [editingString, setEditingString] = useState(false);
  const [stringDraft, setStringDraft] = useState('');
  const [loadedAtMs, setLoadedAtMs] = useState<number>(Date.now());
  const [savingString, setSavingString] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!activeDetailKey || !activeConnectionId) return;
    setLoading(true);
    try {
      const res = await apiClient.get<KeyDetailPayload>(
        `/api/keys/detail?key=${encodeURIComponent(activeDetailKey)}`,
        { connId: activeConnectionId, dropIfStale: true, tag: 'key-detail' },
      );
      setDetail(res);
      setLoadedAtMs(Date.now());
      setTtlInput(res.ttl > 0 ? String(res.ttl) : '');
      if (res.type === 'string') {
        const rawStr = typeof res.value === 'string' ? res.value : JSON.stringify(res.value ?? '');
        setStringDraft(rawStr);
        setEditingString(false);
      }
    } catch (err) {
      if (!isAbortOrStaleError(err)) {
        toast.error(err instanceof ApiError ? err.detail : 'Failed to load key detail');
        setDetail(null);
      }
    } finally {
      setLoading(false);
    }
  }, [activeDetailKey, activeConnectionId]);

  useEffect(() => {
    setConfirmDeleteOpen(false);
    if (activeDetailKey) {
      void loadDetail();
    } else {
      setDetail(null);
    }
  }, [activeDetailKey, loadDetail]);

  const handleSaveTtl = async (seconds: number) => {
    if (!activeDetailKey || !activeConnectionId) return;
    setSavingTtl(true);
    try {
      await apiClient.put(
        `/api/keys/${encodeURIComponent(activeDetailKey)}/ttl`,
        { seconds },
        { connId: activeConnectionId, dropIfStale: true },
      );
      updateKeysTtlSurgically([activeDetailKey], seconds);
      setDetail((d) => (d ? { ...d, ttl: seconds } : d));
      setTtlInput(seconds > 0 ? String(seconds) : '');
      toast.success(seconds === -1 ? 'Key persisted (no TTL)' : `TTL updated to ${seconds}s`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.detail : 'Failed to update TTL');
    } finally {
      setSavingTtl(false);
    }
  };

  const handleSaveString = async () => {
    if (!activeDetailKey || !activeConnectionId || !detail) return;
    setSavingString(true);
    try {
      let remainingTtl: number | undefined;
      if (detail.ttl > 0) {
        const elapsedSec = Math.floor((Date.now() - loadedAtMs) / 1000);
        remainingTtl = Math.max(1, detail.ttl - elapsedSec);
      }
      await apiClient.post(
        '/api/keys',
        {
          key: activeDetailKey,
          type: 'string',
          value: stringDraft,
          ttl: remainingTtl,
          overwrite: true,
        },
        { connId: activeConnectionId, dropIfStale: true },
      );
      setDetail((d) => (d ? { ...d, value: stringDraft, ttl: remainingTtl ?? d.ttl } : d));
      setLoadedAtMs(Date.now());
      toast.success('Updated string value');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.detail : 'Failed to update key value');
    } finally {
      setSavingString(false);
    }
  };

  const handleDownload = async () => {
    if (!activeDetailKey || !activeConnectionId) return;
    setDownloading(true);
    try {
      const { blob, filename } = await apiClient.download(
        `/api/keys/${encodeURIComponent(activeDetailKey)}/download`,
        { connId: activeConnectionId },
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename ?? `${activeDetailKey}.txt`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success(`Downloaded ${a.download}`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.detail : 'Failed to download key value');
    } finally {
      setDownloading(false);
    }
  };

  const renderValue = () => {
    if (!detail) return null;
    const keyType = detail.type;

    if (keyType === 'stream') {
      return <StreamViewer value={detail.value} />;
    }

    if (keyType === 'hash') {
      return (
        <HashViewer
          keyName={detail.name}
          initialValue={
            detail.value && typeof detail.value === 'object'
              ? (detail.value as Record<string, string>)
              : null
          }
          totalFields={detail.length}
        />
      );
    }

    if (keyType === 'string') {
      const { formatted, isJson } = tryFormatJson(stringDraft);
      const displayVal = prettyJson && isJson ? formatted : stringDraft;
      const showHighlightedJson = isJson && prettyJson && !editingString;
      return (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              {isJson ? (
                <Button
                  type="button"
                  variant={prettyJson ? 'secondary' : 'outline'}
                  size="sm"
                  className="h-6 px-2 text-[11px]"
                  onClick={() => {
                    setPrettyJson((v) => !v);
                    setEditingString(false);
                  }}
                >
                  {prettyJson ? 'Pretty JSON' : 'Raw'}
                </Button>
              ) : null}
              {isJson && !isReadOnly ? (
                <Button
                  type="button"
                  variant={editingString ? 'secondary' : 'outline'}
                  size="sm"
                  className="h-6 px-2 text-[11px]"
                  onClick={() => setEditingString((v) => !v)}
                >
                  {editingString ? 'Preview' : 'Edit'}
                </Button>
              ) : null}
              <CopyButton value={displayVal} label="Copy Value" />
            </div>
            {!isReadOnly && (!isJson || editingString) ? (
              <Button
                type="button"
                size="sm"
                className="h-7 px-2.5 text-xs"
                disabled={savingString}
                onClick={() => void handleSaveString()}
              >
                {savingString ? (
                  <Loader2 className="size-3 animate-spin" />
                ) : (
                  <Save className="size-3" />
                )}
                <span>Save Value</span>
              </Button>
            ) : null}
          </div>
          {showHighlightedJson ? (
            <JsonViewer value={formatted} />
          ) : (
            <textarea
              value={displayVal}
              readOnly={isReadOnly}
              onChange={(e) => {
                setPrettyJson(false);
                setStringDraft(e.target.value);
              }}
              rows={16}
              className="w-full rounded-md border border-input bg-background/80 p-3 font-mono text-xs leading-relaxed text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              data-testid="inspector-string-editor"
            />
          )}
        </div>
      );
    }

    if (keyType === 'list' || keyType === 'set') {
      const items = Array.isArray(detail.value) ? detail.value : [];
      return (
        <div className="overflow-hidden rounded-md border border-border">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="border-b border-border bg-muted/50 text-[11px] text-muted-foreground">
              <tr>
                <th className="w-16 px-3 py-2 font-medium">#</th>
                <th className="px-3 py-2 font-medium">Value</th>
                <th className="w-14 px-3 py-2 text-right font-medium">Copy</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, idx) => {
                const strVal = typeof item === 'string' ? item : JSON.stringify(item);
                return (
                  <tr key={`${idx}-${strVal.slice(0, 24)}`} className="border-b border-border/50">
                    <td className="px-3 py-2 font-mono text-muted-foreground">{idx}</td>
                    <td className="break-all px-3 py-2 font-mono text-foreground">{strVal}</td>
                    <td className="px-3 py-2 text-right">
                      <CopyButton value={strVal} label="" className="size-6 px-0" />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      );
    }

    if (keyType === 'zset') {
      const items = Array.isArray(detail.value) ? detail.value : [];
      return (
        <div className="overflow-hidden rounded-md border border-border">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="border-b border-border bg-muted/50 text-[11px] text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Member</th>
                <th className="w-28 px-3 py-2 text-right font-medium">Score</th>
              </tr>
            </thead>
            <tbody>
              {items.map((entry, idx) => {
                const member = Array.isArray(entry)
                  ? String(entry[0])
                  : String((entry as { member?: unknown }).member ?? '');
                const score = Array.isArray(entry)
                  ? String(entry[1])
                  : String((entry as { score?: unknown }).score ?? '');
                return (
                  <tr key={`${idx}-${member.slice(0, 24)}`} className="border-b border-border/50">
                    <td className="break-all px-3 py-2 font-mono text-foreground">{member}</td>
                    <td className="px-3 py-2 text-right font-mono text-amber-700 dark:text-amber-300">
                      {score}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      );
    }

    // ReJSON-RL or fallback JSON view
    const pretty =
      typeof detail.value === 'string'
        ? tryFormatJson(detail.value).formatted
        : JSON.stringify(detail.value, null, 2);

    return (
      <div className="space-y-2">
        <CopyButton value={pretty} label="Copy JSON" />
        <JsonViewer value={pretty} />
      </div>
    );
  };

  const inspectorBody = (
    <>
      {mode === 'docked' ? (
        <div className="flex shrink-0 flex-col gap-1 border-b border-border px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <h2
                className="truncate font-mono text-sm font-semibold text-foreground"
                title={activeDetailKey ?? ''}
              >
                {activeDetailKey}
              </h2>
              {activeDetailKey ? (
                <CopyButton value={activeDetailKey} label="" className="size-6 shrink-0 px-0" />
              ) : null}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="size-6 shrink-0 text-muted-foreground hover:text-foreground"
              aria-label="Close inspector"
              onClick={() => setActiveDetailKey(null)}
              data-testid="inspector-close-btn"
            >
              <X className="size-3.5" />
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground">
            {detail ? (
              <>
                <TypeBadge type={detail.type} />
                <span className="font-mono text-[11px] tabular-nums">
                  TTL: {formatTtl(detail.ttl)}
                </span>
                {detail.memory_bytes !== null && detail.memory_bytes !== undefined ? (
                  <>
                    <span className="text-border">·</span>
                    <span className="font-mono text-[11px] tabular-nums">
                      Mem: {formatBytes(detail.memory_bytes)}
                    </span>
                  </>
                ) : null}
                {detail.length !== null && detail.length !== undefined ? (
                  <>
                    <span className="text-border">·</span>
                    <span className="font-mono text-[11px] tabular-nums">
                      Len: {formatNumber(detail.length)}
                    </span>
                  </>
                ) : null}
                {detail.idle_time_seconds !== null && detail.idle_time_seconds !== undefined ? (
                  <>
                    <span className="text-border">·</span>
                    <span
                      className="font-mono text-[11px] tabular-nums text-muted-foreground"
                      title="Time since last access (OBJECT IDLETIME)"
                    >
                      Idle: {formatIdleTime(detail.idle_time_seconds)}
                    </span>
                  </>
                ) : null}
                {detail.encoding ? (
                  <span className="rounded border border-border bg-muted/60 px-1.5 py-0 font-mono text-[10px] text-muted-foreground">
                    {detail.encoding}
                  </span>
                ) : null}
                {detail.slot !== null && detail.slot !== undefined ? (
                  <span
                    className="rounded border border-purple-500/30 bg-purple-500/10 px-1.5 py-0 font-mono text-[10px] font-medium text-purple-700 dark:text-purple-300"
                    title={`Cluster hash slot ${detail.slot} of 16384`}
                  >
                    #{detail.slot}
                  </span>
                ) : null}
                {detail.node ? (
                  <span
                    className="rounded border border-sky-500/30 bg-sky-500/10 px-1.5 py-0 font-mono text-[10px] text-sky-700 dark:text-sky-300"
                    title="Owning cluster node"
                  >
                    {detail.node}
                  </span>
                ) : null}
              </>
            ) : (
              <span className="text-xs">Loading metadata…</span>
            )}
          </div>
        </div>
      ) : (
        <SheetHeader>
          <div className="flex items-center gap-2">
            <SheetTitle title={activeDetailKey ?? ''}>{activeDetailKey}</SheetTitle>
            {activeDetailKey ? (
              <CopyButton value={activeDetailKey} label="" className="size-6 px-0" />
            ) : null}
          </div>
          <SheetDescription className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1">
            {detail ? (
              <>
                <TypeBadge type={detail.type} />
                <span className="font-mono text-[11px] tabular-nums">
                  TTL: {formatTtl(detail.ttl)}
                </span>
                {detail.memory_bytes !== null && detail.memory_bytes !== undefined ? (
                  <>
                    <span className="text-border">·</span>
                    <span className="font-mono text-[11px] tabular-nums">
                      Mem: {formatBytes(detail.memory_bytes)}
                    </span>
                  </>
                ) : null}
                {detail.length !== null && detail.length !== undefined ? (
                  <>
                    <span className="text-border">·</span>
                    <span className="font-mono text-[11px] tabular-nums">
                      Len: {formatNumber(detail.length)}
                    </span>
                  </>
                ) : null}
                {detail.idle_time_seconds !== null && detail.idle_time_seconds !== undefined ? (
                  <>
                    <span className="text-border">·</span>
                    <span
                      className="font-mono text-[11px] tabular-nums text-muted-foreground"
                      title="Time since last access (OBJECT IDLETIME)"
                    >
                      Idle: {formatIdleTime(detail.idle_time_seconds)}
                    </span>
                  </>
                ) : null}
                {detail.encoding ? (
                  <span className="rounded border border-border bg-muted/60 px-1.5 py-0 font-mono text-[10px] text-muted-foreground">
                    {detail.encoding}
                  </span>
                ) : null}
                {detail.slot !== null && detail.slot !== undefined ? (
                  <span
                    className="rounded border border-purple-500/30 bg-purple-500/10 px-1.5 py-0 font-mono text-[10px] font-medium text-purple-700 dark:text-purple-300"
                    title={`Cluster hash slot ${detail.slot} of 16384`}
                  >
                    #{detail.slot}
                  </span>
                ) : null}
                {detail.node ? (
                  <span
                    className="rounded border border-sky-500/30 bg-sky-500/10 px-1.5 py-0 font-mono text-[10px] text-sky-700 dark:text-sky-300"
                    title="Owning cluster node"
                  >
                    {detail.node}
                  </span>
                ) : null}
              </>
            ) : (
              <span>Loading metadata…</span>
            )}
          </SheetDescription>
        </SheetHeader>
      )}

      {/* Action & TTL bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/25 px-4 py-2 text-xs">
        <div className="flex items-center gap-1.5">
          <Clock className="size-3.5 text-muted-foreground" />
          <Input
            type="number"
            min={1}
            disabled={isReadOnly || savingTtl}
            value={ttlInput}
            onChange={(e) => setTtlInput(e.target.value)}
            placeholder="TTL (s)"
            className="h-7 w-20 text-xs tabular-nums"
          />
          {!isReadOnly ? (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 px-2 text-[11px]"
                disabled={savingTtl || !ttlInput || Number(ttlInput) <= 0}
                onClick={() => void handleSaveTtl(Number(ttlInput))}
              >
                Set
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-[11px]"
                disabled={savingTtl || detail?.ttl === -1}
                onClick={() => void handleSaveTtl(-1)}
              >
                Persist
              </Button>
            </>
          ) : null}
        </div>

        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 px-2 text-[11px]"
            onClick={() => void loadDetail()}
            disabled={loading}
            title="Refresh key value"
          >
            <RefreshCw className={`size-3 ${loading ? 'animate-spin' : ''}`} />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 px-2 text-[11px]"
            disabled={downloading}
            onClick={() => void handleDownload()}
            title="Download value"
          >
            <Download className="size-3" />
          </Button>
          {!isReadOnly && activeDetailKey ? (
            <>
              {detail?.type?.toLowerCase() !== 'stream' ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 px-2 text-[11px]"
                  onClick={() => openKeyCreate(activeDetailKey)}
                  title="Duplicate key"
                >
                  <CopyPlus className="size-3" />
                  <span className="hidden 2xl:inline">Duplicate</span>
                </Button>
              ) : null}
              <Button
                type="button"
                variant="destructive"
                size="sm"
                className="h-7 px-2 text-[11px]"
                onClick={() => setConfirmDeleteOpen(true)}
                data-testid="inspector-delete-btn"
                title="Delete key"
              >
                <Trash2 className="size-3" />
              </Button>
            </>
          ) : null}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {loading && !detail ? (
          <div className="flex items-center justify-center py-16 text-xs text-muted-foreground">
            <Loader2 className="mr-2 size-4 animate-spin text-primary" />
            Loading key value...
          </div>
        ) : (
          renderValue()
        )}
      </div>
    </>
  );

  return (
    <>
      {mode === 'docked' ? (
        <aside className="flex h-full min-w-0 flex-col bg-card" data-testid="key-inspector-sheet">
          {inspectorBody}
        </aside>
      ) : (
        <Sheet open={Boolean(activeDetailKey)} onOpenChange={(o) => !o && setActiveDetailKey(null)}>
          <SheetContent data-testid="key-inspector-sheet">{inspectorBody}</SheetContent>
        </Sheet>
      )}

      <AlertDialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Redis key?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently unlink{' '}
              <code className="rounded bg-muted px-1 py-0.5 font-mono text-foreground">
                {activeDetailKey}
              </code>
              .
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (activeDetailKey) {
                  void (async () => {
                    const ok = await deleteSingleKey(activeDetailKey);
                    if (ok) {
                      setConfirmDeleteOpen(false);
                      setActiveDetailKey(null);
                    }
                  })();
                }
              }}
            >
              Delete Key
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export function KeyInspectorSheet() {
  return <KeyInspectorPanel mode="sheet" />;
}

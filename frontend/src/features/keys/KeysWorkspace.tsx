import { KeyRound } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EmptyState } from '@/components/shared/EmptyState';
import { KeyInspectorPanel } from '@/features/inspector/KeyInspectorSheet';
import { buildKeyMatcher } from '@/lib/matchers';
import { cn } from '@/lib/utils';
import { useConnectionStore } from '@/stores/connection-store';
import { useUiStore } from '@/stores/ui-store';
import { BulkDeleteDialog } from './BulkDeleteDialog';
import { ExportKeysDialog } from './ExportKeysDialog';
import { KeysTable } from './KeysTable';
import { KeysToolbar } from './KeysToolbar';
import { KeysTree } from './KeysTree';
import { useKeysStore } from './keys-store';
import { NamespaceHygieneDialog } from './NamespaceHygieneDialog';
import { SelectionActionBar } from './SelectionActionBar';

const INSPECTOR_WIDTH_KEY = 'kvlens_inspector_width';
const MIN_INSPECTOR_WIDTH = 380;
const DEFAULT_INSPECTOR_WIDTH = 560;

function loadInspectorWidth(): number {
  try {
    const raw = localStorage.getItem(INSPECTOR_WIDTH_KEY);
    if (raw) {
      const n = Number(raw);
      if (Number.isFinite(n) && n >= MIN_INSPECTOR_WIDTH && n <= 1200) return n;
    }
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_INSPECTOR_WIDTH;
}

export default function KeysWorkspace() {
  const activeConnectionId = useConnectionStore((s) => s.activeConnectionId);
  const activeDetailKey = useUiStore((s) => s.activeDetailKey);
  const setActiveDetailKey = useUiStore((s) => s.setActiveDetailKey);

  const keys = useKeysStore((s) => s.keys);
  const searchQuery = useKeysStore((s) => s.searchQuery);
  const searchScope = useKeysStore((s) => s.searchScope);
  const ttlFilter = useKeysStore((s) => s.ttlFilter);
  const viewMode = useKeysStore((s) => s.viewMode);
  const sortBy = useKeysStore((s) => s.sortBy);
  const sortDir = useKeysStore((s) => s.sortDir);
  const autoRefresh = useKeysStore((s) => s.autoRefresh);
  const autoRefreshIntervalSec = useKeysStore((s) => s.autoRefreshIntervalSec);
  const resetAndScan = useKeysStore((s) => s.resetAndScan);

  const [namespacesOpen, setNamespacesOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [inspectorWidth, setInspectorWidth] = useState<number>(loadInspectorWidth);
  const [resizingInspector, setResizingInspector] = useState(false);
  const dragStartRef = useRef<{ x: number; w: number } | null>(null);

  const startInspectorResize = useCallback(
    (e: React.MouseEvent<HTMLHRElement>) => {
      e.preventDefault();
      dragStartRef.current = { x: e.clientX, w: inspectorWidth };
      setResizingInspector(true);
    },
    [inspectorWidth],
  );

  useEffect(() => {
    if (!resizingInspector) return;
    const onMove = (e: MouseEvent) => {
      const start = dragStartRef.current;
      if (!start) return;
      const maxW = Math.min(1100, Math.round(window.innerWidth * 0.72));
      const next = Math.min(maxW, Math.max(MIN_INSPECTOR_WIDTH, start.w + (start.x - e.clientX)));
      setInspectorWidth(next);
    };
    const onUp = () => {
      setResizingInspector(false);
      dragStartRef.current = null;
      try {
        localStorage.setItem(INSPECTOR_WIDTH_KEY, String(inspectorWidth));
      } catch {
        // Ignore storage errors
      }
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [resizingInspector, inspectorWidth]);

  // Trigger initial scan if we landed on Keys with an active connection and empty keys
  useEffect(() => {
    if (
      activeConnectionId &&
      useKeysStore.getState().keys.length === 0 &&
      !useKeysStore.getState().scanning
    ) {
      void resetAndScan();
    }
  }, [activeConnectionId, resetAndScan]);

  // Optional configurable auto-refresh
  useEffect(() => {
    if (!autoRefresh || !activeConnectionId) return;
    const id = window.setInterval(() => {
      if (!useKeysStore.getState().scanning) {
        void resetAndScan();
      }
    }, autoRefreshIntervalSec * 1000);
    return () => window.clearInterval(id);
  }, [autoRefresh, autoRefreshIntervalSec, activeConnectionId, resetAndScan]);

  const visibleKeys = useMemo(() => {
    const matcher =
      searchScope === 'local' && searchQuery.trim() ? buildKeyMatcher(searchQuery) : null;

    const filtered = keys.filter((k) => {
      if (ttlFilter === 'expiring' && k.ttl < 0) return false;
      if (ttlFilter === 'persistent' && k.ttl !== -1) return false;
      if (matcher && !matcher(k.name)) return false;
      return true;
    });

    const mult = sortDir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name) * mult;
      if (sortBy === 'type') return a.type.localeCompare(b.type) * mult;
      return (a.ttl - b.ttl) * mult;
    });
  }, [keys, searchQuery, searchScope, ttlFilter, sortBy, sortDir]);

  // ArrowUp / ArrowDown navigation through visible keys + Escape to close docked inspector
  useEffect(() => {
    if (!activeConnectionId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === 'Escape' && activeDetailKey) {
        // Let Radix dialogs or expanded fullscreen inspector handle Escape first
        if (
          document.querySelector(
            '[role="dialog"], [role="alertdialog"], [data-inspector-expanded="true"]',
          )
        ) {
          return;
        }
        e.preventDefault();
        setActiveDetailKey(null);
        return;
      }

      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && visibleKeys.length > 0) {
        if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
        e.preventDefault();
        const currentIdx = activeDetailKey
          ? visibleKeys.findIndex((k) => k.name === activeDetailKey)
          : -1;
        const nextIdx =
          e.key === 'ArrowDown'
            ? Math.min(visibleKeys.length - 1, currentIdx + 1)
            : Math.max(0, currentIdx <= 0 ? 0 : currentIdx - 1);
        const nextKey = visibleKeys[nextIdx]?.name;
        if (nextKey && nextKey !== activeDetailKey) {
          setActiveDetailKey(nextKey);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeConnectionId, activeDetailKey, setActiveDetailKey, visibleKeys]);

  if (!activeConnectionId) {
    return (
      <div className="flex flex-1 items-center justify-center p-6" data-testid="workspace-keys">
        <EmptyState
          icon={KeyRound}
          title="Select a Redis Connection"
          description="Connect to a standalone, cluster, or sentinel instance from the sidebar to browse keys."
        />
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden" data-testid="workspace-keys">
      <KeysToolbar
        visibleCount={visibleKeys.length}
        onOpenNamespaces={() => setNamespacesOpen(true)}
        onOpenExport={() => setExportOpen(true)}
        onOpenBulkDelete={() => setBulkDeleteOpen(true)}
      />

      {/* Master-Detail Split Pane */}
      <div className="flex min-h-0 flex-1 flex-row overflow-hidden">
        {/* Left: Keys Table / Tree */}
        <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
          {viewMode === 'table' ? (
            <KeysTable visibleKeys={visibleKeys} />
          ) : (
            <KeysTree visibleKeys={visibleKeys} />
          )}
          <SelectionActionBar />
        </div>

        {/* Right: Docked Resizable Inspector Pane (zero blurred backdrop) */}
        {activeDetailKey ? (
          <div
            style={{ width: `${inspectorWidth}px` }}
            className="relative min-w-[360px] max-w-[72vw] shrink-0 overflow-hidden border-l border-border"
          >
            <hr
              aria-orientation="vertical"
              aria-label="Resize key inspector"
              onMouseDown={startInspectorResize}
              title="Drag to resize inspector"
              className={cn(
                'absolute top-0 left-0 z-30 h-full w-1.5 -translate-x-1/2 cursor-col-resize border-0 bg-transparent transition-colors',
                resizingInspector ? 'bg-primary/60' : 'hover:bg-primary/40',
              )}
              data-testid="inspector-resize-handle"
            />
            <KeyInspectorPanel mode="docked" />
          </div>
        ) : null}
      </div>

      <NamespaceHygieneDialog open={namespacesOpen} onOpenChange={setNamespacesOpen} />
      <ExportKeysDialog open={exportOpen} onOpenChange={setExportOpen} />
      <BulkDeleteDialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen} />
    </div>
  );
}

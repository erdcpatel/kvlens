import { toast } from 'sonner';
import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import { ApiError, apiClient, isAbortOrStaleError } from '@/lib/api-client';
import type { components } from '@/lib/api-types';
import { abortByTag } from '@/lib/connection-lifecycle';
import { useConnectionStore } from '@/stores/connection-store';

export type KeyItem = components['schemas']['KeyItem'];
export type KeyListResponse = components['schemas']['KeyListResponse'];
export type BatchTTLResponse = components['schemas']['BatchTTLResponse'];
export type BatchUnlinkResponse = components['schemas']['BatchUnlinkResponse'];
export type BulkDeleteDryRunResponse = components['schemas']['BulkDeleteDryRunResponse'];
export type BulkDeleteExecuteResponse = components['schemas']['BulkDeleteExecuteResponse'];

export type SearchScope = 'local' | 'remote';
export type ViewMode = 'table' | 'tree';
export type TtlFilter = 'all' | 'expiring' | 'persistent';
export type SortField = 'name' | 'type' | 'ttl';
export type SortDir = 'asc' | 'desc';

export interface SavedView {
  id: string;
  label: string;
  searchQuery: string;
  pattern: string;
  typeFilter: string;
  ttlFilter: TtlFilter;
  viewMode: ViewMode;
}

export const MEMORY_CEILING_KEYS = 100_000;
export const AUTO_TREE_THRESHOLD = 50;
export const DEFAULT_DELIMITERS = [':', '/', '.'];
export const STANDARD_DELIMITERS = [':', '/', '.', '-', '_'];
export const AUTO_REFRESH_INTERVALS = [5, 10, 30, 60] as const;

function storageKeyDelimiters(connId: string | null): string {
  return `redis_insight_tree_delimiters_${connId ?? 'default'}`;
}

function storageKeySavedViews(connId: string | null): string {
  return `redis_insight_saved_views_${connId ?? 'default'}`;
}

function loadDelimiters(connId: string | null): string[] {
  try {
    const raw = localStorage.getItem(storageKeyDelimiters(connId));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.filter((d): d is string => typeof d === 'string' && d.length > 0);
      }
    }
  } catch {
    // Fallback to defaults
  }
  return [...DEFAULT_DELIMITERS];
}

function persistDelimiters(connId: string | null, delimiters: string[]): void {
  try {
    localStorage.setItem(storageKeyDelimiters(connId), JSON.stringify(delimiters));
  } catch {
    // Ignore storage quota errors
  }
}

function loadSavedViews(connId: string | null): SavedView[] {
  try {
    const raw = localStorage.getItem(storageKeySavedViews(connId));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as SavedView[];
    }
  } catch {
    // Ignore
  }
  return [];
}

function persistSavedViews(connId: string | null, views: SavedView[]): void {
  try {
    localStorage.setItem(storageKeySavedViews(connId), JSON.stringify(views));
  } catch {
    // Ignore
  }
}

interface KeysState {
  keys: KeyItem[];
  loadedKeyNames: Set<string>;
  cursor: string;
  hasMore: boolean;
  totalEstimate: number | null;
  scanning: boolean;
  initialLoading: boolean;
  memoryLimitHit: boolean;
  memoryCeiling: number;
  pattern: string;
  searchQuery: string;
  searchScope: SearchScope;
  typeFilter: string;
  ttlFilter: TtlFilter;
  batchSize: number;
  viewMode: ViewMode;
  viewModePinned: boolean;
  autoRefresh: boolean;
  autoRefreshIntervalSec: number;
  delimiters: string[];
  selectedKeys: Set<string>;
  lastSelectedIndex: number | null;
  savedViews: SavedView[];
  sortBy: SortField;
  sortDir: SortDir;

  resetForConnection: (connId: string | null) => void;
  resetAndScan: () => Promise<void>;
  loadMore: () => Promise<void>;
  cancelScan: () => void;
  triggerRemoteScan: (pattern: string) => Promise<void>;

  setSearchQuery: (q: string) => void;
  setSearchScope: (scope: SearchScope) => void;
  setPattern: (pattern: string) => void;
  setTypeFilter: (type: string) => void;
  setTtlFilter: (ttl: TtlFilter) => void;
  setBatchSize: (size: number) => void;
  setViewMode: (mode: ViewMode) => void;
  setAutoRefresh: (enabled: boolean) => void;
  setAutoRefreshIntervalSec: (seconds: number) => void;
  raiseMemoryCeiling: (step?: number) => void;
  toggleSort: (field: SortField) => void;

  addDelimiter: (d: string) => void;
  removeDelimiter: (d: string) => void;
  toggleDelimiter: (d: string) => void;

  toggleSelectKey: (
    keyName: string,
    index: number,
    shiftKey: boolean,
    visibleKeyNames: string[],
  ) => void;
  selectAllVisible: (visibleKeyNames: string[]) => void;
  clearSelection: () => void;

  removeKeysSurgically: (keyNames: string[]) => void;
  updateKeysTtlSurgically: (keyNames: string[], seconds: number) => void;
  deleteSingleKey: (keyName: string) => Promise<boolean>;

  saveCurrentView: (label: string) => void;
  applySavedView: (view: SavedView) => void;
  deleteSavedView: (id: string) => void;

  _resetForTests: () => void;
}

const INITIAL_STATE = {
  keys: [] as KeyItem[],
  loadedKeyNames: new Set<string>(),
  cursor: '0',
  hasMore: false,
  totalEstimate: null as number | null,
  scanning: false,
  initialLoading: false,
  memoryLimitHit: false,
  memoryCeiling: MEMORY_CEILING_KEYS,
  pattern: '*',
  searchQuery: '',
  searchScope: 'local' as SearchScope,
  typeFilter: 'all',
  ttlFilter: 'all' as TtlFilter,
  batchSize: 100,
  viewMode: 'table' as ViewMode,
  viewModePinned: false,
  autoRefresh: false,
  autoRefreshIntervalSec: 10,
  delimiters: [...DEFAULT_DELIMITERS],
  selectedKeys: new Set<string>(),
  lastSelectedIndex: null as number | null,
  savedViews: [] as SavedView[],
  sortBy: 'name' as SortField,
  sortDir: 'asc' as SortDir,
};

export const useKeysStore = create<KeysState>()(
  subscribeWithSelector((set, get) => ({
    ...INITIAL_STATE,

    resetForConnection: (connId) => {
      abortByTag('keys-scan');
      set({
        keys: [],
        loadedKeyNames: new Set(),
        cursor: '0',
        hasMore: false,
        totalEstimate: null,
        scanning: false,
        initialLoading: false,
        memoryLimitHit: false,
        pattern: '*',
        searchQuery: '',
        viewModePinned: false,
        selectedKeys: new Set(),
        lastSelectedIndex: null,
        delimiters: loadDelimiters(connId),
        savedViews: loadSavedViews(connId),
      });
    },

    resetAndScan: async () => {
      const connId = useConnectionStore.getState().activeConnectionId;
      if (!connId) return;

      abortByTag('keys-scan');
      set({
        keys: [],
        loadedKeyNames: new Set(),
        cursor: '0',
        hasMore: false,
        memoryLimitHit: false,
        selectedKeys: new Set(),
        lastSelectedIndex: null,
        initialLoading: true,
      });

      await get().loadMore();
    },

    loadMore: async () => {
      const connId = useConnectionStore.getState().activeConnectionId;
      if (!connId) {
        set({ initialLoading: false, scanning: false });
        return;
      }

      const state = get();
      if (state.keys.length >= state.memoryCeiling) {
        set({ memoryLimitHit: true, scanning: false, initialLoading: false });
        return;
      }

      set({ scanning: true });
      try {
        const params = new URLSearchParams({
          pattern: state.pattern || '*',
          cursor: state.cursor || '0',
          count: String(state.batchSize),
        });
        if (state.typeFilter && state.typeFilter !== 'all') {
          params.set('type', state.typeFilter);
        }

        const res = await apiClient.get<KeyListResponse>(`/api/keys?${params.toString()}`, {
          connId,
          dropIfStale: true,
          tag: 'keys-scan',
        });

        const current = get();
        const nextSet = new Set(current.loadedKeyNames);
        const merged = [...current.keys];

        for (const item of res.keys) {
          if (merged.length >= current.memoryCeiling) break;
          if (!nextSet.has(item.name)) {
            nextSet.add(item.name);
            merged.push(item);
          }
        }

        const hitCeiling = merged.length >= current.memoryCeiling;
        const nextCursor = String(res.cursor ?? '0');
        const hasMore = !hitCeiling && nextCursor !== '0' && nextCursor !== '{}';
        const nextViewMode = current.viewModePinned
          ? current.viewMode
          : merged.length > AUTO_TREE_THRESHOLD
            ? 'tree'
            : 'table';

        set({
          keys: merged,
          loadedKeyNames: nextSet,
          cursor: nextCursor,
          hasMore,
          totalEstimate: res.total_in_db ?? current.totalEstimate,
          viewMode: nextViewMode,
          scanning: false,
          initialLoading: false,
          memoryLimitHit: hitCeiling,
        });
      } catch (err) {
        set({ scanning: false, initialLoading: false });
        if (!isAbortOrStaleError(err)) {
          toast.error(err instanceof ApiError ? err.detail : 'Failed to scan keys');
        }
      }
    },

    cancelScan: () => {
      abortByTag('keys-scan');
      set({ scanning: false, initialLoading: false });
    },

    triggerRemoteScan: async (rawQuery: string) => {
      const trimmed = rawQuery.trim();
      const pattern =
        !trimmed || trimmed === '*'
          ? '*'
          : trimmed.includes('*') || trimmed.includes('?')
            ? trimmed
            : `*${trimmed}*`;
      set({ pattern, searchScope: 'remote' });
      await get().resetAndScan();
    },

    setSearchQuery: (q) => set({ searchQuery: q }),
    setSearchScope: (scope) => set({ searchScope: scope }),
    setPattern: (pattern) => set({ pattern }),

    setTypeFilter: (type) => {
      set({ typeFilter: type });
      void get().resetAndScan();
    },

    setTtlFilter: (ttl) => set({ ttlFilter: ttl }),
    setBatchSize: (size) => set({ batchSize: size }),
    setViewMode: (mode) => set({ viewMode: mode, viewModePinned: true }),
    setAutoRefresh: (enabled) => set({ autoRefresh: enabled }),
    setAutoRefreshIntervalSec: (seconds) => set({ autoRefreshIntervalSec: seconds }),
    raiseMemoryCeiling: (step = MEMORY_CEILING_KEYS) =>
      set((s) => ({
        memoryCeiling: s.memoryCeiling + step,
        memoryLimitHit: false,
      })),

    toggleSort: (field) =>
      set((s) => ({
        sortBy: field,
        sortDir: s.sortBy === field && s.sortDir === 'asc' ? 'desc' : 'asc',
        lastSelectedIndex: null,
      })),

    addDelimiter: (d) => {
      const cleaned = d.trim();
      if (!cleaned) return;
      const connId = useConnectionStore.getState().activeConnectionId;
      const current = get().delimiters;
      if (current.includes(cleaned)) return;
      const next = [...current, cleaned];
      persistDelimiters(connId, next);
      set({ delimiters: next });
    },

    removeDelimiter: (d) => {
      const connId = useConnectionStore.getState().activeConnectionId;
      const next = get().delimiters.filter((x) => x !== d);
      const safe = next.length > 0 ? next : [':'];
      persistDelimiters(connId, safe);
      set({ delimiters: safe });
    },

    toggleDelimiter: (d) => {
      const current = get().delimiters;
      if (current.includes(d)) {
        if (current.length <= 1) return;
        get().removeDelimiter(d);
      } else {
        get().addDelimiter(d);
      }
    },

    toggleSelectKey: (keyName, index, shiftKey, visibleKeyNames) => {
      const state = get();
      const next = new Set(state.selectedKeys);

      if (shiftKey && state.lastSelectedIndex !== null) {
        const start = Math.min(state.lastSelectedIndex, index);
        const end = Math.max(state.lastSelectedIndex, index);
        for (let i = start; i <= end; i += 1) {
          const name = visibleKeyNames[i];
          if (name) next.add(name);
        }
      } else if (next.has(keyName)) {
        next.delete(keyName);
      } else {
        next.add(keyName);
      }

      set({ selectedKeys: next, lastSelectedIndex: index });
    },

    selectAllVisible: (visibleKeyNames) => {
      const current = get().selectedKeys;
      const allSelected =
        visibleKeyNames.length > 0 && visibleKeyNames.every((k) => current.has(k));
      if (allSelected) {
        const next = new Set(current);
        for (const k of visibleKeyNames) next.delete(k);
        set({ selectedKeys: next, lastSelectedIndex: null });
      } else {
        const next = new Set(current);
        for (const k of visibleKeyNames) next.add(k);
        set({ selectedKeys: next });
      }
    },

    clearSelection: () => set({ selectedKeys: new Set(), lastSelectedIndex: null }),

    removeKeysSurgically: (keyNames) => {
      if (keyNames.length === 0) return;
      const removeSet = new Set(keyNames);
      set((s) => {
        const nextKeys = s.keys.filter((k) => !removeSet.has(k.name));
        const nextLoaded = new Set(s.loadedKeyNames);
        const nextSelected = new Set(s.selectedKeys);
        for (const name of keyNames) {
          nextLoaded.delete(name);
          nextSelected.delete(name);
        }
        return {
          keys: nextKeys,
          loadedKeyNames: nextLoaded,
          selectedKeys: nextSelected,
          totalEstimate:
            s.totalEstimate !== null ? Math.max(0, s.totalEstimate - keyNames.length) : null,
        };
      });
    },

    updateKeysTtlSurgically: (keyNames, seconds) => {
      if (keyNames.length === 0) return;
      const targetSet = new Set(keyNames);
      set((s) => ({
        keys: s.keys.map((k) => (targetSet.has(k.name) ? { ...k, ttl: seconds } : k)),
      }));
    },

    deleteSingleKey: async (keyName: string) => {
      const connId = useConnectionStore.getState().activeConnectionId;
      if (!connId) return false;
      try {
        await apiClient.delete(`/api/keys/${encodeURIComponent(keyName)}?confirmed=true`, {
          connId,
          dropIfStale: true,
        });
        get().removeKeysSurgically([keyName]);
        toast.success(`Deleted key "${keyName}"`);
        return true;
      } catch (err) {
        if (!isAbortOrStaleError(err)) {
          toast.error(err instanceof ApiError ? err.detail : 'Failed to delete key');
        }
        return false;
      }
    },

    saveCurrentView: (label: string) => {
      const trimmed = label.trim();
      if (!trimmed) return;
      const connId = useConnectionStore.getState().activeConnectionId;
      const s = get();
      const view: SavedView = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        label: trimmed,
        searchQuery: s.searchQuery,
        pattern: s.pattern,
        typeFilter: s.typeFilter,
        ttlFilter: s.ttlFilter,
        viewMode: s.viewMode,
      };
      const next = [...s.savedViews, view];
      persistSavedViews(connId, next);
      set({ savedViews: next });
      toast.success(`Saved view "${trimmed}"`);
    },

    applySavedView: (view: SavedView) => {
      const prevPattern = get().pattern;
      const prevType = get().typeFilter;
      set({
        searchQuery: view.searchQuery,
        pattern: view.pattern,
        typeFilter: view.typeFilter,
        ttlFilter: view.ttlFilter,
        viewMode: view.viewMode,
      });
      if (view.pattern !== prevPattern || view.typeFilter !== prevType) {
        void get().resetAndScan();
      }
    },

    deleteSavedView: (id: string) => {
      const connId = useConnectionStore.getState().activeConnectionId;
      const next = get().savedViews.filter((v) => v.id !== id);
      persistSavedViews(connId, next);
      set({ savedViews: next });
    },

    _resetForTests: () =>
      set({
        ...INITIAL_STATE,
        loadedKeyNames: new Set(),
        selectedKeys: new Set(),
      }),
  })),
);

// Rule 6: When activeConnectionId changes, reset keys state and auto-scan ONLY for Keys Browser
useConnectionStore.subscribe(
  (s) => s.activeConnectionId,
  (nextConnId) => {
    useKeysStore.getState().resetForConnection(nextConnId);
    if (nextConnId) {
      void useKeysStore.getState().resetAndScan();
    }
  },
);

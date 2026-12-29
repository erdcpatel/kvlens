import { create } from 'zustand';
import type { ConnectionOut } from './connection-store';

export type WorkspaceTab =
  'keys' | 'pubsub' | 'slowlog' | 'memory' | 'benchmark' | 'clients' | 'topology';

const VALID_TABS: ReadonlySet<WorkspaceTab> = new Set([
  'keys',
  'pubsub',
  'slowlog',
  'memory',
  'benchmark',
  'clients',
  'topology',
]);

export function parseHashRoute(hash: string): {
  tab: WorkspaceTab;
  key: string | null;
} {
  const cleaned = hash.replace(/^#\/?/, '');
  const [rawTab, rawQuery] = cleaned.split('?');
  const candidate = (rawTab || 'keys').toLowerCase() as WorkspaceTab;
  const tab: WorkspaceTab = VALID_TABS.has(candidate) ? candidate : 'keys';
  let key: string | null = null;
  if (rawQuery) {
    const params = new URLSearchParams(rawQuery);
    key = params.get('key');
  }
  return { tab, key };
}

export function buildHashRoute(tab: WorkspaceTab, key: string | null): string {
  if (tab === 'keys' && key) {
    return `#/keys?key=${encodeURIComponent(key)}`;
  }
  return `#/${tab}`;
}

export type ConnectionDialogMode =
  | { open: false }
  | { open: true; mode: 'create' }
  | { open: true; mode: 'edit'; connection: ConnectionOut };

export interface UiStoreState {
  activeTab: WorkspaceTab;
  activeDetailKey: string | null;
  sidebarCollapsed: boolean;
  commandPaletteOpen: boolean;
  connectionDialog: ConnectionDialogMode;
  keyCreateOpen: boolean;
  keyDuplicateSource: string | null;
  theme: 'dark' | 'light';

  setActiveTab: (tab: WorkspaceTab) => void;
  setActiveDetailKey: (key: string | null) => void;
  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  openCreateConnection: () => void;
  openEditConnection: (conn: ConnectionOut) => void;
  closeConnectionDialog: () => void;
  openKeyCreate: (duplicateSource?: string | null) => void;
  closeKeyCreate: () => void;
  toggleTheme: () => void;
  syncFromHash: () => void;
}

function getInitialRoute() {
  if (typeof window === 'undefined') {
    return { tab: 'keys' as WorkspaceTab, key: null };
  }
  return parseHashRoute(window.location.hash);
}

function writeHash(tab: WorkspaceTab, key: string | null) {
  if (typeof window === 'undefined') return;
  const next = buildHashRoute(tab, key);
  if (window.location.hash !== next) {
    window.history.replaceState(null, '', next);
  }
}

const initial = getInitialRoute();

export const useUiStore = create<UiStoreState>((set, get) => ({
  activeTab: initial.tab,
  activeDetailKey: initial.key,
  sidebarCollapsed: false,
  commandPaletteOpen: false,
  connectionDialog: { open: false },
  keyCreateOpen: false,
  keyDuplicateSource: null,
  theme: 'dark',

  setActiveTab: (tab) => {
    const detailKey = tab === 'keys' ? get().activeDetailKey : null;
    set({ activeTab: tab, activeDetailKey: detailKey });
    writeHash(tab, detailKey);
  },

  setActiveDetailKey: (key) => {
    const tab = key ? 'keys' : get().activeTab;
    set({ activeDetailKey: key, activeTab: tab });
    writeHash(tab, key);
  },

  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),

  openCreateConnection: () => set({ connectionDialog: { open: true, mode: 'create' } }),
  openEditConnection: (connection) =>
    set({ connectionDialog: { open: true, mode: 'edit', connection } }),
  closeConnectionDialog: () => set({ connectionDialog: { open: false } }),

  openKeyCreate: (duplicateSource = null) =>
    set({ keyCreateOpen: true, keyDuplicateSource: duplicateSource }),
  closeKeyCreate: () => set({ keyCreateOpen: false, keyDuplicateSource: null }),

  toggleTheme: () => {
    const next = get().theme === 'dark' ? 'light' : 'dark';
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', next === 'dark');
    }
    set({ theme: next });
  },

  syncFromHash: () => {
    if (typeof window === 'undefined') return;
    const { tab, key } = parseHashRoute(window.location.hash);
    set({ activeTab: tab, activeDetailKey: key });
  },
}));

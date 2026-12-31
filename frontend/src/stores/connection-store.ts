import { toast } from 'sonner';
import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import { ApiError, apiClient, isAbortOrStaleError } from '@/lib/api-client';
import type { components } from '@/lib/api-types';
import { switchActiveConnection } from '@/lib/connection-lifecycle';
import { useUiStore } from '@/stores/ui-store';

export type ConnectionOut = components['schemas']['ConnectionOut'];
export type ConnectionCreate = components['schemas']['ConnectionCreate'];
export type ConnectionUpdate = components['schemas']['ConnectionUpdate'];
export type ActiveConnectionStatus = components['schemas']['ActiveConnectionStatus'];
export type ConnectionLimitModel = components['schemas']['ConnectionLimitModel'];
export type ConnectionTestRequest = components['schemas']['ConnectionTestRequest'];
export type SavedConnectionTestRequest = components['schemas']['SavedConnectionTestRequest'];
export type ConnectionTestResponse = components['schemas']['ConnectionTestResponse'];
export type ClusterDiscoveryRequest = components['schemas']['ClusterDiscoveryRequest'];
export type ClusterDiscoveryResponse = components['schemas']['ClusterDiscoveryResponse'];

export type EnvFilter = 'ALL' | 'LOCAL' | 'DEV' | 'UAT' | 'PROD';

interface ConnectResponse {
  success: boolean;
  connection?: ConnectionOut;
  status?: ActiveConnectionStatus;
  connected_count?: number;
  limit?: number;
}

interface DisconnectResponse {
  success: boolean;
  disconnected_id?: string;
  selected_id?: string | null;
  connected_count?: number;
  status?: ActiveConnectionStatus;
}

interface SelectResponse {
  success: boolean;
  connection?: ConnectionOut;
  status?: ActiveConnectionStatus;
}

export interface ConnectionStoreState {
  connections: ConnectionOut[];
  activeConnectionId: string | null;
  status: ActiveConnectionStatus | null;
  limit: number;
  connectedCount: number;
  loading: boolean;
  connectingId: string | null;
  searchQuery: string;
  envFilter: EnvFilter;

  init: () => Promise<void>;
  fetchConnections: () => Promise<void>;
  fetchLimit: () => Promise<void>;
  updateLimit: (limit: number) => Promise<void>;
  fetchStatus: () => Promise<void>;
  connectCluster: (connId: string) => Promise<boolean>;
  selectCluster: (connId: string) => Promise<boolean>;
  disconnectCluster: (connId: string) => Promise<void>;
  createConnection: (
    payload: ConnectionCreate,
    autoActivate?: boolean,
  ) => Promise<ConnectionOut | null>;
  updateConnection: (connId: string, payload: ConnectionUpdate) => Promise<ConnectionOut | null>;
  deleteConnection: (connId: string) => Promise<boolean>;
  reloadConfig: () => Promise<void>;
  setSearchQuery: (q: string) => void;
  setEnvFilter: (env: EnvFilter) => void;
  _resetForTests: () => void;
}

const initialState = {
  connections: [] as ConnectionOut[],
  activeConnectionId: null as string | null,
  status: null as ActiveConnectionStatus | null,
  limit: 2,
  connectedCount: 0,
  loading: false,
  connectingId: null as string | null,
  searchQuery: '',
  envFilter: 'ALL' as EnvFilter,
};

export const useConnectionStore = create<ConnectionStoreState>()(
  subscribeWithSelector((set, get) => ({
    ...initialState,

    init: async () => {
      set({ loading: true });
      try {
        const [conns, limitInfo] = await Promise.all([
          apiClient.get<ConnectionOut[]>('/api/connections', {
            connId: null,
            dropIfStale: false,
          }),
          apiClient.get<ConnectionLimitModel>('/api/connections/limit', {
            connId: null,
            dropIfStale: false,
          }),
        ]);

        const selected =
          limitInfo.selected_id ??
          conns.find((c) => c.is_selected)?.id ??
          conns.find((c) => c.is_connected)?.id ??
          null;

        if (selected) {
          switchActiveConnection(selected);
        }

        set({
          connections: conns,
          limit: limitInfo.limit ?? 2,
          connectedCount: limitInfo.connected_count ?? 0,
          activeConnectionId: selected,
          loading: false,
        });

        if (selected) {
          await get().fetchStatus();
        }
      } catch (err) {
        set({ loading: false });
        if (!isAbortOrStaleError(err)) {
          toast.error(err instanceof ApiError ? err.detail : 'Failed to load connections');
        }
      }
    },

    fetchConnections: async () => {
      try {
        const conns = await apiClient.get<ConnectionOut[]>('/api/connections', {
          dropIfStale: false,
        });
        const connectedCount = conns.filter((c) => c.is_connected).length;
        set({ connections: conns, connectedCount });
      } catch (err) {
        if (!isAbortOrStaleError(err)) {
          toast.error(err instanceof ApiError ? err.detail : 'Failed to refresh connections');
        }
      }
    },

    fetchLimit: async () => {
      try {
        const info = await apiClient.get<ConnectionLimitModel>('/api/connections/limit', {
          connId: null,
          dropIfStale: false,
        });
        set({
          limit: info.limit ?? 2,
          connectedCount: info.connected_count ?? 0,
        });
      } catch {
        // Silent background error
      }
    },

    updateLimit: async (limit: number) => {
      try {
        const info = await apiClient.put<ConnectionLimitModel>(
          '/api/connections/limit',
          { limit },
          { connId: null, dropIfStale: false },
        );
        set({ limit: info.limit ?? limit, connectedCount: info.connected_count ?? 0 });
        toast.success(`Max simultaneous connections set to ${info.limit}`);
      } catch (err) {
        toast.error(err instanceof ApiError ? err.detail : 'Failed to update connection limit');
      }
    },

    fetchStatus: async () => {
      const targetId = get().activeConnectionId;
      if (!targetId) {
        set({ status: null });
        return;
      }
      try {
        const status = await apiClient.get<ActiveConnectionStatus>('/api/status', {
          connId: targetId,
          dropIfStale: true,
          tag: 'status-heartbeat',
        });
        if (get().activeConnectionId === targetId) {
          set({ status });
        }
      } catch (err) {
        if (!isAbortOrStaleError(err)) {
          // Heartbeat errors shouldn't spam toasts
        }
      }
    },

    connectCluster: async (connId: string) => {
      set({ connectingId: connId });
      try {
        const res = await apiClient.post<ConnectResponse>(
          `/api/connections/${connId}/connect`,
          undefined,
          { connId: null, dropIfStale: false },
        );

        // Rule 6 + Invariant 3: tear down prior connection controllers/sockets before flipping activeConnectionId
        switchActiveConnection(connId);
        if (get().activeConnectionId !== connId) {
          useUiStore.getState().setActiveDetailKey(null);
        }
        set({
          activeConnectionId: connId,
          status: res.status ?? null,
          connectedCount: res.connected_count ?? get().connectedCount,
          limit: res.limit ?? get().limit,
          connectingId: null,
        });

        await get().fetchConnections();
        toast.success(`Connected to ${res.status?.connection_name ?? 'Redis'}`);
        return true;
      } catch (err) {
        set({ connectingId: null });
        toast.error(err instanceof ApiError ? err.detail : 'Failed to connect');
        return false;
      }
    },

    selectCluster: async (connId: string) => {
      const existing = get().connections.find((c) => c.id === connId);
      if (existing && !existing.is_connected) {
        return get().connectCluster(connId);
      }
      if (get().activeConnectionId === connId) {
        return true;
      }

      // Immediately abort in-flight requests and close sockets for the previous connection
      switchActiveConnection(connId);
      useUiStore.getState().setActiveDetailKey(null);
      set({ activeConnectionId: connId, connectingId: connId });

      try {
        const res = await apiClient.post<SelectResponse>(
          `/api/connections/${connId}/select`,
          undefined,
          { connId, dropIfStale: true },
        );
        set({
          status: res.status ?? null,
          connectingId: null,
        });
        await get().fetchConnections();
        return true;
      } catch (err) {
        set({ connectingId: null });
        if (!isAbortOrStaleError(err)) {
          toast.error(err instanceof ApiError ? err.detail : 'Failed to switch connection');
        }
        return false;
      }
    },

    disconnectCluster: async (connId: string) => {
      try {
        const res = await apiClient.post<DisconnectResponse>(
          `/api/connections/${connId}/disconnect`,
          undefined,
          { connId: null, dropIfStale: false },
        );
        const nextId = res.selected_id ?? null;
        switchActiveConnection(nextId);
        if (get().activeConnectionId !== nextId) {
          useUiStore.getState().setActiveDetailKey(null);
        }
        set({
          activeConnectionId: nextId,
          status: nextId ? (res.status ?? null) : null,
          connectedCount: res.connected_count ?? 0,
        });
        await get().fetchConnections();
        toast.info('Connection disconnected');
      } catch (err) {
        toast.error(err instanceof ApiError ? err.detail : 'Failed to disconnect');
      }
    },

    createConnection: async (payload: ConnectionCreate, autoActivate = false) => {
      try {
        const created = await apiClient.post<ConnectionOut>('/api/connections', payload, {
          connId: null,
          dropIfStale: false,
          params: autoActivate ? { auto_activate: true } : undefined,
        });
        toast.success(`Saved connection "${created.name}"`);
        await get().fetchConnections();
        if (autoActivate && created.id) {
          await get().connectCluster(created.id);
        }
        return created;
      } catch (err) {
        toast.error(err instanceof ApiError ? err.detail : 'Failed to save connection');
        return null;
      }
    },

    updateConnection: async (connId: string, payload: ConnectionUpdate) => {
      try {
        const updated = await apiClient.put<ConnectionOut>(`/api/connections/${connId}`, payload, {
          connId: null,
          dropIfStale: false,
        });
        toast.success(`Updated connection "${updated.name}"`);
        await get().fetchConnections();
        if (get().activeConnectionId === connId) {
          await get().fetchStatus();
        }
        return updated;
      } catch (err) {
        toast.error(err instanceof ApiError ? err.detail : 'Failed to update connection');
        return null;
      }
    },

    deleteConnection: async (connId: string) => {
      try {
        await apiClient.delete(`/api/connections/${connId}`, {
          connId: null,
          dropIfStale: false,
        });
        if (get().activeConnectionId === connId) {
          switchActiveConnection(null);
          useUiStore.getState().setActiveDetailKey(null);
          set({ activeConnectionId: null, status: null });
        }
        toast.success('Connection deleted');
        await get().init();
        return true;
      } catch (err) {
        toast.error(err instanceof ApiError ? err.detail : 'Failed to delete connection');
        return false;
      }
    },

    reloadConfig: async () => {
      try {
        const res = await apiClient.post<{ loaded?: number; message?: string }>(
          '/api/connections/reload-config',
          undefined,
          { connId: null, dropIfStale: false },
        );
        await get().fetchConnections();
        toast.success(res.message || `Reloaded ${res.loaded ?? 0} connection(s) from YAML`);
      } catch (err) {
        toast.error(err instanceof ApiError ? err.detail : 'Failed to reload YAML config');
      }
    },

    setSearchQuery: (q: string) => set({ searchQuery: q }),
    setEnvFilter: (env: EnvFilter) => set({ envFilter: env }),
    _resetForTests: () => set({ ...initialState }),
  })),
);

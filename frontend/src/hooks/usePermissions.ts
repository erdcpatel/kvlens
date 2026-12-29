import { useConnectionStore } from '@/stores/connection-store';

export interface Permissions {
  isReadOnly: boolean;
  env: string;
  isProd: boolean;
  requiresTypedConfirm: boolean;
}

/**
 * Shared permission hook derived from active connection status.
 * Consistently gates mutating UI controls across all workspaces.
 */
export function usePermissions(): Permissions {
  const activeConnectionId = useConnectionStore((s) => s.activeConnectionId);
  const connections = useConnectionStore((s) => s.connections);
  const status = useConnectionStore((s) => s.status);

  const activeConn = connections.find((c) => c.id === activeConnectionId);
  const env = (status?.env || activeConn?.env || 'LOCAL').toUpperCase();
  const isProd = env === 'PROD';
  const isReadOnly = Boolean(status?.read_only ?? activeConn?.read_only ?? isProd);
  const requiresTypedConfirm = env === 'PROD' || env === 'UAT' || env === 'STAGING';

  return {
    isReadOnly,
    env,
    isProd,
    requiresTypedConfirm,
  };
}

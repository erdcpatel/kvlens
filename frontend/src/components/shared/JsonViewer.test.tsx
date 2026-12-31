import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useConnectionStore } from '@/stores/connection-store';
import { useUiStore } from '@/stores/ui-store';
import { countJsonNodes, countTextMatches, JsonViewer } from './JsonViewer';

describe('JsonViewer helpers', () => {
  it('counts JSON nodes recursively', () => {
    expect(countJsonNodes({ a: 1, b: [true, 'x', { c: null }] })).toBe(7);
    expect(countJsonNodes('plain')).toBe(1);
  });

  it('counts case-insensitive text matches accurately', () => {
    expect(countTextMatches('Alpha beta alpha ALPHA', 'alpha')).toBe(3);
    expect(countTextMatches('hello world', 'missing')).toBe(0);
    expect(countTextMatches('hello world', '   ')).toBe(0);
  });
});

describe('JsonViewer component', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('switches between Pretty, Tree (expand/collapse), and Raw modes', () => {
    const sample = JSON.stringify({ user: { name: 'Alice', roles: ['admin', 'dev'] } }, null, 2);
    render(<JsonViewer value={sample} rawValue={JSON.stringify(JSON.parse(sample))} />);

    expect(screen.getByTestId('json-pretty-container')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('json-mode-tree'));
    expect(screen.getByTestId('json-tree-container')).toBeInTheDocument();
    expect(screen.getByText(/Alice/)).toBeInTheDocument();

    // Collapse all hides nested leaf values and shows summary pill
    fireEvent.click(screen.getByTestId('json-collapse-all'));
    expect(screen.queryByText(/Alice/)).not.toBeInTheDocument();
    expect(screen.getByText(/1 key/)).toBeInTheDocument();

    // Expand all restores nested leaf values
    fireEvent.click(screen.getByTestId('json-expand-all'));
    expect(screen.getByText(/Alice/)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('json-mode-raw'));
    expect(screen.getByTestId('json-raw-container')).toBeInTheDocument();
  });

  it('auto-expands matching branches in Tree mode when searchQuery is set', () => {
    const sample = JSON.stringify({ a: { b: { c: { secretToken: 'needle-123' } } } }, null, 2);
    render(<JsonViewer value={sample} searchQuery="needle" />);

    fireEvent.click(screen.getByTestId('json-mode-tree'));
    fireEvent.click(screen.getByTestId('json-collapse-all'));

    // Even after collapse-all, branch containing "needle" stays visible
    expect(screen.getByText(/needle/)).toBeInTheDocument();
  });
});

describe('connection-store closes key inspector on cluster switch', () => {
  beforeEach(() => {
    useConnectionStore.getState()._resetForTests();
    useUiStore.setState({ activeDetailKey: 'user:123', activeTab: 'keys' });
  });

  it('clears activeDetailKey synchronously when switching to another connected cluster', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true, status: { connected: true } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    useConnectionStore.setState({
      activeConnectionId: 'conn-a',
      connections: [
        {
          id: 'conn-a',
          name: 'Cluster A',
          host: '127.0.0.1',
          port: 6379,
          db: 0,
          conn_type: 'standalone',
          env: 'LOCAL',
          read_only: false,
          is_connected: true,
          is_selected: true,
          source: 'db',
        },
        {
          id: 'conn-b',
          name: 'Cluster B',
          host: '127.0.0.1',
          port: 6380,
          db: 0,
          conn_type: 'standalone',
          env: 'DEV',
          read_only: false,
          is_connected: true,
          is_selected: false,
          source: 'db',
        },
      ] as ReturnType<typeof useConnectionStore.getState>['connections'],
    });

    await useConnectionStore.getState().selectCluster('conn-b');
    expect(useUiStore.getState().activeDetailKey).toBeNull();
    vi.unstubAllGlobals();
  });
});

import { beforeEach, describe, expect, it } from 'vitest';
import { useKeysStore } from './keys-store';

describe('useKeysStore', () => {
  beforeEach(() => {
    useKeysStore.getState()._resetForTests();
  });

  it('supports Shift+Click range selection across visible keys', () => {
    const visible = ['k0', 'k1', 'k2', 'k3', 'k4'];
    useKeysStore.getState().toggleSelectKey('k1', 1, false, visible);
    useKeysStore.getState().toggleSelectKey('k3', 3, true, visible);

    const selected = useKeysStore.getState().selectedKeys;
    expect(Array.from(selected).sort()).toEqual(['k1', 'k2', 'k3']);
  });

  it('removes keys surgically without rescanning', () => {
    useKeysStore.setState({
      keys: [
        { name: 'a', type: 'string', ttl: -1 },
        { name: 'b', type: 'hash', ttl: 60 },
      ],
      loadedKeyNames: new Set(['a', 'b']),
      selectedKeys: new Set(['a']),
      totalEstimate: 2,
    });

    useKeysStore.getState().removeKeysSurgically(['a']);
    const s = useKeysStore.getState();
    expect(s.keys.map((k) => k.name)).toEqual(['b']);
    expect(s.loadedKeyNames.has('a')).toBe(false);
    expect(s.selectedKeys.size).toBe(0);
    expect(s.totalEstimate).toBe(1);
  });
});

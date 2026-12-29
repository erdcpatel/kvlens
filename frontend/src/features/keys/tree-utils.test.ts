import { describe, expect, it } from 'vitest';
import { buildKeyTree, flattenKeyTree, TREE_FOLDER_PAGE_SIZE, tokenizeKey } from './tree-utils';

describe('tree-utils', () => {
  it('sorts delimiters descending by length so :: matches before :', () => {
    const tokens = tokenizeKey('app::user:1001', [':', '::']);
    expect(tokens).toEqual([
      { segment: 'app', delimiter: '::' },
      { segment: 'user', delimiter: ':' },
      { segment: '1001', delimiter: '' },
    ]);
  });

  it('paginates folders with more than 200 child keys', () => {
    const keys = Array.from({ length: 250 }, (_, i) => ({
      name: `cache:item_${i}`,
      type: 'string',
      ttl: -1,
    }));

    const tree = buildKeyTree(keys, [':']);
    const expanded = new Set(['cache:']);
    const pages = new Map<string, number>();

    const rowsPage1 = flattenKeyTree(tree, expanded, pages);
    const keyRows1 = rowsPage1.filter((r) => r.kind === 'key');
    const moreRow = rowsPage1.find((r) => r.kind === 'more');

    expect(keyRows1).toHaveLength(TREE_FOLDER_PAGE_SIZE);
    expect(moreRow?.remainingCount).toBe(50);

    pages.set('cache:', 2);
    const rowsPage2 = flattenKeyTree(tree, expanded, pages);
    expect(rowsPage2.filter((r) => r.kind === 'key')).toHaveLength(250);
    expect(rowsPage2.find((r) => r.kind === 'more')).toBeUndefined();
  });
});

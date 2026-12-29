import type { KeyItem } from './keys-store';

export interface TreeFolderNode {
  id: string;
  label: string;
  delimiter: string;
  depth: number;
  folders: Map<string, TreeFolderNode>;
  keys: KeyItem[];
  totalKeys: number;
}

export interface FlatTreeRow {
  kind: 'folder' | 'key' | 'more';
  id: string;
  depth: number;
  label: string;
  delimiter?: string;
  totalKeys?: number;
  expanded?: boolean;
  keyItem?: KeyItem;
  folderId?: string;
  remainingCount?: number;
}

export const TREE_FOLDER_PAGE_SIZE = 200;

/**
 * Tokenize a key using multiple delimiters sorted in descending length order
 * so longer delimiters (e.g. `::`) match before shorter prefixes (e.g. `:`).
 */
export function tokenizeKey(
  keyName: string,
  delimiters: string[],
): Array<{ segment: string; delimiter: string }> {
  const sorted = [...delimiters].filter((d) => d.length > 0).sort((a, b) => b.length - a.length);

  if (sorted.length === 0) {
    return [{ segment: keyName, delimiter: '' }];
  }

  const tokens: Array<{ segment: string; delimiter: string }> = [];
  let cursor = 0;

  while (cursor < keyName.length) {
    let bestIdx = -1;
    let bestDelim = '';

    for (const delim of sorted) {
      const idx = keyName.indexOf(delim, cursor);
      if (idx !== -1 && (bestIdx === -1 || idx < bestIdx)) {
        bestIdx = idx;
        bestDelim = delim;
      }
    }

    if (bestIdx === -1) {
      tokens.push({ segment: keyName.slice(cursor), delimiter: '' });
      break;
    }

    tokens.push({ segment: keyName.slice(cursor, bestIdx), delimiter: bestDelim });
    cursor = bestIdx + bestDelim.length;
  }

  return tokens;
}

/**
 * Build a hierarchical folder tree from a flat array of keys.
 */
export function buildKeyTree(keys: KeyItem[], delimiters: string[]): TreeFolderNode {
  const root: TreeFolderNode = {
    id: '__root__',
    label: '',
    delimiter: '',
    depth: -1,
    folders: new Map(),
    keys: [],
    totalKeys: 0,
  };

  for (const item of keys) {
    const tokens = tokenizeKey(item.name, delimiters);
    root.totalKeys += 1;

    if (tokens.length <= 1) {
      root.keys.push(item);
      continue;
    }

    let current = root;
    let prefix = '';

    for (let i = 0; i < tokens.length - 1; i += 1) {
      const tok = tokens[i];
      const folderSegment = tok.segment || '(empty)';
      prefix = `${prefix}${folderSegment}${tok.delimiter}`;
      let child = current.folders.get(prefix);
      if (!child) {
        child = {
          id: prefix,
          label: folderSegment,
          delimiter: tok.delimiter,
          depth: i,
          folders: new Map(),
          keys: [],
          totalKeys: 0,
        };
        current.folders.set(prefix, child);
      }
      child.totalKeys += 1;
      current = child;
    }

    current.keys.push(item);
  }

  return root;
}

/**
 * Flatten expanded folders into a virtualizable row list, enforcing the 200-child pagination cap.
 */
export function flattenKeyTree(
  root: TreeFolderNode,
  expandedFolders: Set<string>,
  folderPages: Map<string, number>,
): FlatTreeRow[] {
  const rows: FlatTreeRow[] = [];

  const visit = (node: TreeFolderNode) => {
    const sortedFolders = Array.from(node.folders.values()).sort(
      (a, b) => b.totalKeys - a.totalKeys || a.label.localeCompare(b.label),
    );

    for (const folder of sortedFolders) {
      const expanded = expandedFolders.has(folder.id);
      rows.push({
        kind: 'folder',
        id: `folder:${folder.id}`,
        folderId: folder.id,
        depth: folder.depth,
        label: folder.label,
        delimiter: folder.delimiter,
        totalKeys: folder.totalKeys,
        expanded,
      });
      if (expanded) {
        visit(folder);
      }
    }

    const pageMultiplier = folderPages.get(node.id) ?? 1;
    const cap = pageMultiplier * TREE_FOLDER_PAGE_SIZE;
    const visibleCount = Math.min(node.keys.length, cap);
    const keyDepth = node.depth + 1;

    for (let i = 0; i < visibleCount; i += 1) {
      const item = node.keys[i];
      const leafLabel =
        node.id !== '__root__' && item.name.startsWith(node.id)
          ? item.name.slice(node.id.length) || '(empty)'
          : item.name;
      rows.push({
        kind: 'key',
        id: `key:${item.name}`,
        depth: keyDepth,
        label: leafLabel,
        keyItem: item,
      });
    }

    if (node.keys.length > visibleCount) {
      rows.push({
        kind: 'more',
        id: `more:${node.id}`,
        folderId: node.id,
        depth: keyDepth,
        label: `Show next ${Math.min(TREE_FOLDER_PAGE_SIZE, node.keys.length - visibleCount)} keys...`,
        remainingCount: node.keys.length - visibleCount,
      });
    }
  };

  visit(root);
  return rows;
}

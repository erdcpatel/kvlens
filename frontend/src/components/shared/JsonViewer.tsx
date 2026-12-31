import {
  Braces,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Copy,
  FileCode2,
  GitBranch,
  WrapText,
} from 'lucide-react';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { CopyButton } from './CopyButton';

export type JsonViewMode = 'tree' | 'pretty' | 'raw';

const VIEW_MODE_STORAGE_KEY = 'kvlens_json_view_mode';

function loadPreferredViewMode(): JsonViewMode {
  try {
    const raw = localStorage.getItem(VIEW_MODE_STORAGE_KEY);
    if (raw === 'tree' || raw === 'pretty' || raw === 'raw') return raw;
  } catch {
    // Ignore storage errors
  }
  return 'pretty';
}

function savePreferredViewMode(mode: JsonViewMode) {
  try {
    localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode);
  } catch {
    // Ignore storage errors
  }
}

async function copyText(text: string, label: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(`Copied ${label}`);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    toast.success(`Copied ${label}`);
  }
}

export function countJsonNodes(val: unknown, limit = 5000): number {
  if (val === null || typeof val !== 'object') return 1;
  let count = 1;
  const entries = Array.isArray(val) ? val : Object.values(val as Record<string, unknown>);
  for (const child of entries) {
    count += countJsonNodes(child, limit - count);
    if (count >= limit) return limit;
  }
  return count;
}

export function countTextMatches(text: string, query: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return 0;
  const lower = text.toLowerCase();
  let count = 0;
  let pos = 0;
  while (pos <= lower.length - q.length) {
    const idx = lower.indexOf(q, pos);
    if (idx === -1) break;
    count += 1;
    pos = idx + q.length;
  }
  return count;
}

function nodeContainsQuery(val: unknown, keyLabel: string | null, lowerQ: string): boolean {
  if (!lowerQ) return false;
  if (keyLabel?.toLowerCase().includes(lowerQ)) return true;
  if (val === null) return 'null'.includes(lowerQ);
  if (typeof val !== 'object') return String(val).toLowerCase().includes(lowerQ);
  if (Array.isArray(val)) {
    return val.some((item, i) => nodeContainsQuery(item, String(i), lowerQ));
  }
  return Object.entries(val as Record<string, unknown>).some(([k, v]) =>
    nodeContainsQuery(v, k, lowerQ),
  );
}

function collectExpandablePaths(val: unknown, path: string, maxDepth: number, depth = 0): string[] {
  if (val === null || typeof val !== 'object' || depth >= maxDepth) return [];
  const paths = [path];
  if (Array.isArray(val)) {
    val.forEach((item, i) => {
      paths.push(...collectExpandablePaths(item, `${path}[${i}]`, maxDepth, depth + 1));
    });
  } else {
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      const childPath = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k)
        ? `${path}.${k}`
        : `${path}[${JSON.stringify(k)}]`;
      paths.push(...collectExpandablePaths(v, childPath, maxDepth, depth + 1));
    }
  }
  return paths;
}

function highlightSubstring(
  text: string,
  query: string,
  counter: { current: number },
  activeMatchIndex: number,
  matchRefs: React.MutableRefObject<Map<number, HTMLElement>>,
): ReactNode {
  const q = query.trim();
  if (!q) return text;
  const lowerText = text.toLowerCase();
  const lowerQ = q.toLowerCase();
  const parts: ReactNode[] = [];
  let pos = 0;
  let k = 0;

  while (pos < text.length) {
    const idx = lowerText.indexOf(lowerQ, pos);
    if (idx === -1) {
      parts.push(text.slice(pos));
      break;
    }
    if (idx > pos) {
      parts.push(text.slice(pos, idx));
    }
    const matchNum = counter.current++;
    const isActive = matchNum === activeMatchIndex;
    parts.push(
      <mark
        key={`m-${k++}`}
        ref={(el) => {
          if (el) matchRefs.current.set(matchNum, el);
        }}
        className={cn(
          'rounded-[2px] px-0.5 text-foreground',
          isActive
            ? 'bg-amber-400 text-zinc-950 ring-2 ring-amber-500/80 dark:bg-amber-400 dark:text-zinc-950'
            : 'bg-amber-300/45 dark:bg-amber-500/35 dark:text-amber-100',
        )}
      >
        {text.slice(idx, idx + q.length)}
      </mark>,
    );
    pos = idx + q.length;
  }

  return parts;
}

const JSON_TOKEN_RE =
  /("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g;

function tokenizeJson(
  text: string,
  query: string,
  activeMatchIndex: number,
  matchRefs: React.MutableRefObject<Map<number, HTMLElement>>,
): ReactNode[] {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;
  const counter = { current: 0 };

  JSON_TOKEN_RE.lastIndex = 0;
  match = JSON_TOKEN_RE.exec(text);
  while (match !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    let cls = 'json-number';
    if (token.startsWith('"')) {
      cls = token.endsWith(':') ? 'json-key' : 'json-string';
    } else if (token === 'true' || token === 'false') {
      cls = 'json-boolean';
    } else if (token === 'null') {
      cls = 'json-null';
    }
    nodes.push(
      <span key={idx++} className={cls}>
        {query ? highlightSubstring(token, query, counter, activeMatchIndex, matchRefs) : token}
      </span>,
    );
    lastIndex = match.index + token.length;
    match = JSON_TOKEN_RE.exec(text);
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

interface JsonTreeNodeProps {
  name: string | null;
  value: unknown;
  path: string;
  depth: number;
  expanded: Set<string>;
  onToggle: (path: string) => void;
  searchLower: string;
  searchQuery: string;
  isLast: boolean;
}

function renderInlineMatch(text: string, searchQuery: string): ReactNode {
  const q = searchQuery.trim();
  if (!q) return text;
  const lower = text.toLowerCase();
  const lowerQ = q.toLowerCase();
  const out: ReactNode[] = [];
  let pos = 0;
  let k = 0;
  while (pos < text.length) {
    const idx = lower.indexOf(lowerQ, pos);
    if (idx === -1) {
      out.push(text.slice(pos));
      break;
    }
    if (idx > pos) out.push(text.slice(pos, idx));
    out.push(
      <mark
        key={`tm-${k++}`}
        className="rounded-[2px] bg-amber-300/60 px-0.5 text-zinc-950 dark:bg-amber-400/45 dark:text-amber-50"
      >
        {text.slice(idx, idx + q.length)}
      </mark>,
    );
    pos = idx + q.length;
  }
  return out;
}

function JsonTreeNode({
  name,
  value,
  path,
  depth,
  expanded,
  onToggle,
  searchLower,
  searchQuery,
  isLast,
}: JsonTreeNodeProps) {
  const isObject = value !== null && typeof value === 'object';
  const isArray = Array.isArray(value);
  const childCount = isObject
    ? isArray
      ? value.length
      : Object.keys(value as Record<string, unknown>).length
    : 0;

  const branchHasMatch = searchLower ? nodeContainsQuery(value, name, searchLower) : false;
  const isExpanded = isObject && (expanded.has(path) || (Boolean(searchLower) && branchHasMatch));

  const indentPx = depth * 16;

  if (!isObject) {
    let valNode: ReactNode;
    if (typeof value === 'string') {
      valNode = (
        <span className="json-string break-all">"{renderInlineMatch(value, searchQuery)}"</span>
      );
    } else if (typeof value === 'number') {
      valNode = (
        <span className="json-number">{renderInlineMatch(String(value), searchQuery)}</span>
      );
    } else if (typeof value === 'boolean') {
      valNode = (
        <span className="json-boolean">{renderInlineMatch(String(value), searchQuery)}</span>
      );
    } else {
      valNode = <span className="json-null">{renderInlineMatch('null', searchQuery)}</span>;
    }

    return (
      <div
        className="group flex items-start gap-1 rounded px-1.5 py-0.5 font-mono text-xs leading-5 hover:bg-accent/50"
        style={{ paddingLeft: `${indentPx + 20}px` }}
      >
        <span className="min-w-0 flex-1 break-words">
          {name !== null ? (
            <>
              <span className="json-key">"{renderInlineMatch(name, searchQuery)}"</span>
              <span className="text-muted-foreground">: </span>
            </>
          ) : null}
          {valNode}
          {!isLast ? <span className="text-muted-foreground/60">,</span> : null}
        </span>
        <span className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
          <button
            type="button"
            className="rounded px-1 py-0.5 text-[10px] text-muted-foreground hover:bg-background hover:text-foreground cursor-pointer"
            title={`Copy path ${path}`}
            onClick={() => void copyText(path, `path ${path}`)}
          >
            $
          </button>
          <button
            type="button"
            className="rounded p-0.5 text-muted-foreground hover:bg-background hover:text-foreground cursor-pointer"
            title="Copy value"
            onClick={() =>
              void copyText(typeof value === 'string' ? value : JSON.stringify(value), 'value')
            }
          >
            <Copy className="size-3" />
          </button>
        </span>
      </div>
    );
  }

  const openBracket = isArray ? '[' : '{';
  const closeBracket = isArray ? ']' : '}';

  return (
    <div>
      <div
        className="group flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-xs leading-5 hover:bg-accent/50"
        style={{ paddingLeft: `${indentPx + 4}px` }}
      >
        <button
          type="button"
          onClick={() => onToggle(path)}
          className="flex min-w-0 flex-1 items-center gap-1 text-left cursor-pointer"
          aria-expanded={isExpanded}
        >
          {childCount > 0 ? (
            isExpanded ? (
              <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
            ) : (
              <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
            )
          ) : (
            <span className="inline-block w-3.5 shrink-0" />
          )}
          {name !== null ? (
            <>
              <span className="json-key">"{renderInlineMatch(name, searchQuery)}"</span>
              <span className="text-muted-foreground">: </span>
            </>
          ) : null}
          <span className="text-muted-foreground">{openBracket}</span>
          {!isExpanded && childCount > 0 ? (
            <>
              <span className="mx-0.5 rounded bg-muted px-1.5 py-0 text-[10px] font-medium text-muted-foreground">
                {childCount}{' '}
                {isArray
                  ? childCount === 1
                    ? 'item'
                    : 'items'
                  : childCount === 1
                    ? 'key'
                    : 'keys'}
              </span>
              <span className="text-muted-foreground">
                {closeBracket}
                {!isLast ? ',' : ''}
              </span>
            </>
          ) : childCount === 0 ? (
            <span className="text-muted-foreground">
              {closeBracket}
              {!isLast ? ',' : ''}
            </span>
          ) : null}
        </button>

        <span className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
          <button
            type="button"
            className="rounded px-1 py-0.5 text-[10px] text-muted-foreground hover:bg-background hover:text-foreground cursor-pointer"
            title={`Copy path ${path}`}
            onClick={() => void copyText(path, `path ${path}`)}
          >
            $
          </button>
          <button
            type="button"
            className="rounded p-0.5 text-muted-foreground hover:bg-background hover:text-foreground cursor-pointer"
            title="Copy branch JSON"
            onClick={() => void copyText(JSON.stringify(value, null, 2), 'JSON branch')}
          >
            <Copy className="size-3" />
          </button>
        </span>
      </div>

      {isExpanded && childCount > 0 ? (
        <>
          {isArray
            ? value.map((item, idx) => (
                <JsonTreeNode
                  key={`${path}[${idx}]`}
                  name={null}
                  value={item}
                  path={`${path}[${idx}]`}
                  depth={depth + 1}
                  expanded={expanded}
                  onToggle={onToggle}
                  searchLower={searchLower}
                  searchQuery={searchQuery}
                  isLast={idx === value.length - 1}
                />
              ))
            : Object.entries(value as Record<string, unknown>).map(([k, v], idx, arr) => {
                const childPath = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k)
                  ? `${path}.${k}`
                  : `${path}[${JSON.stringify(k)}]`;
                return (
                  <JsonTreeNode
                    key={childPath}
                    name={k}
                    value={v}
                    path={childPath}
                    depth={depth + 1}
                    expanded={expanded}
                    onToggle={onToggle}
                    searchLower={searchLower}
                    searchQuery={searchQuery}
                    isLast={idx === arr.length - 1}
                  />
                );
              })}
          <div
            className="px-1.5 py-0.5 font-mono text-xs leading-5 text-muted-foreground"
            style={{ paddingLeft: `${indentPx + 20}px` }}
          >
            {closeBracket}
            {!isLast ? ',' : ''}
          </div>
        </>
      ) : null}
    </div>
  );
}

export interface JsonViewerProps {
  value: string;
  rawValue?: string;
  searchQuery?: string;
  activeMatchIndex?: number;
  expandedView?: boolean;
  className?: string;
  showControls?: boolean;
  onModeChange?: (mode: JsonViewMode) => void;
}

export function JsonViewer({
  value,
  rawValue,
  searchQuery = '',
  activeMatchIndex = 0,
  expandedView = false,
  className,
  showControls = true,
  onModeChange,
}: JsonViewerProps) {
  const [mode, setMode] = useState<JsonViewMode>(loadPreferredViewMode);
  const [wrapLines, setWrapLines] = useState(true);
  const matchRefs = useRef<Map<number, HTMLElement>>(new Map());

  const parsed = useMemo<{ ok: true; data: unknown; nodes: number } | { ok: false }>(() => {
    try {
      const data = JSON.parse(value);
      if (data !== null && typeof data === 'object') {
        return { ok: true, data, nodes: countJsonNodes(data) };
      }
    } catch {
      // Not a JSON object/array
    }
    return { ok: false };
  }, [value]);

  const [expanded, setExpanded] = useState<Set<string>>(() => {
    if (!parsed.ok) return new Set(['$']);
    const defaultDepth = parsed.nodes > 500 ? 1 : 2;
    return new Set(collectExpandablePaths(parsed.data, '$', defaultDepth));
  });

  // Reset expansion sensibly when the JSON payload changes
  useEffect(() => {
    if (!parsed.ok) return;
    const defaultDepth = parsed.nodes > 500 ? 1 : 2;
    setExpanded(new Set(collectExpandablePaths(parsed.data, '$', defaultDepth)));
  }, [parsed]);

  // Auto-scroll active match into view in Pretty / Raw mode without pushing toolbar off-screen
  useEffect(() => {
    if (mode === 'tree' || !searchQuery.trim()) return;
    const el = matchRefs.current.get(activeMatchIndex);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [mode, searchQuery, activeMatchIndex]);

  const handleModeChange = (next: JsonViewMode) => {
    setMode(next);
    savePreferredViewMode(next);
    onModeChange?.(next);
  };

  const togglePath = (path: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const handleExpandAll = () => {
    if (!parsed.ok) return;
    setExpanded(new Set(collectExpandablePaths(parsed.data, '$', 32)));
  };

  const handleCollapseToDepth = (depth: number) => {
    if (!parsed.ok) return;
    setExpanded(new Set(collectExpandablePaths(parsed.data, '$', depth)));
  };

  const displayRaw = rawValue ?? value;
  const searchLower = searchQuery.trim().toLowerCase();
  const maxHeightClass = expandedView ? 'max-h-[calc(100vh-230px)]' : 'max-h-[60vh]';
  const lineCount = useMemo(() => value.split('\n').length, [value]);

  matchRefs.current.clear();

  if (!showControls) {
    return (
      <pre
        className={
          className ??
          cn(
            maxHeightClass,
            'overflow-auto rounded-md border border-border bg-background p-3 font-mono text-xs leading-relaxed text-foreground',
            wrapLines ? 'whitespace-pre-wrap break-all' : 'whitespace-pre',
          )
        }
      >
        {tokenizeJson(value, searchQuery, activeMatchIndex, matchRefs)}
      </pre>
    );
  }

  return (
    <div className="flex flex-col gap-2" data-testid="json-viewer">
      {/* Compact JSON view toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/35 px-2 py-1.5 text-xs">
        <div className="flex items-center gap-0.5 rounded border border-border bg-background p-0.5">
          {parsed.ok ? (
            <button
              type="button"
              onClick={() => handleModeChange('tree')}
              className={cn(
                'inline-flex h-6 items-center gap-1 rounded px-2 text-[11px] font-medium transition-colors cursor-pointer',
                mode === 'tree'
                  ? 'border border-primary/40 bg-primary/20 text-primary'
                  : 'border border-transparent text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
              data-testid="json-mode-tree"
            >
              <GitBranch className="size-3" />
              <span>Tree</span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => handleModeChange('pretty')}
            className={cn(
              'inline-flex h-6 items-center gap-1 rounded px-2 text-[11px] font-medium transition-colors cursor-pointer',
              mode === 'pretty'
                ? 'border border-primary/40 bg-primary/20 text-primary'
                : 'border border-transparent text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
            data-testid="json-mode-pretty"
          >
            <Braces className="size-3" />
            <span>Pretty</span>
          </button>
          <button
            type="button"
            onClick={() => handleModeChange('raw')}
            className={cn(
              'inline-flex h-6 items-center gap-1 rounded px-2 text-[11px] font-medium transition-colors cursor-pointer',
              mode === 'raw'
                ? 'border border-primary/40 bg-primary/20 text-primary'
                : 'border border-transparent text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
            data-testid="json-mode-raw"
          >
            <FileCode2 className="size-3" />
            <span>Raw</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {parsed.ok && mode === 'tree' ? (
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={handleExpandAll}
                className="inline-flex h-6 items-center gap-1 rounded border border-border bg-background px-1.5 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                title="Expand all nodes"
                data-testid="json-expand-all"
              >
                <ChevronsUpDown className="size-3" />
                <span>Expand</span>
              </button>
              <button
                type="button"
                onClick={() => handleCollapseToDepth(0)}
                className="inline-flex h-6 items-center gap-1 rounded border border-border bg-background px-1.5 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                title="Collapse all nodes"
                data-testid="json-collapse-all"
              >
                <ChevronsDownUp className="size-3" />
                <span>Collapse</span>
              </button>
              <button
                type="button"
                onClick={() => handleCollapseToDepth(1)}
                className="inline-flex h-6 items-center rounded border border-border bg-background px-1.5 font-mono text-[10px] text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                title="Expand to depth 1"
              >
                L1
              </button>
              <button
                type="button"
                onClick={() => handleCollapseToDepth(2)}
                className="inline-flex h-6 items-center rounded border border-border bg-background px-1.5 font-mono text-[10px] text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                title="Expand to depth 2"
              >
                L2
              </button>
            </div>
          ) : null}

          {mode !== 'tree' ? (
            <button
              type="button"
              onClick={() => setWrapLines((v) => !v)}
              className={cn(
                'inline-flex h-6 items-center gap-1 rounded border px-1.5 text-[11px] cursor-pointer',
                wrapLines
                  ? 'border-primary/40 bg-primary/15 text-primary'
                  : 'border-border bg-background text-muted-foreground hover:text-foreground',
              )}
              title="Toggle word wrap"
            >
              <WrapText className="size-3" />
              <span>Wrap</span>
            </button>
          ) : null}

          <span className="hidden font-mono text-[10px] tabular-nums text-muted-foreground sm:inline">
            {parsed.ok ? `${parsed.nodes.toLocaleString()} nodes · ` : ''}
            {lineCount.toLocaleString()} {lineCount === 1 ? 'line' : 'lines'}
          </span>

          <CopyButton value={mode === 'raw' ? displayRaw : value} label="Copy" />
        </div>
      </div>

      {/* Viewer body */}
      {parsed.ok && mode === 'tree' ? (
        <div
          className={cn(
            maxHeightClass,
            'overflow-auto rounded-md border border-border bg-background p-2',
          )}
          data-testid="json-tree-container"
        >
          <JsonTreeNode
            name={null}
            value={parsed.data}
            path="$"
            depth={0}
            expanded={expanded}
            onToggle={togglePath}
            searchLower={searchLower}
            searchQuery={searchQuery}
            isLast
          />
        </div>
      ) : mode === 'raw' ? (
        <pre
          className={cn(
            className ??
              cn(
                maxHeightClass,
                'overflow-auto rounded-md border border-border bg-background p-3 font-mono text-xs leading-relaxed text-foreground',
              ),
            wrapLines ? 'whitespace-pre-wrap break-all' : 'whitespace-pre',
          )}
          data-testid="json-raw-container"
        >
          {searchQuery
            ? highlightSubstring(
                displayRaw,
                searchQuery,
                { current: 0 },
                activeMatchIndex,
                matchRefs,
              )
            : displayRaw}
        </pre>
      ) : (
        <pre
          className={cn(
            className ??
              cn(
                maxHeightClass,
                'overflow-auto rounded-md border border-border bg-background p-3 font-mono text-xs leading-relaxed text-foreground',
              ),
            wrapLines ? 'whitespace-pre-wrap break-all' : 'whitespace-pre',
          )}
          data-testid="json-pretty-container"
        >
          {tokenizeJson(value, searchQuery, activeMatchIndex, matchRefs)}
        </pre>
      )}
    </div>
  );
}

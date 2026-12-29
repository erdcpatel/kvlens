/// <reference lib="webworker" />

export interface WorkerKeyInput {
  name: string;
  type: string;
  ttl: number;
}

export interface NamespaceBreakdownItem {
  prefix: string;
  count: number;
  pct: number;
  persistentCount: number;
}

export interface HygieneIssue {
  category: 'whitespace' | 'double_delimiter' | 'trailing_delimiter' | 'long_key' | 'no_ttl';
  label: string;
  count: number;
  samples: string[];
}

export interface WorkerAnalysisResult {
  totalKeys: number;
  namespaces: NamespaceBreakdownItem[];
  hygiene: HygieneIssue[];
  durationMs: number;
}

interface WorkerRequest {
  keys: WorkerKeyInput[];
  delimiters: string[];
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const start = performance.now();
  const { keys, delimiters } = event.data;
  const sortedDelims = [...(delimiters.length ? delimiters : [':'])].sort(
    (a, b) => b.length - a.length,
  );

  const prefixCounts = new Map<string, { count: number; persistent: number }>();

  const whitespaceSamples: string[] = [];
  let whitespaceCount = 0;
  const doubleDelimSamples: string[] = [];
  let doubleDelimCount = 0;
  const trailingDelimSamples: string[] = [];
  let trailingDelimCount = 0;
  const longKeySamples: string[] = [];
  let longKeyCount = 0;
  const noTtlSamples: string[] = [];
  let noTtlCount = 0;

  for (const item of keys) {
    const name = item.name;

    // Namespace prefix (first delimiter match)
    let firstIdx = -1;
    let firstDelim = '';
    for (const d of sortedDelims) {
      const idx = name.indexOf(d);
      if (idx !== -1 && (firstIdx === -1 || idx < firstIdx)) {
        firstIdx = idx;
        firstDelim = d;
      }
    }
    const prefix = firstIdx > 0 ? `${name.slice(0, firstIdx)}${firstDelim}*` : '(root)';
    const entry = prefixCounts.get(prefix) ?? { count: 0, persistent: 0 };
    entry.count += 1;
    if (item.ttl === -1) entry.persistent += 1;
    prefixCounts.set(prefix, entry);

    // Hygiene linting
    if (/\s/.test(name)) {
      whitespaceCount += 1;
      if (whitespaceSamples.length < 10) whitespaceSamples.push(name);
    }
    if (sortedDelims.some((d) => name.includes(`${d}${d}`))) {
      doubleDelimCount += 1;
      if (doubleDelimSamples.length < 10) doubleDelimSamples.push(name);
    }
    if (sortedDelims.some((d) => name.endsWith(d))) {
      trailingDelimCount += 1;
      if (trailingDelimSamples.length < 10) trailingDelimSamples.push(name);
    }
    if (name.length > 128) {
      longKeyCount += 1;
      if (longKeySamples.length < 10) longKeySamples.push(name);
    }
    if (item.ttl === -1) {
      noTtlCount += 1;
      if (noTtlSamples.length < 10) noTtlSamples.push(name);
    }
  }

  const total = keys.length || 1;
  const namespaces: NamespaceBreakdownItem[] = Array.from(prefixCounts.entries())
    .map(([prefix, stats]) => ({
      prefix,
      count: stats.count,
      pct: Math.round((stats.count / total) * 1000) / 10,
      persistentCount: stats.persistent,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 50);

  const hygiene: HygieneIssue[] = [
    {
      category: 'whitespace',
      label: 'Keys containing whitespace',
      count: whitespaceCount,
      samples: whitespaceSamples,
    },
    {
      category: 'double_delimiter',
      label: 'Empty segments / double delimiters',
      count: doubleDelimCount,
      samples: doubleDelimSamples,
    },
    {
      category: 'trailing_delimiter',
      label: 'Trailing delimiter',
      count: trailingDelimCount,
      samples: trailingDelimSamples,
    },
    {
      category: 'long_key',
      label: 'Long key names (> 128 chars)',
      count: longKeyCount,
      samples: longKeySamples,
    },
    {
      category: 'no_ttl',
      label: 'Persistent keys (no TTL)',
      count: noTtlCount,
      samples: noTtlSamples,
    },
  ];

  const result: WorkerAnalysisResult = {
    totalKeys: keys.length,
    namespaces,
    hygiene,
    durationMs: Math.round((performance.now() - start) * 10) / 10,
  };

  self.postMessage(result);
};

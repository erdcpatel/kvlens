import type { ReactNode } from 'react';

const JSON_TOKEN_RE =
  /("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g;

function tokenizeJson(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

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
        {token}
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

export function JsonViewer({ value, className }: { value: string; className?: string }) {
  return (
    <pre
      className={
        className ??
        'max-h-[60vh] overflow-auto rounded-md border border-border bg-background p-3 font-mono text-xs leading-relaxed text-foreground'
      }
    >
      {tokenizeJson(value)}
    </pre>
  );
}

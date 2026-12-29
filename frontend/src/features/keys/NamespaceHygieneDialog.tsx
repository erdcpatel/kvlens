import { AlertCircle, Layers, Loader2, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useKeysStore } from './keys-store';
import type { WorkerAnalysisResult } from './keys-worker';

export interface NamespaceHygieneDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function NamespaceHygieneDialog({ open, onOpenChange }: NamespaceHygieneDialogProps) {
  const keys = useKeysStore((s) => s.keys);
  const delimiters = useKeysStore((s) => s.delimiters);
  const setSearchQuery = useKeysStore((s) => s.setSearchQuery);
  const setSearchScope = useKeysStore((s) => s.setSearchScope);

  const [tab, setTab] = useState<'namespaces' | 'hygiene'>('namespaces');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<WorkerAnalysisResult | null>(null);

  useEffect(() => {
    if (!open) return;
    setLoading(true);

    const worker = new Worker(new URL('./keys-worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<WorkerAnalysisResult>) => {
      setResult(event.data);
      setLoading(false);
      worker.terminate();
    };
    worker.onerror = () => {
      setLoading(false);
      worker.terminate();
    };
    worker.postMessage({
      keys: keys.map((k) => ({ name: k.name, type: k.type, ttl: k.ttl })),
      delimiters,
    });

    return () => {
      worker.terminate();
    };
  }, [open, keys, delimiters]);

  const applyPrefixFilter = (prefix: string) => {
    if (prefix === '(root)') return;
    setSearchScope('local');
    setSearchQuery(prefix);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[85vh] max-w-2xl overflow-hidden flex flex-col"
        data-testid="namespace-hygiene-dialog"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Layers className="size-4 text-primary" />
            <span>Keyspace Namespace & Hygiene Studio</span>
          </DialogTitle>
          <DialogDescription>
            Analyzes {formatNumber(keys.length)} loaded keys in a background Web Worker with zero
            Redis cluster queries.
            {result ? ` Computed in ${result.durationMs}ms.` : ''}
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-1 border-b border-border pb-2">
          <Button
            type="button"
            variant={tab === 'namespaces' ? 'secondary' : 'ghost'}
            size="sm"
            className="h-7 text-xs"
            onClick={() => setTab('namespaces')}
          >
            Namespaces ({result?.namespaces.length ?? 0})
          </Button>
          <Button
            type="button"
            variant={tab === 'hygiene' ? 'secondary' : 'ghost'}
            size="sm"
            className="h-7 text-xs"
            onClick={() => setTab('hygiene')}
          >
            Hygiene Audit
          </Button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto py-1">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-xs text-muted-foreground">
              <Loader2 className="mr-2 size-4 animate-spin text-primary" />
              Running Web Worker analysis...
            </div>
          ) : !result ? null : tab === 'namespaces' ? (
            <div className="space-y-1.5">
              {result.namespaces.map((ns) => (
                <div
                  key={ns.prefix}
                  className="flex items-center gap-3 rounded-md border border-border/70 bg-card/60 px-3 py-2 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => applyPrefixFilter(ns.prefix)}
                    className={cn(
                      'min-w-0 flex-1 truncate text-left font-mono font-medium text-foreground',
                      ns.prefix !== '(root)' && 'hover:text-primary cursor-pointer',
                    )}
                    title="Click to filter Keys Browser by this prefix"
                  >
                    {ns.prefix}
                  </button>
                  <div className="w-28">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${Math.min(100, ns.pct)}%` }}
                      />
                    </div>
                  </div>
                  <span className="w-12 text-right font-mono text-[11px] text-muted-foreground">
                    {ns.pct}%
                  </span>
                  <Badge variant="outline" className="w-16 justify-center font-mono text-[10px]">
                    {formatNumber(ns.count)}
                  </Badge>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-2.5">
              {result.hygiene.map((issue) => (
                <div
                  key={issue.category}
                  className="rounded-md border border-border/70 bg-card/60 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {issue.count > 0 ? (
                        <AlertCircle className="size-4 text-amber-600 dark:text-amber-400" />
                      ) : (
                        <ShieldCheck className="size-4 text-emerald-600 dark:text-emerald-400" />
                      )}
                      <span className="font-medium text-foreground">{issue.label}</span>
                    </div>
                    <Badge variant={issue.count > 0 ? 'warning' : 'success'}>
                      {formatNumber(issue.count)}
                    </Badge>
                  </div>
                  {issue.samples.length > 0 ? (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {issue.samples.slice(0, 6).map((sample) => (
                        <code
                          key={sample}
                          className="max-w-full truncate rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                        >
                          {sample}
                        </code>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

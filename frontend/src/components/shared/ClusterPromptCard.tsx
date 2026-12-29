import type { LucideIcon } from 'lucide-react';
import { Loader2 } from 'lucide-react';
import { EnvBadge } from '@/components/shared/EnvBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

export interface ClusterPromptCardProps {
  icon: LucideIcon;
  title: string;
  description: string;
  ctaLabel: string;
  connectionName?: string | null;
  endpoint?: string | null;
  env?: string | null;
  loading?: boolean;
  disabled?: boolean;
  onAction: () => void;
  testId?: string;
}

/**
 * Shared Target Cluster Prompt Card enforcing Rule 6 (Zero Auto-Command Firing on Cluster Switch).
 * Displayed by Memory, Slowlog, Clients, Topology, Benchmark, and Pub/Sub tabs until the user clicks CTA.
 */
export function ClusterPromptCard({
  icon: Icon,
  title,
  description,
  ctaLabel,
  connectionName,
  endpoint,
  env,
  loading = false,
  disabled = false,
  onAction,
  testId = 'cluster-prompt-card',
}: ClusterPromptCardProps) {
  return (
    <div className="flex flex-1 items-center justify-center p-6" data-testid={testId}>
      <Card className="w-full max-w-lg border-border/80 bg-card/80 backdrop-blur-sm">
        <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
          <div className="flex size-12 items-center justify-center rounded-xl border border-primary/25 bg-primary/10 text-primary">
            <Icon className="size-6" />
          </div>

          <div className="space-y-1.5">
            <h3 className="text-base font-semibold text-foreground">{title}</h3>
            <p className="text-xs leading-relaxed text-muted-foreground">{description}</p>
          </div>

          {connectionName ? (
            <div className="flex flex-wrap items-center justify-center gap-2 rounded-md border border-border bg-muted/60 px-3 py-1.5 text-xs">
              <span className="font-medium text-foreground">{connectionName}</span>
              {endpoint ? (
                <span className="font-mono text-[11px] text-muted-foreground">{endpoint}</span>
              ) : null}
              <EnvBadge env={env} />
            </div>
          ) : null}

          <Button
            type="button"
            size="lg"
            disabled={disabled || loading || !connectionName}
            onClick={onAction}
            data-testid={`${testId}-cta`}
          >
            {loading ? <Loader2 className="size-4 animate-spin" /> : null}
            <span>{loading ? 'Loading...' : ctaLabel}</span>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

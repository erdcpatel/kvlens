import { Database } from 'lucide-react';
import { ClusterPromptCard } from '@/components/shared/ClusterPromptCard';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';

export function App() {
  return (
    <TooltipProvider delayDuration={250}>
      <div className="flex h-full min-h-screen flex-col bg-background text-foreground">
        <header className="flex h-12 items-center justify-between border-b border-border bg-surface px-4">
          <div className="flex items-center gap-2.5">
            <img src="/kvlens-icon.svg" alt="KVLens" className="size-6" />
            <span className="text-sm font-semibold tracking-tight">KVLens</span>
            <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
              React + TS Scaffold
            </span>
          </div>
        </header>
        <main className="flex flex-1 flex-col">
          <ClusterPromptCard
            icon={Database}
            title="KVLens React Workbench Ready"
            description="Phase 0 foundation initialized: React 19, TypeScript, Tailwind CSS v4, shadcn/ui, OpenAPI types, and connId-scoped lifecycle."
            ctaLabel="Phase 1 App Shell Next"
            connectionName="Scaffold"
            endpoint="localhost:6379"
            env="LOCAL"
            disabled
            onAction={() => {}}
          />
        </main>
      </div>
      <Toaster />
    </TooltipProvider>
  );
}

export default App;

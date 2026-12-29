import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { AppShell } from '@/features/layout/AppShell';

export function App() {
  return (
    <TooltipProvider delayDuration={250}>
      <AppShell />
      <Toaster />
    </TooltipProvider>
  );
}

export default App;

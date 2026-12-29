import { Toaster as Sonner, type ToasterProps } from 'sonner';

export function Toaster({ ...props }: ToasterProps) {
  return (
    <Sonner
      theme="dark"
      position="bottom-right"
      richColors
      closeButton
      toastOptions={{
        classNames: {
          toast:
            'group border border-border bg-card/95 backdrop-blur-md text-foreground shadow-xl text-xs',
          description: 'text-muted-foreground',
        },
      }}
      {...props}
    />
  );
}

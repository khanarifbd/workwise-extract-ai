import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { publishedVersionIsNewer } from '@/lib/appVersion';

const CHECK_EVERY_MS = 2 * 60 * 1000;

/**
 * Shows a bar when a newer version has been published than the one this tab is
 * running. It never reloads by itself, so a photo upload or sign-off in
 * progress is not interrupted.
 */
export function NewVersionNotice() {
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    if (!import.meta.env.PROD || available) return;
    let stopped = false;
    const check = async () => {
      if (document.visibilityState !== 'visible') return;
      if (await publishedVersionIsNewer()) {
        if (!stopped) setAvailable(true);
      }
    };
    const timer = window.setInterval(check, CHECK_EVERY_MS);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    check();
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
    };
  }, [available]);

  if (!available) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-1/2 z-[100] flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3 text-card-foreground shadow-lg"
    >
      <p className="text-sm font-medium">A newer version of the Genie is ready.</p>
      <Button size="sm" className="min-h-[40px] shrink-0" onClick={() => window.location.reload()}>
        <RefreshCw className="mr-2 h-4 w-4" />
        Update now
      </Button>
    </div>
  );
}

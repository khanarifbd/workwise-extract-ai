import { useState } from 'react';
import { DoorClosed, Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { validateNonAccessReason } from '@/lib/nonAccess';

interface NonAccessModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  jobNumber: string;
  address?: string;
  initialReason?: string;
  pendingPhotosCount?: number;
  onSubmit: (reason: string) => Promise<void>;
}

export function NonAccessModal({
  open,
  onOpenChange,
  jobNumber,
  address,
  initialReason = '',
  pendingPhotosCount = 0,
  onSubmit,
}: NonAccessModalProps) {
  const [reason, setReason] = useState(initialReason);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateNonAccessReason(reason);
    if (check.ok === false) {
      setError(check.error);
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await onSubmit(check.reason);
      onOpenChange(false);
    } catch (err: any) {
      setError(err?.message || 'Could not log Non-Access. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!submitting) onOpenChange(next); }}>
      <DialogContent className="max-w-[calc(100vw-1.5rem)] rounded-xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-rose-600 dark:text-rose-400">
            <DoorClosed className="h-5 w-5" />
            Log Non-Access
          </DialogTitle>
          <DialogDescription>
            Job #{jobNumber}{address ? ` · ${address}` : ''}. This flags the job immediately in the Genie for abortive costs and returns you to your job list.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label htmlFor="non-access-reason" className="text-xs font-semibold text-foreground block mb-1.5">
              Supporting description <span className="text-rose-600">*</span>
            </label>
            <Textarea
              id="non-access-reason"
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g. Knocked and called tenant twice with no answer. Calling card left through letterbox at 09:40."
              rows={4}
              className="text-sm"
              disabled={submitting}
              autoFocus
            />
            {pendingPhotosCount > 0 && (
              <p className="text-[11px] text-muted-foreground mt-1.5">
                {pendingPhotosCount} newly uploaded photo{pendingPhotosCount === 1 ? '' : 's'} will be attached automatically.
              </p>
            )}
            {error && (
              <p className="text-xs text-destructive font-medium mt-1.5" role="alert">
                {error}
              </p>
            )}
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={submitting} className="h-11">
              Cancel
            </Button>
            <Button type="submit" disabled={submitting} className="h-11 bg-rose-600 hover:bg-rose-700 text-white font-semibold">
              {submitting ? (
                <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Logging...</>
              ) : (
                'Log Non-Access & Next Job'
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
import { useMemo, useState } from 'react';
import { format, addMonths } from 'date-fns';
import { FolderInput, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import type { MoveTarget } from '@/lib/jobUploads';

interface FolderCategory { id: string; name: string; color?: string | null }

interface MoveToFolderDialogProps {
  open: boolean;
  /** What is being moved, e.g. "12 jobs" or "this upload (306 jobs)". */
  what: string;
  categories: FolderCategory[];
  currentCategoryId?: string | null;
  onMove: (target: MoveTarget) => Promise<void>;
  onClose: () => void;
}

const KEEP = 'keep';

/** Pick the folder to move jobs to: a category, a month folder, or both. */
export const MoveToFolderDialog = ({ open, what, categories, currentCategoryId, onMove, onClose }: MoveToFolderDialogProps) => {
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [month, setMonth] = useState<string>(KEEP);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Month folders: next month back to a year ago.
  const months = useMemo(() => {
    const start = addMonths(new Date(), 1);
    return Array.from({ length: 14 }, (_, i) => {
      const d = addMonths(start, -i);
      return { key: format(d, 'yyyy-MM'), label: format(d, 'MMMM yyyy') };
    });
  }, []);

  const chosenCategory = categoryId && categoryId !== currentCategoryId ? categoryId : null;
  const chosenMonth = month !== KEEP ? month : null;
  const nothingChosen = !chosenCategory && !chosenMonth;

  const move = async () => {
    setBusy(true);
    setError(null);
    try {
      await onMove({ categoryId: chosenCategory, month: chosenMonth });
      setCategoryId(null); setMonth(KEEP);
      onClose();
    } catch (e: any) {
      setError(e?.message || 'The jobs could not be moved. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
      <DialogContent className="sm:max-w-md z-[210]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><FolderInput className="w-4 h-4 text-primary" /> Move to folder</DialogTitle>
          <DialogDescription>Choose where to move {what}. Sub-jobs move with their main job.</DialogDescription>
        </DialogHeader>

        {error && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}

        <div className="space-y-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1.5">Category</p>
            <div className="max-h-56 overflow-y-auto space-y-1 pr-1" role="radiogroup" aria-label="Category">
              {categories.map((cat) => {
                const isCurrent = cat.id === currentCategoryId;
                const isChosen = (categoryId ?? currentCategoryId) === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="radio"
                    aria-checked={isChosen}
                    onClick={() => setCategoryId(cat.id)}
                    className={cn(
                      'w-full flex items-center gap-3 px-3 py-2 rounded-lg border text-left text-sm transition-colors',
                      isChosen ? 'border-primary bg-primary/10' : 'border-border hover:bg-muted',
                    )}
                  >
                    <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: cat.color || 'hsl(var(--muted-foreground))' }} />
                    <span className="font-medium flex-1 truncate">{cat.name}</span>
                    {isCurrent && <span className="text-xs text-muted-foreground">where it is now</span>}
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1.5">Month folder</p>
            <Select value={month} onValueChange={setMonth}>
              <SelectTrigger aria-label="Month folder"><SelectValue /></SelectTrigger>
              <SelectContent className="z-[220]">
                <SelectItem value={KEEP}>Keep the month it is in</SelectItem>
                {months.map((m) => <SelectItem key={m.key} value={m.key}>{m.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button disabled={busy || nothingChosen} onClick={move} className="gap-1.5">
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            Move
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

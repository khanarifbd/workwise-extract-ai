import { useCallback, useEffect, useState } from 'react';
import { format } from 'date-fns';
import { AlertTriangle, FolderInput, History, Loader2, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import { JobUpload, listUploads, moveUpload, undoUpload } from '@/lib/jobUploads';
import { MoveToFolderDialog } from '@/components/MoveToFolderDialog';

interface UploadCategory { id: string; name: string; color?: string | null }

interface UploadHistoryDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  categories: UploadCategory[];
  /** Called after an upload was undone or moved, to reload the job list. */
  onChanged: () => void;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export const describeUpload = (u: JobUpload) => {
  const subs = u.jobCount - u.mainCount;
  return subs > 0 ? `${plural(u.mainCount, 'main job')} with ${plural(subs, 'sub-job')}` : plural(u.jobCount, 'job');
};

/** Recent uploads, newest first, each with Undo and Move to folder. */
export const UploadHistoryDialog = ({ isOpen, onOpenChange, categories, onChanged }: UploadHistoryDialogProps) => {
  const { toast } = useToast();
  const [uploads, setUploads] = useState<JobUpload[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toUndo, setToUndo] = useState<JobUpload | null>(null);
  const [toMove, setToMove] = useState<JobUpload | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try { setUploads(await listUploads()); }
    catch (e: any) { setError(e?.message || 'The uploads could not be loaded.'); setUploads([]); }
  }, []);

  useEffect(() => { if (isOpen) { setUploads(null); void load(); } }, [isOpen, load]);

  const categoryName = (id: string | null) => categories.find((c) => c.id === id)?.name ?? 'Another category';

  const undo = async (upload: JobUpload) => {
    setBusyId(upload.id);
    try {
      const removed = await undoUpload(upload.id);
      toast({ title: 'Upload undone', description: `${plural(removed, 'job')} removed from ${categoryName(upload.categoryId)}.` });
      onChanged();
      await load();
    } catch (e: any) {
      toast({ title: 'Undo failed', description: e?.message || 'The upload could not be undone.', variant: 'destructive' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <Dialog open={isOpen} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col gap-3">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><History className="w-4 h-4 text-primary" /> Uploads</DialogTitle>
            <DialogDescription>
              Every upload, newest first. Undo one to remove the jobs it created, or move it to another folder.
            </DialogDescription>
          </DialogHeader>

          {error && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}

          <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
            {uploads === null && (
              <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground" role="status">
                <Loader2 className="w-4 h-4 animate-spin" /> Loading uploads
              </div>
            )}
            {uploads?.length === 0 && !error && (
              <p className="py-10 text-center text-sm text-muted-foreground">
                No uploads to undo yet. Uploads made from now on are listed here.
              </p>
            )}
            {uploads?.map((upload, index) => (
              <div key={upload.id} data-testid="upload-row" className="rounded-lg border border-border bg-card p-3 flex flex-wrap items-center gap-3">
                <div className="flex-1 min-w-[14rem]">
                  <p className="text-sm font-semibold">
                    {describeUpload(upload)} <span className="font-normal text-muted-foreground">in {categoryName(upload.categoryId)}</span>
                    {index === 0 && <span className="ml-2 rounded bg-primary/10 text-primary px-1.5 py-0.5 text-[11px] font-medium">Latest</span>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {format(upload.createdAt, 'd MMM yyyy, HH:mm')}
                    {upload.createdByEmail ? ` · ${upload.createdByEmail}` : ''}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">
                    {upload.label ? `${upload.label} · ` : ''}starts with #{upload.firstJobNumber}{upload.firstAddress ? `, ${upload.firstAddress}` : ''}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" className="gap-1.5" disabled={busyId === upload.id} onClick={() => setToMove(upload)}>
                    <FolderInput className="w-3.5 h-3.5" /> Move to folder
                  </Button>
                  <Button variant="outline" size="sm" className="gap-1.5 border-destructive/50 text-destructive hover:bg-destructive/10" disabled={busyId === upload.id} onClick={() => setToUndo(upload)}>
                    {busyId === upload.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Undo2 className="w-3.5 h-3.5" />} Undo upload
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!toUndo} onOpenChange={(o) => { if (!o) setToUndo(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Undo this upload?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm text-muted-foreground">
                <p>
                  This removes {toUndo ? describeUpload(toUndo) : ''} from {categoryName(toUndo?.categoryId ?? null)} for good, with everything added to them since.
                </p>
                {!!toUndo?.touchedCount && (
                  <p className="flex items-start gap-2 rounded-md border border-amber-500/50 bg-amber-500/10 px-3 py-2 text-amber-800 dark:text-amber-300">
                    <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                    <span>{plural(toUndo.touchedCount, 'job')} in this upload already {toUndo.touchedCount === 1 ? 'has' : 'have'} a team, a booking, photos or a sign-off. That work is removed too.</span>
                  </p>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep the jobs</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => { const u = toUndo; setToUndo(null); if (u) void undo(u); }}
            >
              Undo upload
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <MoveToFolderDialog
        open={!!toMove}
        what={toMove ? `this upload (${describeUpload(toMove)})` : ''}
        categories={categories}
        currentCategoryId={toMove?.categoryId}
        onClose={() => setToMove(null)}
        onMove={async (target) => {
          if (!toMove) return;
          await moveUpload(toMove.id, target);
          toast({ title: 'Upload moved', description: `${describeUpload(toMove)} moved${target.categoryId ? ` to ${categoryName(target.categoryId)}` : ''}.` });
          onChanged();
          await load();
        }}
      />
    </>
  );
};

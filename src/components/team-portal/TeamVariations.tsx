import { useState } from 'react';
import { CheckCircle2, ChevronRight, Loader2, Plus, Wrench } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { Job } from '@/types/job';
import { variationsOf } from '@/lib/subJobs';

interface TeamVariationsProps {
  job: Job;
  /** Every job on this team's list, to find the variations already added. */
  allJobs: Job[];
  isOnline: boolean;
  onCreate: (title: string, details: string) => Promise<Job>;
  onOpenJob: (job: Job) => void;
}

/**
 * Extra work found on site. Each variation is a job of its own, with its own
 * number, photos, certificates, notes and sign-off, filed under the main job.
 */
export const TeamVariations = ({ job, allJobs, isOnline, onCreate, onOpenJob }: TeamVariationsProps) => {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [problem, setProblem] = useState('');
  const [saving, setSaving] = useState(false);
  const variations = variationsOf(job, allJobs);

  const submit = async () => {
    if (title.trim().length < 2) {
      setProblem('Give the variation a short title, for example "Replace rotten door frame".');
      return;
    }
    setSaving(true);
    setProblem('');
    try {
      const created = await onCreate(title.trim(), details.trim());
      setOpen(false);
      setTitle('');
      setDetails('');
      toast({ title: 'Variation added', description: `#${created.jobNumber} is ready for photos, notes and sign-off.` });
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'Could not add the variation. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-label="Variations" data-testid="team-variations">
      <Card className="overflow-hidden border-primary/40">
        <div className="flex items-center gap-2 bg-primary/10 px-3 py-2">
          <Wrench className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-bold">Variations{variations.length > 0 ? ` (${variations.length})` : ''}</h3>
        </div>
        <CardContent className="space-y-3 p-3">
          <p className="text-xs text-muted-foreground">
            Found extra work? Add it as a variation. It gets its own job number, photos, certificates, notes and sign-off.
          </p>

          {variations.length > 0 && (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {variations.map((variation) => {
                const done = variation.status === 'complete' || variation.isCompleted;
                const photoCount = (variation.attachments || []).filter((a) => a.type === 'image').length;
                return (
                  <li key={variation.id}>
                    <button
                      type="button"
                      data-testid="variation-line"
                      onClick={() => onOpenJob(variation)}
                      className="flex min-h-[52px] w-full items-center gap-2 px-3 py-2 text-left active:bg-muted/60"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-mono text-[11px] font-bold text-primary">#{variation.jobNumber}</p>
                        <p className="truncate text-sm font-semibold">{variation.name}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {done ? 'Signed off' : 'Not finished'} · {photoCount} photo{photoCount === 1 ? '' : 's'}
                        </p>
                      </div>
                      {done && <CheckCircle2 className="h-4 w-4 flex-shrink-0 text-[hsl(var(--success))]" />}
                      <ChevronRight className="h-4 w-4 flex-shrink-0 text-muted-foreground" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <Button type="button" className="h-11 w-full font-semibold" disabled={!isOnline} onClick={() => setOpen(true)}>
            <Plus className="mr-1 h-4 w-4" /> Add variation
          </Button>
          {!isOnline && <p className="text-center text-[11px] text-muted-foreground">You need a connection to add a variation.</p>}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={(next) => { if (!saving) setOpen(next); }}>
        <DialogContent className="max-w-[calc(100vw-1.5rem)] rounded-xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add variation</DialogTitle>
            <DialogDescription>Extra work at {job.address || 'this job'}. It is filed under job #{job.jobNumber}.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="variation-title">What is the extra work?</Label>
              <Input
                id="variation-title"
                value={title}
                maxLength={120}
                placeholder="e.g. Replace rotten door frame"
                onChange={(e) => { setTitle(e.target.value); setProblem(''); }}
                className="h-11"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="variation-details">Details (optional)</Label>
              <Textarea
                id="variation-details"
                value={details}
                maxLength={4000}
                rows={4}
                placeholder="Where it is, what needs doing, materials needed"
                onChange={(e) => setDetails(e.target.value)}
              />
            </div>
            {problem && <p role="alert" className="text-sm font-medium text-destructive">{problem}</p>}
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" className="h-11" disabled={saving} onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="button" className="h-11 font-semibold" disabled={saving} onClick={submit}>
              {saving ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Plus className="mr-1 h-4 w-4" />}
              Add variation
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
};

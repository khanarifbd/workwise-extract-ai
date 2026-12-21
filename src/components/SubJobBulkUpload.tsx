import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle, CheckCircle2, ChevronDown, ChevronRight, CornerDownRight, Download, Eye,
  FileSpreadsheet, FileText, Loader2, Plus, Trash2, Undo2, Upload,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Progress } from '@/components/ui/progress';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { extractPdfItemsByPage, extractPdfLinesByPage } from '@/lib/pdfUtils';
import { stitchTiledPages } from '@/lib/pdfTable';
import { readSpreadsheetRows, rowsToText } from '@/lib/spreadsheet';
import {
  ImportedMainJob, chunkText, normaliseImportedJobs, parseSubJobRows,
  EXAMPLE_HEADINGS, EXAMPLE_ROWS,
} from '@/lib/subJobImport';
import { cn } from '@/lib/utils';

export interface SubJobImportSummary {
  mainsCreated: number;
  mainsReused: number;
  subsCreated: number;
  subsSkipped: number;
  problems: string[];
  /** The upload the jobs were recorded under, to undo it. */
  uploadId?: string | null;
}

interface SubJobBulkUploadProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  /** What a sub-job is called in this category, e.g. "door". */
  label: string;
  categoryName: string;
  onImport: (jobs: ImportedMainJob[], onProgress: (done: number, total: number) => void, fileLabel?: string) => Promise<SubJobImportSummary>;
  /** Remove everything an upload created. */
  onUndo?: (uploadId: string) => Promise<void>;
  /** Files dropped on the page's main upload box: read straight away. */
  initialFiles?: File[];
}

type Step = 'pick' | 'reading' | 'review' | 'creating' | 'done';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export const SubJobBulkUpload = ({ isOpen, onOpenChange, label, categoryName, onImport, onUndo, initialFiles }: SubJobBulkUploadProps) => {
  const Label = label.charAt(0).toUpperCase() + label.slice(1);
  const inputRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>('pick');
  const [status, setStatus] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [jobs, setJobs] = useState<ImportedMainJob[]>([]);
  const [isExample, setIsExample] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set());
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [summary, setSummary] = useState<SubJobImportSummary | null>(null);
  const [dragging, setDragging] = useState(false);
  const [fileLabel, setFileLabel] = useState('');
  const [undoing, setUndoing] = useState(false);

  const reset = () => {
    setStep('pick'); setStatus(''); setError(null); setJobs([]); setIsExample(false);
    setCollapsed(new Set()); setProgress({ done: 0, total: 0 }); setSummary(null);
  };

  const close = (open: boolean) => {
    if (!open && (step === 'reading' || step === 'creating')) return; // never abandon work half-way
    if (!open && step === 'done') reset();
    onOpenChange(open);
  };

  const organiseWithAI = async (text: string, fileName: string): Promise<Partial<ImportedMainJob>[]> => {
    const chunks = chunkText(text);
    const found: Partial<ImportedMainJob>[] = [];
    for (let i = 0; i < chunks.length; i++) {
      setStatus(chunks.length > 1 ? `Reading ${fileName}: part ${i + 1} of ${chunks.length}` : `Reading ${fileName}`);
      const { data, error: fnError } = await supabase.functions.invoke('parse-sub-job-list', {
        body: { text: chunks[i], label },
      });
      if (fnError || !data?.success) {
        let message = data?.error as string | undefined;
        if (!message && fnError) {
          try { message = (await (fnError as any).context?.json?.())?.error; } catch { /* ignore */ }
        }
        throw new Error(message || `${fileName} could not be read. Please try again.`);
      }
      found.push(...(data.jobs || []));
    }
    return found;
  };

  const readFiles = async (files: File[]) => {
    if (!files.length) return;
    setError(null);
    setIsExample(false);
    setFileLabel(files.map((f) => f.name).join(', '));
    setStep('reading');
    try {
      const found: Partial<ImportedMainJob>[] = [];
      for (const file of files) {
        const name = file.name.toLowerCase();
        setStatus(`Opening ${file.name}`);
        if (name.endsWith('.pdf') || file.type === 'application/pdf') {
          // A spreadsheet saved as a PDF is rebuilt into its table and read
          // like the spreadsheet itself; any other PDF goes to the AI reader.
          const table = stitchTiledPages(await extractPdfItemsByPage(file));
          const direct = table ? parseSubJobRows(table, label) : null;
          if (direct?.recognised && direct.jobs.length) found.push(...direct.jobs);
          else {
            const pages = await extractPdfLinesByPage(file);
            found.push(...(await organiseWithAI(pages.join('\n'), file.name)));
          }
        } else if (name.endsWith('.xlsx') || name.endsWith('.csv') || name.endsWith('.xls')) {
          const rows = await readSpreadsheetRows(file);
          const direct = parseSubJobRows(rows, label);
          if (direct.recognised) found.push(...direct.jobs);
          else {
            // Headings we do not know: let the AI reader organise the rows.
            const text = rowsToText(rows);
            if (text.trim().length < 5) throw new Error(`${file.name} is empty.`);
            found.push(...(await organiseWithAI(text, file.name)));
          }
        } else {
          throw new Error(`${file.name} is not an Excel (.xlsx), CSV or PDF file.`);
        }
      }
      const tidy = normaliseImportedJobs(found, label);
      if (!tidy.length) throw new Error('No jobs were found in that file.');
      setJobs(tidy);
      // A long list opens folded, one line per main job.
      setCollapsed(tidy.length > 12 ? new Set(tidy.map((_, i) => i)) : new Set());
      setStep('review');
    } catch (e: any) {
      console.error('Sub-job list read failed', e);
      setError(e?.message || 'The file could not be read.');
      setStep('pick');
    } finally {
      setStatus('');
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  // Files handed over from the page's main upload box.
  const handedOver = useRef<File[] | null>(null);
  useEffect(() => {
    if (!isOpen || !initialFiles?.length || handedOver.current === initialFiles) return;
    handedOver.current = initialFiles;
    void readFiles(initialFiles);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialFiles]);

  const showExample = () => {
    setError(null);
    setJobs(parseSubJobRows([EXAMPLE_HEADINGS, ...EXAMPLE_ROWS], label).jobs);
    setCollapsed(new Set());
    setIsExample(true);
    setStep('review');
  };

  const downloadExample = async () => {
    const ExcelJS = (await import('exceljs')).default;
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Job list');
    sheet.addRow(EXAMPLE_HEADINGS).font = { bold: true };
    EXAMPLE_ROWS.forEach((r) => sheet.addRow(r));
    sheet.columns.forEach((col, i) => { col.width = [16, 38, 16, 16, 40, 22, 60][i] ?? 20; });
    const buffer = await workbook.xlsx.writeBuffer();
    const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `example-job-list-with-${label}s.xlsx`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const updateMain = (index: number, patch: Partial<ImportedMainJob>) =>
    setJobs((prev) => prev.map((j, i) => (i === index ? { ...j, ...patch } : j)));
  const updateSub = (index: number, subIndex: number, patch: { name?: string; description?: string }) =>
    setJobs((prev) => prev.map((j, i) => (i === index
      ? { ...j, subJobs: j.subJobs.map((s, si) => (si === subIndex ? { ...s, ...patch } : s)) }
      : j)));

  const totalSubs = jobs.reduce((n, j) => n + j.subJobs.length, 0);
  const missingAddress = jobs.filter((j) => !j.address.trim() && !j.jobNumber.trim()).length;

  const create = async () => {
    setError(null);
    setStep('creating');
    setProgress({ done: 0, total: jobs.length + totalSubs });
    try {
      const result = await onImport(normaliseImportedJobs(jobs, label), (done, total) => setProgress({ done, total }), fileLabel);
      setSummary(result);
      setStep('done');
    } catch (e: any) {
      console.error('Sub-job import failed', e);
      setError(e?.message || 'The jobs could not be created.');
      setStep('review');
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={close}>
      <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col gap-3">
        <DialogHeader>
          <DialogTitle>Upload job list with {label}s</DialogTitle>
          <DialogDescription>
            Upload an Excel sheet or a PDF job list for {categoryName}. Each address becomes a main job and every {label} under it
            becomes its own job that can be assigned, booked, photographed and signed off.
          </DialogDescription>
        </DialogHeader>

        {error && (
          <div role="alert" className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {step === 'pick' && (
          <div className="space-y-4 overflow-y-auto">
            <input
              ref={inputRef}
              type="file"
              multiple
              accept=".xlsx,.xls,.csv,.pdf,application/pdf"
              className="hidden"
              data-testid="sub-job-list-input"
              onChange={(e) => readFiles(Array.from(e.target.files || []))}
            />
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => { e.preventDefault(); setDragging(false); readFiles(Array.from(e.dataTransfer.files || [])); }}
              className={cn(
                'w-full rounded-lg border-2 border-dashed px-4 py-8 flex flex-col items-center gap-2 text-center transition-colors',
                dragging ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/60 hover:bg-muted/30',
              )}
            >
              <Upload className="w-7 h-7 text-muted-foreground" />
              <span className="text-sm font-medium">Drop an Excel sheet or PDF here, or click to choose</span>
              <span className="flex items-center gap-3 text-xs text-muted-foreground">
                <span className="flex items-center gap-1"><FileSpreadsheet className="w-3.5 h-3.5" /> .xlsx or .csv</span>
                <span className="flex items-center gap-1"><FileText className="w-3.5 h-3.5" /> .pdf</span>
              </span>
            </button>

            <div className="rounded-lg border border-border">
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-border">
                <div>
                  <p className="text-sm font-medium">How a spreadsheet should be laid out</p>
                  <p className="text-xs text-muted-foreground">
                    One row per {label}. Fill in the job number and address on the first row of each address and leave them blank on the rows under it.
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" className="gap-1.5" onClick={showExample}>
                    <Eye className="w-3.5 h-3.5" /> See the example
                  </Button>
                  <Button variant="outline" size="sm" className="gap-1.5" onClick={downloadExample}>
                    <Download className="w-3.5 h-3.5" /> Download example sheet
                  </Button>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-muted/50 text-left">
                      {EXAMPLE_HEADINGS.map((h) => <th key={h} className="px-2 py-1.5 font-semibold">{h}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {EXAMPLE_ROWS.slice(0, 5).map((row, i) => (
                      <tr key={i} className="border-t border-border">
                        {row.map((cell, c) => (
                          <td key={c} className={cn('px-2 py-1.5 align-top', c === 0 && 'whitespace-nowrap', !cell && 'text-muted-foreground/50')}>
                            {cell || '—'}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="px-3 py-2 border-t border-border text-xs text-muted-foreground">
                A list with one reference per row (for example a Job Number, Address and Scope column) also works: rows that share an address are put under one main job, and any other columns (costs, codes, flags) are kept as office-only notes that the phones do not show. A spreadsheet saved as a PDF is read the same way. Anything laid out differently is read by the AI reader. Either way you check the result before anything is created.
              </p>
            </div>
          </div>
        )}

        {step === 'reading' && (
          <div className="flex flex-col items-center gap-3 py-12" role="status">
            <Loader2 className="w-7 h-7 animate-spin text-primary" />
            <p className="text-sm font-medium">{status || 'Reading the list'}</p>
            <p className="text-xs text-muted-foreground">A long list can take a few minutes. Keep this window open.</p>
          </div>
        )}

        {(step === 'review' || step === 'creating') && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm" data-testid="sub-job-import-count">
                <span className="font-semibold">{plural(jobs.length, 'main job')}</span> with{' '}
                <span className="font-semibold">{plural(totalSubs, label)}</span>
                {isExample && <span className="ml-2 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 px-1.5 py-0.5 text-xs font-medium">Example only</span>}
              </p>
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" disabled={step === 'creating'} onClick={() => setCollapsed(collapsed.size ? new Set() : new Set(jobs.map((_, i) => i)))}>
                  {collapsed.size ? 'Expand all' : 'Collapse all'}
                </Button>
                <Button variant="ghost" size="sm" disabled={step === 'creating'} onClick={reset}>Start again</Button>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-1">
              {jobs.map((job, index) => {
                const isCollapsed = collapsed.has(index);
                return (
                  <div key={index} className="rounded-lg border border-border bg-card [content-visibility:auto] [contain-intrinsic-size:auto_96px]" data-testid="sub-job-import-main">
                    <div className="flex items-start gap-2 p-3">
                      <button
                        type="button"
                        aria-label={isCollapsed ? `Show ${label}s` : `Hide ${label}s`}
                        className="mt-1.5 text-muted-foreground hover:text-foreground"
                        onClick={() => setCollapsed((prev) => { const next = new Set(prev); if (next.has(index)) next.delete(index); else next.add(index); return next; })}
                      >
                        {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>
                      <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <Input aria-label="Job number" placeholder="Job number (made automatically if blank)" className="sm:col-span-3 h-8 text-sm font-semibold" value={job.jobNumber} onChange={(e) => updateMain(index, { jobNumber: e.target.value })} />
                        <Input aria-label="Address" placeholder="Address" className="sm:col-span-4 h-8 text-sm" value={job.address} onChange={(e) => updateMain(index, { address: e.target.value })} />
                        <Input aria-label="Tenant" placeholder="Tenant" className="sm:col-span-2 h-8 text-sm" value={job.name} onChange={(e) => updateMain(index, { name: e.target.value })} />
                        <Input aria-label="Phone" placeholder="Phone" className="sm:col-span-3 h-8 text-sm" value={job.phoneNumber} onChange={(e) => updateMain(index, { phoneNumber: e.target.value })} />
                        <Textarea aria-label="Main description" placeholder="Overall description of the works at this address" rows={1} className="sm:col-span-12 min-h-8 text-sm" value={job.description} onChange={(e) => updateMain(index, { description: e.target.value })} />
                      </div>
                      <span className="mt-1.5 shrink-0 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 px-2 py-0.5 text-xs font-semibold">
                        {plural(job.subJobs.length, label)}
                      </span>
                      <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive" aria-label="Remove main job" disabled={step === 'creating'} onClick={() => setJobs((prev) => prev.filter((_, i) => i !== index))}>
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                    {!isCollapsed && (
                      <div className="border-t border-border bg-amber-50/60 dark:bg-amber-950/20 border-l-4 border-l-amber-500 px-3 py-2 space-y-2">
                        {job.subJobs.map((sub, subIndex) => (
                          <div key={subIndex} className="flex items-start gap-2" data-testid="sub-job-import-sub">
                            <CornerDownRight className="w-4 h-4 mt-2 shrink-0 text-amber-600" />
                            <Input aria-label={`${Label} name`} placeholder={`${Label} name`} className="h-8 text-sm w-32 sm:w-48 shrink-0 bg-background" value={sub.name} onChange={(e) => updateSub(index, subIndex, { name: e.target.value })} />
                            <div className="flex-1 min-w-0 space-y-1">
                              <Textarea aria-label={`${Label} description`} placeholder="Works for this one" rows={1} className="min-h-8 text-sm bg-background" value={sub.description} onChange={(e) => updateSub(index, subIndex, { description: e.target.value })} />
                              {sub.notes && (
                                <p className="text-[11px] leading-snug text-muted-foreground" data-testid="sub-job-import-notes">
                                  <span className="font-medium">Office only (not shown on phones):</span> {sub.notes.split('\n').join(' · ')}
                                </p>
                              )}
                            </div>
                            <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive" aria-label={`Remove ${label}`} disabled={step === 'creating'} onClick={() => updateMain(index, { subJobs: job.subJobs.filter((_, si) => si !== subIndex) })}>
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        ))}
                        <Button variant="ghost" size="sm" className="gap-1.5 text-amber-700 dark:text-amber-400" disabled={step === 'creating'} onClick={() => updateMain(index, { subJobs: [...job.subJobs, { name: `${Label} ${job.subJobs.length + 1}`, description: '' }] })}>
                          <Plus className="w-3.5 h-3.5" /> Add {label}
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {step === 'creating' && (
              <div className="space-y-1" role="status">
                <Progress value={progress.total ? (progress.done / progress.total) * 100 : 0} />
                <p className="text-xs text-muted-foreground">Creating {progress.done} of {progress.total}. Keep this window open.</p>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
              <p className="text-xs text-muted-foreground">
                {isExample
                  ? 'This is made-up data to show the layout. Upload your own list to create jobs.'
                  : missingAddress
                    ? `${plural(missingAddress, 'main job')} has no job number or address. Fill one in or remove it.`
                    : `Nothing is created until you press Create. A job number already in ${categoryName} gets the new ${label}s added to it.`}
              </p>
              <div className="flex gap-2">
                <Button variant="outline" disabled={step === 'creating'} onClick={() => close(false)}>Close</Button>
                <Button disabled={isExample || step === 'creating' || !jobs.length || missingAddress > 0} onClick={create} className="gap-1.5">
                  {step === 'creating' && <Loader2 className="w-4 h-4 animate-spin" />}
                  Create {plural(jobs.length, 'main job')} and {plural(totalSubs, label)}
                </Button>
              </div>
            </div>
          </>
        )}

        {step === 'done' && summary && (
          <div className="space-y-3 py-4">
            <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="w-5 h-5" />
              <p className="text-sm font-semibold" data-testid="sub-job-import-result">
                {plural(summary.mainsCreated, 'main job')} and {plural(summary.subsCreated, label)} created
              </p>
            </div>
            <ul className="text-sm text-muted-foreground list-disc pl-5 space-y-1">
              {summary.mainsReused > 0 && <li>{plural(summary.mainsReused, 'main job')} already existed, so the new {label}s were added to {summary.mainsReused === 1 ? 'it' : 'them'}.</li>}
              {summary.subsSkipped > 0 && <li>{plural(summary.subsSkipped, label)} skipped because {summary.subsSkipped === 1 ? 'it was' : 'they were'} already there.</li>}
            </ul>
            {summary.problems.length > 0 && (
              <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive space-y-1">
                <p className="font-semibold">Not created:</p>
                <ul className="list-disc pl-5">{summary.problems.map((p, i) => <li key={i}>{p}</li>)}</ul>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              {onUndo && summary.uploadId && summary.mainsCreated + summary.subsCreated > 0 ? (
                <Button
                  variant="outline"
                  className="gap-1.5 border-destructive/50 text-destructive hover:bg-destructive/10"
                  disabled={undoing}
                  onClick={async () => {
                    setUndoing(true);
                    try { await onUndo(summary.uploadId!); reset(); onOpenChange(false); }
                    catch (e: any) { setError(e?.message || 'The upload could not be undone.'); }
                    finally { setUndoing(false); }
                  }}
                >
                  {undoing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Undo2 className="w-4 h-4" />}
                  Undo this upload
                </Button>
              ) : <span />}
              <Button disabled={undoing} onClick={() => close(false)}>Done</Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

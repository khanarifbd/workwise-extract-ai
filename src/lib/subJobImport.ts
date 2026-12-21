// Bulk upload of main jobs with their sub-jobs (for example one address with
// several doors). A spreadsheet with recognisable column headings is read
// directly; anything else (PDFs, free-form lists) is organised by the AI
// reader and then passed through the same clean-up.

import type { Job } from '@/types/job';

export interface ImportedSubJob {
  name: string;
  description: string;
  /** Everything else the list says about this one (costs, codes, flags):
   *  kept as office notes, which operatives do not see. */
  notes?: string;
}

export interface ImportedMainJob {
  jobNumber: string;
  name: string;
  phoneNumber: string;
  address: string;
  description: string;
  subJobs: ImportedSubJob[];
}

type Field = 'jobNumber' | 'address' | 'name' | 'phoneNumber' | 'mainDescription' | 'subName' | 'subDescription';

const HEADINGS: Record<Field, string[]> = {
  jobNumber: ['job number', 'job no', 'job num', 'job ref', 'job reference', 'job', 'order', 'order no', 'order number', 'works order', 'works order no', 'wo', 'wo number', 'ref', 'reference', 'main job', 'main job number', 'job id', 'action no', 'action number', 'action ref'],
  address: ['address', 'property', 'property address', 'site', 'site address', 'location address', 'address first line', 'address line 1', 'address 1', 'first line of address', 'block address'],
  name: ['tenant', 'tenant name', 'name', 'resident', 'customer', 'customer name', 'contact', 'contact name', 'occupier', 'block', 'block name', 'block source label', 'scheme', 'building'],
  phoneNumber: ['phone', 'phone number', 'tel', 'tel no', 'telephone', 'mobile', 'contact number', 'contact no'],
  mainDescription: ['main description', 'main job description', 'job description', 'overall description', 'overall works', 'overall job', 'description of works', 'summary', 'summary of works'],
  subName: ['door', 'door ref', 'door no', 'door number', 'door location', 'door name', 'sub job', 'subjob', 'sub job name', 'sub job ref', 'item', 'item name', 'location', 'unit', 'element'],
  subDescription: ['door description', 'door works', 'sub job description', 'sub job works', 'works', 'works required', 'work required', 'item description', 'details', 'door details', 'sub job details', 'scope', 'scope extracted', 'scope of works', 'scope of work', 'action', 'actions', 'action required', 'remedial action', 'task', 'recommendation'],
};

const clean = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim();
const normHeading = (v: unknown) => clean(v).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const key = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, '');

/** "1-11 Rokells / 19/08/2025" and "1 - 11 rokells" are the same address: a
 *  trailing slash or date is a note on the row, not part of the address. */
export const cleanAddress = (v: unknown) => clean(v).replace(/\s*\/\s*(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})?\s*$/, '').trim();
export const addressKey = (v: unknown) => key(cleanAddress(v));

const NOT_GIVEN = new Set(['notstated', 'na', 'none', 'unknown', 'tbc', 'notknown', 'notgiven']);
const given = (v: string) => (NOT_GIVEN.has(key(v)) ? '' : v);

const mapHeadings = (row: string[]): Partial<Record<Field, number>> => {
  const cols: Partial<Record<Field, number>> = {};
  const plainDescriptions: number[] = [];
  row.forEach((cell, index) => {
    const h = normHeading(cell);
    if (!h) return;
    if (h === 'description' || h === 'desc') { plainDescriptions.push(index); return; }
    // "Block (source label)" also counts as "Block".
    const plain = normHeading(clean(cell).replace(/\([^)]*\)/g, ' '));
    for (const field of Object.keys(HEADINGS) as Field[]) {
      if (cols[field] === undefined && (HEADINGS[field].includes(h) || (plain && HEADINGS[field].includes(plain)))) { cols[field] = index; return; }
    }
  });
  // A plain "Description" column describes the sub-job when the sheet has a
  // sub-job column and nothing else does; otherwise it is the main job's.
  for (const index of plainDescriptions) {
    if (cols.subName !== undefined && cols.subDescription === undefined) cols.subDescription = index;
    else if (cols.mainDescription === undefined) cols.mainDescription = index;
    else if (cols.subDescription === undefined) cols.subDescription = index;
  }
  return cols;
};

const subJobName = (raw: string, position: number, label: string) => {
  const Label = label.charAt(0).toUpperCase() + label.slice(1);
  if (!raw) return `${Label} ${position}`;
  // "1", "2" ... read better as "Door 1", "Door 2".
  if (/^\d+$/.test(raw)) return `${Label} ${raw}`;
  return raw;
};

/** Tidy a list of main jobs: trim everything, join main jobs that share a job
 *  number (or, with no number, an address), name unnamed sub-jobs, and drop
 *  empty entries. */
export function normaliseImportedJobs(input: Partial<ImportedMainJob>[], label = 'door'): ImportedMainJob[] {
  const out: ImportedMainJob[] = [];
  const byKey = new Map<string, ImportedMainJob>();
  for (const raw of input || []) {
    const jobNumber = clean(raw?.jobNumber);
    const address = cleanAddress(raw?.address);
    const subs = (Array.isArray(raw?.subJobs) ? raw!.subJobs! : [])
      .map((s) => ({ name: clean(s?.name), description: String(s?.description ?? '').trim(), ...(s?.notes ? { notes: String(s.notes).trim() } : {}) }))
      .filter((s) => s.name || s.description);
    if (!jobNumber && !address && subs.length === 0) continue;
    const k = jobNumber ? `n:${key(jobNumber)}` : address ? `a:${addressKey(address)}` : '';
    let main = k ? byKey.get(k) : undefined;
    if (!main) {
      main = { jobNumber, address, name: '', phoneNumber: '', description: '', subJobs: [] };
      out.push(main);
      if (k) byKey.set(k, main);
    }
    main.address ||= address;
    main.name ||= given(clean(raw?.name));
    main.phoneNumber ||= clean(raw?.phoneNumber);
    main.description ||= String(raw?.description ?? '').trim();
    for (const s of subs) main.subJobs.push(s);
  }
  for (const main of out) {
    main.subJobs = main.subJobs.map((s, i) => ({ ...s, name: subJobName(s.name, i + 1, label) }));
  }
  return out;
}

/** Read spreadsheet rows (first sheet, as text cells). Each row is one
 *  sub-job; rows that share a job number (or leave the job number and address
 *  blank, continuing the row above) belong to the same main job.
 *  `recognised` is false when the column headings could not be worked out. */
export function parseSubJobRows(rows: unknown[][], label = 'door'): { recognised: boolean; jobs: ImportedMainJob[] } {
  const text = rows.map((r) => (r || []).map(clean));
  let headerIndex = -1;
  let cols: Partial<Record<Field, number>> = {};
  for (let i = 0; i < Math.min(text.length, 15); i++) {
    const candidate = mapHeadings(text[i]);
    const hasMain = candidate.jobNumber !== undefined || candidate.address !== undefined;
    const hasSub = candidate.subName !== undefined || candidate.subDescription !== undefined;
    if (hasMain && hasSub) { headerIndex = i; cols = candidate; break; }
  }
  if (headerIndex < 0) return { recognised: false, jobs: [] };

  const get = (row: string[], field: Field) => (cols[field] === undefined ? '' : row[cols[field]!] ?? '');
  const data = text.slice(headerIndex + 1).filter((row) => row.some(Boolean));

  // Columns we have no place for (costs, codes, review flags) are kept with
  // the sub-job as office notes, under their own headings.
  const used = new Set(Object.values(cols));
  const extras = text[headerIndex].map((heading, index) => ({ heading, index })).filter((c) => c.heading && !used.has(c.index));
  const notesOf = (row: string[], listedAddress = '') => [
    ...(listedAddress && listedAddress !== cleanAddress(listedAddress) ? [`Address as listed: ${listedAddress}`] : []),
    ...extras.filter((c) => row[c.index]).map((c) => `${c.heading}: ${row[c.index]}`),
  ].join('\n');

  // A list with a different reference on every row, where addresses repeat,
  // is one row per sub-job: the address is the main job and the reference
  // belongs to the sub-job.
  const numbers = data.map((row) => key(get(row, 'jobNumber')));
  const addresses = data.map((row) => addressKey(get(row, 'address')));
  const refPerRow = cols.subName === undefined && cols.jobNumber !== undefined && cols.address !== undefined
    && data.length > 1
    && numbers.every(Boolean) && new Set(numbers).size === data.length
    && new Set(addresses.filter(Boolean)).size < addresses.filter(Boolean).length;
  if (refPerRow) {
    const perRow = data.map((row) => {
      const reference = get(row, 'jobNumber');
      return {
        jobNumber: '',
        // A row with no address is filed under its block or tenant name.
        address: get(row, 'address') || given(get(row, 'name')) || 'Address not given',
        name: get(row, 'name'),
        phoneNumber: get(row, 'phoneNumber'),
        description: get(row, 'mainDescription'),
        subJobs: [{ name: /^\d+$/.test(reference) ? `Job ${reference}` : reference, description: get(row, 'subDescription'), notes: notesOf(row, get(row, 'address')) }],
      };
    });
    return { recognised: true, jobs: normaliseImportedJobs(perRow, label) };
  }

  const raw: Partial<ImportedMainJob>[] = [];
  let current: Partial<ImportedMainJob> | null = null;
  for (const row of data) {
    const jobNumber = get(row, 'jobNumber');
    const address = get(row, 'address');
    const sub = { name: get(row, 'subName'), description: get(row, 'subDescription'), notes: notesOf(row) };
    const hasSub = !!(sub.name || sub.description);
    if (!jobNumber && !address) {
      // Continues the main job on the row above.
      if (current && hasSub) current.subJobs!.push(sub);
      continue;
    }
    current = {
      jobNumber,
      address,
      name: get(row, 'name'),
      phoneNumber: get(row, 'phoneNumber'),
      description: get(row, 'mainDescription'),
      subJobs: hasSub ? [sub] : [],
    };
    raw.push(current);
  }
  return { recognised: true, jobs: normaliseImportedJobs(raw, label) };
}

/** Minimal CSV reader (quoted cells, commas and line breaks inside quotes). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

/** Split long text into pieces the AI reader can take, breaking on lines. */
export function chunkText(text: string, max = 12000): string[] {
  const chunks: string[] = [];
  let current = '';
  for (const line of text.split('\n')) {
    const piece = line.length > max ? line.slice(0, max) : line;
    if (current && current.length + piece.length + 1 > max) { chunks.push(current); current = ''; }
    current += (current ? '\n' : '') + piece;
  }
  if (current.trim()) chunks.push(current);
  return chunks;
}

/** Sub-jobs from an upload that are not already under the main job (matched
 *  by name), so uploading the same list twice never doubles the doors. */
export function subJobsNotYetAdded(incoming: ImportedSubJob[], existingNames: string[]): ImportedSubJob[] {
  const seen = new Set(existingNames.map(key));
  return incoming.filter((s) => {
    const k = key(s.name);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** A new, untouched job carrying the given details. */
export function buildBlankJob(details: Partial<Job> & Pick<Job, 'jobNumber' | 'name' | 'address' | 'description'>): Omit<Job, 'id'> {
  return {
    phoneNumber: '',
    summaryOfWorks: '',
    workItems: [],
    additionalWorks: [],
    team: null,
    team2: null,
    progress: 0,
    progressNotes: '',
    isCompleted: false,
    isOngoing: false,
    ongoingReason: '',
    scheduledTrades: [],
    createdAt: new Date(),
    dateIssued: new Date(),
    bookedDate: null,
    isFlexibleBooking: false,
    bookingNotes: '',
    completionDate: null,
    attachments: [],
    status: 'pending',
    fanInfo: null,
    linkedFanJobId: null,
    insulationInfo: null,
    linkedInsulationJobId: null,
    roofingInfo: null,
    linkedRoofingJobId: null,
    flooringInfo: null,
    linkedFlooringJobId: null,
    fireDoorInfo: null,
    linkedFireDoorJobId: null,
    costs: null,
    privateNotes: '',
    referBack: false,
    referBackReason: '',
    referBackDate: null,
    expectedCompletionDate: null,
    blockerType: null,
    blockerNotes: '',
    blockerSetAt: null,
    blockerChaseDate: null,
    ...details,
  } as Omit<Job, 'id'>;
}

/** The example list: the layout a spreadsheet should follow. Made-up data. */
export const EXAMPLE_HEADINGS = ['Job number', 'Address', 'Tenant', 'Phone', 'Main description', 'Door', 'Door description'];
export const EXAMPLE_ROWS: string[][] = [
  ['BAS-D-1001', '14 Example Close, Basildon, SS14 0AA', 'Mrs Sample', '07000 000001', 'Fire door replacement programme - 3 doors', 'Front entrance door', 'Replace with FD30S composite door set, new frame, letterbox and closer'],
  ['', '', '', '', '', 'Kitchen door', 'Replace with FD30 internal door, fit intumescent strips and cold smoke seals'],
  ['', '', '', '', '', 'Bedroom 1 door', 'Ease and adjust, replace three hinges, fit new latch'],
  ['BAS-D-1002', '27 Sample Road, Basildon, SS15 0BB', 'Mr Test', '07000 000002', 'Door repairs following inspection - 2 doors', 'Rear door', 'Renew UPVC door and frame, fit new multi-point lock'],
  ['', '', '', '', '', 'Bathroom door', 'Replace door, fit privacy lock and new handles'],
  ['BAS-D-1003', 'Flat 3, Demo House, Demo Way, Basildon, SS16 0CC', 'Ms Demo', '07000 000003', 'Communal and flat entrance doors - 4 doors', 'Flat entrance door', 'Replace with FD30S door set, fit self-closer and spy hole'],
  ['', '', '', '', '', 'Lounge door', 'Replace glazed door with FD30 door, new ironmongery'],
  ['', '', '', '', '', 'Bedroom 2 door', 'Rehang door, plane to fit, renew stops'],
  ['', '', '', '', '', 'Store cupboard door', 'Fit new FD30 door, lock and "Fire door keep locked" sign'],
];

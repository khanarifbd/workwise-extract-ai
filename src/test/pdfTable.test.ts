import { describe, it, expect } from 'vitest';
import { stitchTiledPages, type PdfPageItems, type PdfTextItem } from '@/lib/pdfTable';
import { parseSubJobRows, cleanAddress, addressKey } from '@/lib/subJobImport';

const item = (str: string, x: number, y: number): PdfTextItem => ({ str, x, y, w: str.length * 5 });
const page = (items: PdfTextItem[]): PdfPageItems => ({ height: 842, items: [...items, item('1', 290, 815)] });

// A sheet printed in two tiles of two pages: references and addresses on the
// first two pages, the works for the same rows on the last two.
const tiled = (): PdfPageItems[] => [
  page([
    item('Job Number', 53, 74), item('Address', 177, 74),
    item('101', 99, 99), item('1-9 Sample Court', 177, 99),
    item('102', 99, 124), item('1-9 Sample Court /', 177, 115), item('12/06/2025', 177, 128),
  ]),
  page([
    item('103', 99, 76), item('2 Example Walk', 177, 76),
    item('104', 99, 105), item('2 Example Walk', 177, 105),
  ]),
  page([
    item('Scope', 55, 74),
    item('Renew lock to', 55, 99), item(' ', 120, 99), item('fi', 123, 99), item('re door', 133, 99),
    item('Ease and adjust door', 55, 124),
  ]),
  page([
    item('Replace closer', 55, 76),
    item('Fit signage to the door on the', 55, 92), item('second floor landing', 55, 105),
  ]),
];

describe('a spreadsheet saved as a PDF', () => {
  it('puts each row back together across the page tiles', () => {
    expect(stitchTiledPages(tiled())).toEqual([
      ['Job Number', 'Address', 'Scope'],
      ['101', '1-9 Sample Court', 'Renew lock to fire door'],
      ['102', '1-9 Sample Court / 12/06/2025', 'Ease and adjust door'],
      ['103', '2 Example Walk', 'Replace closer'],
      ['104', '2 Example Walk', 'Fit signage to the door on the second floor landing'],
    ]);
  });

  it('leaves an ordinary PDF, where every page looks alike, to the AI reader', () => {
    const p = tiled();
    expect(stitchTiledPages([p[0], p[1]])).toBeNull();
    expect(stitchTiledPages([p[0]])).toBeNull();
  });
});

describe('a list with one reference per row', () => {
  const rows = [
    ['Job Number', 'Block (source label)', 'Address first line', 'Scope extracted', 'Fee'],
    ['101', 'Sample Court', '1-9 Sample Court', 'Renew lock', '25'],
    ['102', 'not stated', '1 - 9 sample court / 12/06/2025', 'Ease door', '30'],
    ['103', 'Example Walk', '2 Example Walk', 'Replace closer', ''],
  ];

  it('groups rows that share an address under one main job', () => {
    const { recognised, jobs } = parseSubJobRows(rows, 'door');
    expect(recognised).toBe(true);
    expect(jobs.map((j) => [j.jobNumber, j.address, j.name, j.subJobs.length])).toEqual([
      ['', '1-9 Sample Court', 'Sample Court', 2],
      ['', '2 Example Walk', 'Example Walk', 1],
    ]);
    expect(jobs[0].subJobs.map((s) => s.name)).toEqual(['Job 101', 'Job 102']);
    expect(jobs[0].subJobs[0].description).toBe('Renew lock');
  });

  it('keeps the other columns as office notes, not in the description', () => {
    const { jobs } = parseSubJobRows(rows, 'door');
    expect(jobs[0].subJobs[0].notes).toBe('Fee: 25');
    expect(jobs[0].subJobs[1].notes).toBe('Address as listed: 1 - 9 sample court / 12/06/2025\nFee: 30');
    expect(jobs[1].subJobs[0].notes).toBeFalsy();
  });

  it('still reads a sheet where a job number repeats as one main job per number', () => {
    const { jobs } = parseSubJobRows([
      ['Job number', 'Address', 'Door', 'Door description'],
      ['A1', '1 Test Road', 'Front door', 'Replace'],
      ['A1', '1 Test Road', 'Back door', 'Repair'],
    ], 'door');
    expect(jobs).toHaveLength(1);
    expect(jobs[0].jobNumber).toBe('A1');
    expect(jobs[0].subJobs).toHaveLength(2);
  });

  it('treats a trailing date on an address as a note', () => {
    expect(cleanAddress('1-11 Rokells / 19/08/2025')).toBe('1-11 Rokells');
    expect(cleanAddress('139-141 Alderney Gardens /')).toBe('139-141 Alderney Gardens');
    expect(addressKey('13 - 47 Rose Acre')).toBe(addressKey('13-47 Roseacre'));
  });
});

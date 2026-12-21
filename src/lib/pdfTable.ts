// A wide spreadsheet saved as a PDF is printed in tiles: the first run of
// pages holds the left-hand columns of every row, the next run the columns to
// their right, and so on. Read page by page, the job numbers end up far away
// from their descriptions. This puts the tiles back side by side so the
// result is the original table, one array of cells per row, headings first.

export interface PdfTextItem {
  str: string;
  /** Left edge. */
  x: number;
  /** Baseline, measured down from the top of the page. */
  y: number;
  /** Width. */
  w: number;
}

export interface PdfPageItems {
  height: number;
  items: PdfTextItem[];
}

interface Seg { text: string; x0: number; x1: number; y: number }

const tidy = (s: string) => s.normalize('NFKC').replace(/\s+/g, ' ');

/** Join the pieces a PDF splits one run of text into. A ligature such as
 *  "fi" arrives as a piece of its own, a space's width after the word before
 *  it; neighbouring columns sit further apart than that. */
const toSegments = (page: PdfPageItems): Seg[] => {
  const items = page.items
    .filter((it) => it.str !== '')
    // Page numbers and other footers sit in the bottom margin.
    .filter((it) => it.y < page.height * 0.955)
    .map((it) => ({ text: it.str, x0: it.x, x1: it.x + it.w, y: it.y }))
    .sort((a, b) => (Math.abs(a.y - b.y) > 1.5 ? a.y - b.y : a.x0 - b.x0));
  const out: Seg[] = [];
  for (const it of items) {
    const last = out[out.length - 1];
    if (last && Math.abs(last.y - it.y) <= 1.5 && it.x0 - last.x1 < 4) {
      last.text += it.text;
      last.x1 = Math.max(last.x1, it.x1);
    } else if (it.text.trim()) out.push({ ...it });
  }
  return out.map((s) => ({ ...s, text: tidy(s.text).trim() })).filter((s) => s.text);
};

/** Where text starts across a page: pages of the same tile share most of these. */
const signature = (segs: Seg[]) => new Set(segs.map((s) => Math.round(s.x0 / 4)));

const similar = (a: Set<number>, b: Set<number>) => {
  if (!a.size || !b.size) return true; // an empty page tells us nothing
  let shared = 0;
  a.forEach((v) => { if (b.has(v) || b.has(v - 1) || b.has(v + 1)) shared++; });
  return shared / (a.size + b.size - shared) >= 0.34;
};

const median = (values: number[]) => {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};

const distinctStarts = (segs: Seg[]) => {
  const starts: number[] = [];
  for (const x of segs.map((s) => s.x0).sort((a, b) => a - b)) {
    if (!starts.length || x - starts[starts.length - 1] > 3) starts.push(x);
  }
  return starts;
};

const columnOf = (starts: number[], x: number) => {
  let col = 0;
  for (let i = 0; i < starts.length; i++) if (starts[i] <= x + 2) col = i;
  return col;
};

/** The table of a PDF printed in tiles, or null when the PDF is not one. */
export function stitchTiledPages(pages: PdfPageItems[]): string[][] | null {
  const total = pages.length;
  if (total < 2) return null;
  const segs = pages.map(toSegments);
  const sigs = segs.map(signature);

  // Pages per tile: the first page that no longer looks like the one before.
  let perTile = 0;
  for (let i = 1; i < total; i++) {
    if (!similar(sigs[i - 1], sigs[i])) { perTile = i; break; }
  }
  if (!perTile || total % perTile !== 0) return null;
  const tiles = total / perTile;
  for (let t = 0; t < tiles; t++) {
    for (let q = 1; q < perTile; q++) {
      if (!similar(sigs[t * perTile + q - 1], sigs[t * perTile + q])) return null;
    }
  }

  // Headings of the first tile: the top lines of page one.
  const first = segs[0];
  if (!first.length) return null;
  const topY = Math.min(...first.map((s) => s.y));
  const firstStarts = distinctStarts(first.filter((s) => s.y - topY < 16));
  if (firstStarts.length < 2) return null;
  const keyLimit = firstStarts[1] - 0.5;

  // One row per entry in the first column of the first tile.
  const anchors: number[][] = [];
  for (let q = 0; q < perTile; q++) {
    const ys: number[] = [];
    for (const s of segs[q].filter((seg) => seg.x0 < keyLimit).sort((a, b) => a.y - b.y)) {
      if (!ys.length || s.y - ys[ys.length - 1] > 4) ys.push(s.y);
    }
    anchors.push(ys);
  }
  const gaps: number[] = [];
  anchors.forEach((ys) => ys.forEach((y, i) => { if (i) gaps.push(y - ys[i - 1]); }));
  const pitch = median(gaps) || 20;
  // A wrapped cell's lines mostly sit above the baseline of its row's
  // single-line cells, so a line prefers the row at or just below it.
  const rowOf = (q: number, y: number) => {
    let best = -1;
    let cost = Infinity;
    anchors[q].forEach((a, i) => {
      const above = a - y;
      const c = above >= 0 ? above : -above * 2.5;
      if (c < cost) { cost = c; best = i; }
    });
    return cost <= pitch * 1.1 ? best : -1;
  };

  // Column starts of each tile, taken from its heading row.
  const starts: number[][] = [];
  for (let t = 0; t < tiles; t++) {
    const heading = segs[t * perTile].filter((s) => rowOf(0, s.y) === 0);
    starts.push(heading.length ? distinctStarts(heading) : [0]);
  }
  const offsets: number[] = [];
  let width = 0;
  for (const s of starts) { offsets.push(width); width += s.length; }

  const table: string[][] = [];
  for (let q = 0; q < perTile; q++) {
    const rows = anchors[q].map(() => Array.from({ length: width }, () => [] as Seg[]));
    for (let t = 0; t < tiles; t++) {
      for (const s of segs[t * perTile + q]) {
        const r = rowOf(q, s.y);
        if (r < 0) continue;
        rows[r][offsets[t] + columnOf(starts[t], s.x0)].push(s);
      }
    }
    for (const row of rows) {
      table.push(row.map((cell) => cell
        .sort((a, b) => (Math.abs(a.y - b.y) > 1.5 ? a.y - b.y : a.x0 - b.x0))
        .map((s) => s.text).join(' ').replace(/\s+/g, ' ').trim()));
    }
  }
  return table.length > 1 ? table : null;
}

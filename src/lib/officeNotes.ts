// A job's notes are shown to the team on their phones. Anything under this
// marker line is for the office only (prices, estimates, review flags that
// came with an uploaded list) and the team app leaves it out.

export const OFFICE_ONLY_MARKER = '— Office only (not shown on phones) —';

/** The part of a job's notes the team may read. */
export function teamVisibleNotes(notes: string | null | undefined): string {
  const text = notes ?? '';
  const at = text.indexOf(OFFICE_ONLY_MARKER);
  return (at < 0 ? text : text.slice(0, at)).trim();
}

/** Notes holding only office-only text. */
export function officeOnlyNotes(text: string | null | undefined): string {
  const body = (text ?? '').trim();
  return body ? `${OFFICE_ONLY_MARKER}\n${body}` : '';
}

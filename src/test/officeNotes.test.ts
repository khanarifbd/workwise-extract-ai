import { describe, it, expect } from 'vitest';
import { OFFICE_ONLY_MARKER, officeOnlyNotes, teamVisibleNotes } from '@/lib/officeNotes';

describe('office-only notes', () => {
  it('never shows the team what sits under the office-only line', () => {
    const notes = `Call before arriving\n${OFFICE_ONLY_MARKER}\nFee: 25\nOriginal estimate: 962.55`;
    expect(teamVisibleNotes(notes)).toBe('Call before arriving');
    expect(teamVisibleNotes(officeOnlyNotes('Fee: 25'))).toBe('');
  });

  it('shows ordinary notes to the team unchanged', () => {
    expect(teamVisibleNotes('Key safe 1234')).toBe('Key safe 1234');
    expect(teamVisibleNotes(null)).toBe('');
    expect(officeOnlyNotes('')).toBe('');
  });
});

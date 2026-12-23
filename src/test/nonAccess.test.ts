import { describe, it, expect } from 'vitest';
import {
  MAX_PHOTO_BATCH,
  clampPhotoBatch,
  isNonAccessJob,
  nonAccessReasonOf,
  validateNonAccessReason,
  formatNonAccessNote,
} from '@/lib/nonAccess';

describe('Bulk photo upload batch capacity', () => {
  it('allows up to 100 photos per batch', () => {
    expect(MAX_PHOTO_BATCH).toBe(100);
    const exactly100 = Array.from({ length: 100 }, (_, i) => `photo-${i}.jpg`);
    expect(clampPhotoBatch(exactly100)).toEqual({ accepted: exactly100, skipped: 0 });
  });

  it('clamps selections above 100 and reports skipped count', () => {
    const files = Array.from({ length: 125 }, (_, i) => `photo-${i}.jpg`);
    const res = clampPhotoBatch(files);
    expect(res.accepted).toHaveLength(100);
    expect(res.skipped).toBe(25);
  });
});

describe('Non-Access rules', () => {
  it('rejects empty or too-short descriptions', () => {
    expect(validateNonAccessReason('').ok).toBe(false);
    expect(validateNonAccessReason('  no ').ok).toBe(false);
  });

  it('accepts a clear supporting description', () => {
    const res = validateNonAccessReason('  Tenant not home, card left at 09:45  ');
    expect(res).toEqual({ ok: true, reason: 'Tenant not home, card left at 09:45' });
  });

  it('detects Non-Access jobs by status or blockerType', () => {
    expect(isNonAccessJob({ status: 'non_access', blockerType: null })).toBe(true);
    expect(isNonAccessJob({ status: 'started', blockerType: 'no_access' })).toBe(true);
    expect(isNonAccessJob({ status: 'started', blockerType: null })).toBe(false);
  });

  it('reads reason from blockerNotes first and falls back to progressNotes', () => {
    expect(nonAccessReasonOf({ blockerNotes: 'Locked gate', progressNotes: '' })).toBe('Locked gate');
    const formatted = formatNonAccessNote('Existing note', 'Bartek', 'No answer, card left', '2026-12-23T10:00:00.000Z');
    expect(formatted).toContain('Existing note');
    expect(formatted).toContain('--- NON ACCESS ---');
    expect(nonAccessReasonOf({ blockerNotes: '', progressNotes: formatted })).toBe('No answer, card left');
  });
});
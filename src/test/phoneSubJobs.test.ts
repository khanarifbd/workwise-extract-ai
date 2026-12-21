import { describe, expect, it } from 'vitest';
import { groupForPhone, mainJobNumberOf, shortSubJobNumber } from '@/lib/subJobs';
import { buildTeamAttachments, mergeAttachments, stagesUsed } from '../../supabase/functions/update-team-job/attachments';

const door = (n: number, parent = 'p1', prefix = 'BAS-1') => ({ id: `${parent}-d${n}`, jobNumber: `${prefix}-S${String(n).padStart(2, '0')}`, parentJobId: parent });

describe('doors on the phone', () => {
  it('folds the doors of one address into a single card, in door order', () => {
    const jobs = [door(10), { id: 'x', jobNumber: 'DM-7', parentJobId: null }, door(2), door(1)];
    const items = groupForPhone(jobs);
    expect(items.map((i) => i.kind)).toEqual(['group', 'job']);
    const group = items[0] as Extract<(typeof items)[number], { kind: 'group' }>;
    expect(group.parentNumber).toBe('BAS-1');
    expect(group.jobs.map((j) => j.jobNumber)).toEqual(['BAS-1-S01', 'BAS-1-S02', 'BAS-1-S10']);
  });

  it('keeps addresses apart and shows a lone door as an ordinary job', () => {
    const items = groupForPhone([door(1, 'p1'), door(1, 'p2', 'BAS-2'), door(2, 'p2', 'BAS-2')]);
    expect(items.map((i) => (i.kind === 'group' ? `group:${i.jobs.length}` : 'job'))).toEqual(['job', 'group:2']);
  });

  it('reads the main job number and the short door number', () => {
    expect(mainJobNumberOf('BAS-D-1001-S07')).toBe('BAS-D-1001');
    expect(shortSubJobNumber('BAS-D-1001-s07')).toBe('S07');
    expect(shortSubJobNumber('DM-7')).toBe('DM-7');
  });
});

describe('what a phone upload becomes on the job', () => {
  const opts = { teamName: 'Sam', timestamp: '2026-12-21T10:00:00Z', now: 1, folderIds: { before: 'f-before', after: 'f-after' } };

  it('files each photo under the Before or After folder the operative picked', () => {
    const uploads = { photos: ['https://x/a.jpg', 'https://x/b.jpg', 'https://x/c.jpg'], photoStages: { 'https://x/a.jpg': 'before' as const, 'https://x/b.jpg': 'after' as const } };
    expect(stagesUsed(uploads).sort()).toEqual(['after', 'before']);
    const out = buildTeamAttachments(uploads, opts);
    expect(out.map((a) => a.folderId)).toEqual(['f-before', 'f-after', undefined]);
    expect(out.every((a) => a.type === 'image' && a.category === 'team-photo' && a.uploadedBy === 'Sam')).toBe(true);
  });

  it('files a certificate as a certificate and other files as documents', () => {
    const out = buildTeamAttachments({ documents: [
      { name: 'FD30 cert.pdf', url: 'https://x/cert.pdf', type: 'application/pdf', certificate: true },
      { name: 'notes.pdf', url: 'https://x/notes.pdf', type: 'application/pdf' },
    ] }, opts);
    expect(out.map((a) => a.category)).toEqual(['certificate', 'team-document']);
  });

  it('leaves out files not uploaded yet and never adds the same file twice', () => {
    const out = buildTeamAttachments({ photos: ['data:image/png;base64,AAA', 'https://x/a.jpg'] }, opts);
    expect(out.map((a) => a.url)).toEqual(['https://x/a.jpg']);
    expect(mergeAttachments(out, out)).toBeNull();
    expect(mergeAttachments([], out)).toHaveLength(1);
  });
});

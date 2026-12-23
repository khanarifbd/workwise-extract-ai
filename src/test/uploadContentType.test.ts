import { describe, it, expect, vi } from 'vitest';

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));

import { uploadContentType } from '@/lib/storageUpload';

describe('file type sent with a phone upload', () => {
  it('keeps the type the phone gives', () => {
    expect(uploadContentType({ type: 'image/png', name: 'a.png' })).toBe('image/png');
  });

  it('reads the type from the file name when the phone gives none', () => {
    expect(uploadContentType({ type: '', name: 'IMG_0012.HEIC' })).toBe('image/heic');
    expect(uploadContentType({ type: '', name: 'clip.MOV' })).toBe('video/quicktime');
    expect(uploadContentType({ type: 'application/octet-stream', name: 'costs.xlsx' }))
      .toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  });

  it('falls back to the name it is stored under, then to a camera picture', () => {
    expect(uploadContentType({ type: '', name: 'image' }, 'team_a/job/photos/1-abc.jpg')).toBe('image/jpeg');
    expect(uploadContentType({ type: '', name: '' })).toBe('image/jpeg');
  });

  it('never sends a type storage refuses', () => {
    expect(uploadContentType({ type: '', name: 'photo' })).not.toBe('application/octet-stream');
  });
});

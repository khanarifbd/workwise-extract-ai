import { describe, expect, it } from 'vitest';
import type { Attachment } from '@/types/job';
import { certificatesOf, replaceCertificates, replaceNonCertificates, withoutCertificates } from '@/lib/certificates';

const file = (id: string, extra: Partial<Attachment> = {}): Attachment => ({
  id, name: `${id}.jpg`, type: 'image', url: `https://x/${id}`, uploadedAt: new Date('2026-12-21'), ...extra,
});

describe('job certificates', () => {
  const before = file('before', { folderId: 'f1' });
  const after = file('after', { folderId: 'f2' });
  const cert = file('cert', { type: 'document', name: 'fire-door-cert.pdf', category: 'certificate' });

  it('keeps certificates apart from photos and other documents', () => {
    expect(certificatesOf([before, cert, after]).map(a => a.id)).toEqual(['cert']);
    expect(withoutCertificates([before, cert, after]).map(a => a.id)).toEqual(['before', 'after']);
  });

  it('does not lose certificates when photos are added or removed', () => {
    const next = replaceNonCertificates([before, after, cert], [after, file('new')]);
    expect(next.map(a => a.id).sort()).toEqual(['after', 'cert', 'new']);
  });

  it('does not lose photos when a certificate is added or removed', () => {
    const added = replaceCertificates([before, cert], [cert, file('cert2', { type: 'document' })]);
    expect(added.map(a => a.id).sort()).toEqual(['before', 'cert', 'cert2']);
    expect(certificatesOf(added)).toHaveLength(2);
    expect(replaceCertificates([before, cert], []).map(a => a.id)).toEqual(['before']);
  });
});

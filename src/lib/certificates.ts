import type { Attachment } from '@/types/job';

/** Certificates are ordinary job attachments carrying `category: 'certificate'`. */
export const isCertificate = (a: Attachment): boolean => a.category === 'certificate';

export const certificatesOf = (attachments: Attachment[] = []): Attachment[] => attachments.filter(isCertificate);

export const withoutCertificates = (attachments: Attachment[] = []): Attachment[] =>
  attachments.filter(a => !isCertificate(a));

/**
 * The photo and document pickers only know about non-certificate files. When one
 * of them reports its new list, keep the job's certificates alongside it.
 */
export const replaceNonCertificates = (current: Attachment[] = [], others: Attachment[] = []): Attachment[] => [
  ...withoutCertificates(others),
  ...certificatesOf(current),
];

/** The certificate picker reports only certificates; keep everything else. */
export const replaceCertificates = (current: Attachment[] = [], certificates: Attachment[] = []): Attachment[] => [
  ...withoutCertificates(current),
  ...certificates.map(c => ({ ...c, category: 'certificate' as const })),
];

export const CERTIFICATE_FILE_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

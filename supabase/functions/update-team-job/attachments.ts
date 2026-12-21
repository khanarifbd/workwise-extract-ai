// Turns what a team phone uploaded into job attachments. Kept free of Deno and
// database calls so the rules can be tested on their own.

export interface TeamAttachment {
  id: string;
  name: string;
  type: 'image' | 'video' | 'document';
  url: string;
  path?: string;
  uploadedAt: string;
  uploadedBy?: string;
  /** 'team-photo', 'team-video', 'team-document' or 'certificate' */
  category?: string;
  /** Photo folder (Before Works / After Works) the photo was taken for. */
  folderId?: string;
}

export type PhotoStage = 'before' | 'after';

export const STAGE_FOLDER_NAMES: Record<PhotoStage, string> = {
  before: 'Before Works',
  after: 'After Works',
};

export interface TeamUploads {
  photos?: string[];
  videos?: string[];
  documents?: { name: string; url: string; type: string; certificate?: boolean }[];
  /** Photo URL -> the stage the operative chose when taking it. */
  photoStages?: Record<string, PhotoStage>;
}

export function extractJobAttachmentPath(url?: string | null): string | undefined {
  if (!url) return undefined;
  if (!url.startsWith('http') && !url.startsWith('data:') && !url.startsWith('blob:')) {
    return url.replace(/^job-attachments\//, '');
  }
  const match = url.match(/\/job-attachments\/(.+?)(?:\?|$)/);
  if (!match?.[1]) return undefined;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

/** The stages that need a folder for this upload. */
export function stagesUsed(uploads: TeamUploads): PhotoStage[] {
  const used = new Set<PhotoStage>();
  for (const url of uploads.photos ?? []) {
    const stage = uploads.photoStages?.[url];
    if (stage === 'before' || stage === 'after') used.add(stage);
  }
  return [...used];
}

/**
 * New attachments for one upload. Photos go into the Before or After folder the
 * operative picked; a document marked as a certificate is filed as a certificate.
 * Anything not yet uploaded (still base64) is left out.
 */
export function buildTeamAttachments(
  uploads: TeamUploads,
  opts: { teamName: string; timestamp: string; folderIds?: Partial<Record<PhotoStage, string>>; now?: number },
): TeamAttachment[] {
  const { teamName, timestamp, folderIds = {} } = opts;
  const now = opts.now ?? Date.now();
  const out: TeamAttachment[] = [];
  const base = (url: string) => {
    const path = extractJobAttachmentPath(url);
    return { url, ...(path ? { path } : {}), uploadedAt: timestamp, uploadedBy: teamName };
  };

  (uploads.photos ?? []).forEach((url, index) => {
    if (url.startsWith('data:')) return;
    const stage = uploads.photoStages?.[url];
    const folderId = stage ? folderIds[stage] : undefined;
    out.push({
      id: `photo-${teamName}-${now}-${index}`,
      name: `Team Photo ${index + 1}`,
      type: 'image',
      ...base(url),
      category: 'team-photo',
      ...(folderId ? { folderId } : {}),
    });
  });

  (uploads.videos ?? []).forEach((url, index) => {
    if (url.startsWith('data:')) return;
    out.push({ id: `video-${teamName}-${now}-${index}`, name: `Team Video ${index + 1}`, type: 'video', ...base(url), category: 'team-video' });
  });

  (uploads.documents ?? []).forEach((doc, index) => {
    if (doc.url.startsWith('data:')) return;
    out.push({
      id: `${doc.certificate ? 'cert' : 'doc'}-${teamName}-${now}-${index}`,
      name: doc.name,
      type: 'document',
      ...base(doc.url),
      category: doc.certificate ? 'certificate' : 'team-document',
    });
  });

  return out;
}

/** Existing attachments plus the new ones, never adding the same file twice. */
export function mergeAttachments(existing: TeamAttachment[], added: TeamAttachment[]): TeamAttachment[] | null {
  const urls = new Set(existing.map((a) => a.url));
  const fresh = added.filter((a) => !urls.has(a.url));
  return fresh.length > 0 ? [...existing, ...fresh] : null;
}

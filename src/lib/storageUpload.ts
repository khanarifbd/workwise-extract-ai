import { supabase } from '@/integrations/supabase/client';
import { getJobAttachmentPublicUrl } from '@/lib/attachmentUrls';

interface UploadToStorageOptions {
  bucket: string;
  file: File;
  filePath: string;
  cacheControl?: string;
  timeoutMs?: number;
}

export const DEFAULT_STORAGE_UPLOAD_TIMEOUT_MS = 120000;

const TYPE_BY_EXTENSION: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif',
  heic: 'image/heic', heif: 'image/heif',
  mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', avi: 'video/x-msvideo', '3gp': 'video/3gpp',
  pdf: 'application/pdf', doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv', txt: 'text/plain',
};

/**
 * The file type to send with an upload. Phones often hand over a camera
 * picture with no type at all; storage refuses a file it cannot name, so the
 * type is then read from the file name, and a picture with neither is sent as
 * a JPEG (what phone cameras produce).
 */
export function uploadContentType(file: { type?: string; name?: string }, filePath = ''): string {
  if (file.type && file.type !== 'application/octet-stream') return file.type;
  for (const name of [file.name || '', filePath]) {
    const extension = name.includes('.') ? name.split('.').pop()!.toLowerCase() : '';
    if (TYPE_BY_EXTENSION[extension]) return TYPE_BY_EXTENSION[extension];
  }
  return 'image/jpeg';
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  if (error && typeof error === 'object' && 'message' in error && typeof (error as { message?: unknown }).message === 'string') {
    return (error as { message: string }).message;
  }
  return 'Upload failed';
}

function isLikelyDuplicateUploadError(message: string): boolean {
  const normalized = message.toLowerCase();
  return normalized.includes('already exists')
    || normalized.includes('resource already exists')
    || normalized.includes('duplicate');
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timeoutId: number | undefined;

  try {
    return await new Promise<T>((resolve, reject) => {
      timeoutId = window.setTimeout(() => {
        reject(new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)}s`));
      }, timeoutMs);

      promise.then(resolve).catch(reject);
    });
  } finally {
    if (timeoutId !== undefined) {
      window.clearTimeout(timeoutId);
    }
  }
}

export async function uploadFileToStorage({
  bucket,
  file,
  filePath,
  cacheControl = '3600',
  timeoutMs = DEFAULT_STORAGE_UPLOAD_TIMEOUT_MS,
}: UploadToStorageOptions): Promise<string> {
  // The storage client sends a file's own type and ignores the contentType
  // option for files, so a file with a missing type is re-labelled first.
  const contentType = uploadContentType(file, filePath);
  const body: Blob = file.type === contentType ? file : file.slice(0, file.size, contentType);

  try {
    const { data, error } = await withTimeout(
      supabase.storage.from(bucket).upload(filePath, body, {
        cacheControl,
        upsert: false,
        // iOS Safari sometimes leaves File.type empty for camera captures;
        // storage only accepts types it knows, so name the type ourselves.
        contentType,
      }),
      timeoutMs,
      'Upload'
    );


    if (error) {
      throw error;
    }

    return bucket === 'job-attachments'
      ? getJobAttachmentPublicUrl(data.path)
      : supabase.storage.from(bucket).getPublicUrl(data.path).data.publicUrl;
  } catch (error) {
    const message = getErrorMessage(error);

    if (isLikelyDuplicateUploadError(message)) {
      return bucket === 'job-attachments'
        ? getJobAttachmentPublicUrl(filePath)
        : supabase.storage.from(bucket).getPublicUrl(filePath).data.publicUrl;
    }

    throw new Error(message);
  }
}
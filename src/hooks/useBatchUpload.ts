import { useState, useCallback, useRef, useEffect } from 'react';
import { compressImages, formatBytes, calculateSavings } from '@/lib/imageCompression';
import { uploadFileToStorage, DEFAULT_STORAGE_UPLOAD_TIMEOUT_MS } from '@/lib/storageUpload';
import { MAX_PHOTO_BATCH, clampPhotoBatch } from '@/lib/nonAccess';

export { MAX_PHOTO_BATCH };

interface UploadItem {
  id: string;
  file: File;
  status: 'pending' | 'compressing' | 'uploading' | 'complete' | 'error' | 'cancelled' | 'retrying';
  progress: number;
  url?: string;
  error?: string;
  thumbnailUrl?: string;
  retryCount: number;
}

interface UseBatchUploadOptions {
  teamId: string;
  jobId: string;
  bucket?: string;
  maxConcurrent?: number;
  enableCompression?: boolean;
  compressionQuality?: number;
  folderId?: string;
  maxRetries?: number;
  onProgress?: (progress: number, completed: number, total: number) => void;
  onCompressionComplete?: (savedBytes: number, savedPercent: number) => void;
  onComplete?: (urls: string[]) => void;
  onError?: (error: string) => void;
  onCancel?: () => void;
}

const MAX_RETRIES_DEFAULT = 3;
const RETRY_BASE_DELAY_MS = 1000;
const UPLOAD_TIMEOUT_MS = DEFAULT_STORAGE_UPLOAD_TIMEOUT_MS;

/** Sleep helper with exponential backoff */
function backoffDelay(attempt: number, baseMs: number = RETRY_BASE_DELAY_MS): Promise<void> {
  const delay = baseMs * Math.pow(2, attempt) + Math.random() * 500;
  return new Promise(resolve => setTimeout(resolve, delay));
}

export const useBatchUpload = ({
  teamId,
  jobId,
  bucket = 'job-attachments',
  maxConcurrent = 3,
  enableCompression = true,
  compressionQuality = 0.8,
  folderId,
  maxRetries = MAX_RETRIES_DEFAULT,
  onProgress,
  onCompressionComplete,
  onComplete,
  onError,
  onCancel,
}: UseBatchUploadOptions) => {
  const [items, setItems] = useState<UploadItem[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [isCompressing, setIsCompressing] = useState(false);
  const [isCancelled, setIsCancelled] = useState(false);
  const [overallProgress, setOverallProgress] = useState(0);
  const [compressionStats, setCompressionStats] = useState<{ saved: number; percent: number } | null>(null);
  const cancelledRef = useRef(false);
  // Uploaded URL -> the picture still held on the phone. The bucket is private,
  // so the stored URL cannot be shown directly; this preview is shown instead.
  const previewsRef = useRef(new Map<string, string>());
  const [, setPreviewVersion] = useState(0);
  useEffect(() => () => {
    previewsRef.current.forEach((blobUrl) => URL.revokeObjectURL(blobUrl));
    previewsRef.current.clear();
  }, []);
  const previewFor = useCallback((url: string): string | undefined => previewsRef.current.get(url), []);

  /** Upload a single file with retries */
  const uploadFileWithRetry = useCallback(async (
    item: UploadItem,
    subfolder: string,
    updateItem: (id: string, patch: Partial<UploadItem>) => void,
  ): Promise<string | null> => {
    const timestamp = Date.now();
    const randomId = Math.random().toString(36).substring(2, 8);
    const extension = item.file.name?.split('.').pop()?.toLowerCase() || 'jpg';
    const folderPath = folderId ? `${subfolder}/${folderId}` : subfolder;
    const filePath = `${teamId}/${jobId}/${folderPath}/${timestamp}-${randomId}.${extension}`;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      if (cancelledRef.current) return null;

      try {
        if (attempt > 0) {
          updateItem(item.id, { status: 'retrying', progress: 10, retryCount: attempt, error: `Retry ${attempt}/${maxRetries}...` });
          await backoffDelay(attempt - 1);
        } else {
          updateItem(item.id, { status: 'uploading', progress: 10 });
        }

        if (cancelledRef.current) return null;

        updateItem(item.id, { progress: 30 });

        const url = await uploadFileToStorage({
          file: item.file,
          bucket,
          filePath,
          timeoutMs: UPLOAD_TIMEOUT_MS,
        });

        // Keep the on-phone picture as the preview of the uploaded file
        if (item.thumbnailUrl?.startsWith('blob:')) {
          previewsRef.current.set(url, item.thumbnailUrl);
          setPreviewVersion((v) => v + 1);
        }

        updateItem(item.id, { status: 'complete', progress: 100, url, error: undefined });
        return url;
      } catch (err: any) {
        const errorMsg = err?.message || 'Upload failed';
        console.error(`Upload attempt ${attempt + 1}/${maxRetries + 1} failed for ${item.file.name}:`, errorMsg);

        if (attempt === maxRetries) {
          updateItem(item.id, { status: 'error', progress: 0, error: errorMsg, retryCount: attempt });
          return null;
        }
      }
    }

    return null;
  }, [teamId, jobId, bucket, folderId, maxRetries]);

  /** Process uploads in batches with compression and concurrency control */
  const processUploads = useCallback(async (
    files: File[],
    subfolder: string = 'photos'
  ): Promise<string[]> => {
    if (files.length === 0) return [];

    const { accepted: batchFiles } = clampPhotoBatch(files, MAX_PHOTO_BATCH);

    setIsUploading(true);
    setIsCancelled(false);
    cancelledRef.current = false;
    setCompressionStats(null);

    const shouldCompress = enableCompression && subfolder === 'photos';
    const batchStamp = Date.now();
    const uploadItems: UploadItem[] = batchFiles.map((file, index) => ({
      id: `upload-${batchStamp}-${index}`,
      file,
      status: 'pending' as const,
      progress: 0,
      thumbnailUrl: URL.createObjectURL(file),
      retryCount: 0,
    }));

    // Free any previous pending thumbnails (uploaded ones live in previewsRef)
    setItems(prev => {
      prev.forEach(item => {
        if (item.status !== 'complete' && item.thumbnailUrl?.startsWith('blob:')) {
          URL.revokeObjectURL(item.thumbnailUrl);
        }
      });
      return uploadItems;
    });

    // Mutable state tracker for item updates (avoids stale closures)
    const itemStateMap = new Map<string, Partial<UploadItem>>();
    const updateItem = (id: string, patch: Partial<UploadItem>) => {
      itemStateMap.set(id, { ...itemStateMap.get(id), ...patch });
      setItems(prev => prev.map(p => p.id === id ? { ...p, ...patch } : p));
    };

    const results: string[] = [];
    const failedItems: UploadItem[] = [];
    let completedCount = 0;
    let totalOriginalBytes = 0;
    let totalCompressedBytes = 0;
    const totalCount = uploadItems.length;

    // Stream-compress and upload in rolling chunks so batches up to 100 photos
    // stay within mobile memory limits instead of compressing all 100 up front.
    const chunkSize = Math.max(1, maxConcurrent);

    for (let i = 0; i < uploadItems.length; i += chunkSize) {
      if (cancelledRef.current) break;

      const chunk = uploadItems.slice(i, i + chunkSize);
      let readyChunk = chunk;

      if (shouldCompress) {
        setIsCompressing(true);
        chunk.forEach(item => updateItem(item.id, { status: 'compressing', progress: 5 }));
        try {
          const originals = chunk.map(item => item.file);
          const compressed = await compressImages(
            originals,
            { quality: compressionQuality, maxWidth: 1920, maxHeight: 1920 },
            2
          );
          const savings = calculateSavings(originals, compressed);
          totalOriginalBytes += savings.originalSize;
          totalCompressedBytes += savings.compressedSize;
          readyChunk = chunk.map((item, idx) => ({ ...item, file: compressed[idx] ?? item.file }));
        } catch (error) {
          console.error('Compression error on chunk, continuing with originals:', error);
          readyChunk = chunk;
        }
        setIsCompressing(false);
      }

      if (cancelledRef.current) break;

      const chunkResults = await Promise.allSettled(
        readyChunk.map(item => uploadFileWithRetry(item, subfolder, updateItem))
      );

      chunkResults.forEach((result, idx) => {
        if (result.status === 'fulfilled' && result.value) {
          results.push(result.value);
        } else {
          failedItems.push(readyChunk[idx]);
        }
        completedCount++;
      });

      const uploadProgress = Math.round((completedCount / totalCount) * 100);
      setOverallProgress(uploadProgress);
      onProgress?.(uploadProgress, completedCount, totalCount);

      // Small delay between chunks to prevent overwhelming mobile
      if (i + chunkSize < uploadItems.length) {
        await new Promise(resolve => setTimeout(resolve, 100));
      }
    }

    if (shouldCompress && totalOriginalBytes > 0) {
      const savedBytes = Math.max(0, totalOriginalBytes - totalCompressedBytes);
      const savedPercent = (savedBytes / totalOriginalBytes) * 100;
      setCompressionStats({ saved: savedBytes, percent: savedPercent });
      onCompressionComplete?.(savedBytes, savedPercent);
      console.log(`Compression complete: ${formatBytes(savedBytes)} saved (${savedPercent.toFixed(0)}%)`);
    }

    setIsUploading(false);

    if (failedItems.length > 0) {
      const errorMsg = `${failedItems.length} of ${totalCount} photo(s) failed to upload after ${maxRetries + 1} attempts.`;
      console.error(errorMsg);
      onError?.(errorMsg);
    }

    if (results.length > 0) {
      onComplete?.(results);
    }

    // Pictures that never uploaded are still needed for "Retry failed"; the
    // previews of uploaded ones are freed when the screen closes.

    return results;
  }, [maxConcurrent, uploadFileWithRetry, enableCompression, compressionQuality, maxRetries, onProgress, onCompressionComplete, onComplete, onError]);

  /** Cancel all uploads */
  const cancelUploads = useCallback(() => {
    cancelledRef.current = true;
    setIsCancelled(true);
    setItems(prev => prev.map(item =>
      item.status === 'pending' || item.status === 'uploading' || item.status === 'compressing' || item.status === 'retrying'
        ? { ...item, status: 'cancelled' as const }
        : item
    ));

    setTimeout(() => {
      setIsUploading(false);
      setIsCompressing(false);
      setItems([]);
      setOverallProgress(0);
      setCompressionStats(null);
      setIsCancelled(false);
      onCancel?.();
    }, 500);
  }, [onCancel]);

  /** Retry only failed items */
  const retryFailed = useCallback(async (subfolder: string = 'photos'): Promise<string[]> => {
    const failedItems = items.filter(item => item.status === 'error');
    if (failedItems.length === 0) return [];

    setIsUploading(true);
    setIsCancelled(false);
    cancelledRef.current = false;

    const updateItem = (id: string, patch: Partial<UploadItem>) => {
      setItems(prev => prev.map(p => p.id === id ? { ...p, ...patch } : p));
    };

    const results: string[] = [];
    let completedCount = 0;
    const totalCount = failedItems.length;

    for (let i = 0; i < failedItems.length; i += maxConcurrent) {
      if (cancelledRef.current) break;
      const chunk = failedItems.slice(i, i + maxConcurrent);

      const chunkResults = await Promise.allSettled(
        chunk.map(item => {
          // Reset retry count for this new attempt
          updateItem(item.id, { retryCount: 0, error: undefined });
          return uploadFileWithRetry(item, subfolder, updateItem);
        })
      );

      chunkResults.forEach((result) => {
        if (result.status === 'fulfilled' && result.value) {
          results.push(result.value);
        }
        completedCount++;
      });

      const uploadProgress = Math.round((completedCount / totalCount) * 100);
      setOverallProgress(uploadProgress);
      onProgress?.(uploadProgress, completedCount, totalCount);

      if (i + maxConcurrent < failedItems.length) {
        await new Promise(resolve => setTimeout(resolve, 150));
      }
    }

    setIsUploading(false);

    if (results.length > 0) {
      onComplete?.(results);
    }

    const stillFailed = totalCount - results.length;
    if (stillFailed > 0) {
      onError?.(`${stillFailed} photo(s) still failed after retry.`);
    }

    return results;
  }, [items, maxConcurrent, uploadFileWithRetry, onProgress, onComplete, onError]);

  /** Reset state */
  const reset = useCallback(() => {
    const kept = new Set(previewsRef.current.values());
    items.forEach(item => {
      if (item.thumbnailUrl?.startsWith('blob:') && !kept.has(item.thumbnailUrl)) {
        URL.revokeObjectURL(item.thumbnailUrl);
      }
    });
    setItems([]);
    setOverallProgress(0);
    setIsUploading(false);
    setIsCompressing(false);
    setCompressionStats(null);
  }, [items]);

  const failedCount = items.filter(i => i.status === 'error').length;

  return {
    items,
    isUploading,
    isCompressing,
    isCancelled,
    overallProgress,
    compressionStats,
    failedCount,
    processUploads,
    cancelUploads,
    retryFailed,
    reset,
    previewFor,
  };
};

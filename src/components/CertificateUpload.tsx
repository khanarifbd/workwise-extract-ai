import { useEffect, useRef, useState } from 'react';
import { Award, Download, FileText, Loader2, Upload, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { Attachment } from '@/types/job';
import { CERTIFICATE_FILE_TYPES } from '@/lib/certificates';
import { downloadAttachment } from '@/lib/attachmentDownload';
import { createJobAttachmentSignedUrl, extractJobAttachmentPath, getJobAttachmentPublicUrl } from '@/lib/attachmentUrls';

interface CertificateUploadProps {
  jobId: string;
  /** Only this job's certificates. */
  certificates: Attachment[];
  onCertificatesChange: (certificates: Attachment[]) => void;
}

const MAX_SIZE = 25 * 1024 * 1024;

export const CertificateUpload = ({ jobId, certificates, onCertificatesChange }: CertificateUploadProps) => {
  const [isUploading, setIsUploading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const inputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  useEffect(() => {
    let cancelled = false;
    const images = certificates.filter(c => c.type === 'image');
    if (images.length === 0) { setThumbs({}); return; }
    void Promise.all(images.map(async (c) => [c.id, (await createJobAttachmentSignedUrl(c, { jobId })) || c.url] as const))
      .then((pairs) => { if (!cancelled) setThumbs(Object.fromEntries(pairs)); });
    return () => { cancelled = true; };
  }, [certificates, jobId]);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      toast({ title: 'You are signed out', description: 'Please sign in again to upload.', variant: 'destructive' });
      return;
    }
    setIsUploading(true);
    const added: Attachment[] = [];
    try {
      for (const file of Array.from(files)) {
        const isImage = file.type.startsWith('image/');
        if (!CERTIFICATE_FILE_TYPES.includes(file.type) && !isImage) {
          toast({ title: 'File type not accepted', description: `${file.name}: use a PDF, Word document or a photo.`, variant: 'destructive' });
          continue;
        }
        if (file.size > MAX_SIZE) {
          toast({ title: 'File too large', description: `${file.name} is over 25 MB.`, variant: 'destructive' });
          continue;
        }
        const ext = (file.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
        const path = `${jobId}/certificates/${crypto.randomUUID()}.${ext}`;
        const { data, error } = await supabase.storage.from('job-attachments').upload(path, file, {
          cacheControl: '3600',
          upsert: false,
          contentType: file.type || 'application/octet-stream',
        });
        if (error) {
          toast({ title: 'Upload failed', description: `${file.name}: ${error.message}`, variant: 'destructive' });
          continue;
        }
        added.push({
          id: crypto.randomUUID(),
          name: file.name,
          type: isImage ? 'image' : 'document',
          url: getJobAttachmentPublicUrl(data.path),
          path: data.path,
          uploadedAt: new Date(),
          category: 'certificate',
        });
      }
      if (added.length > 0) {
        onCertificatesChange([...certificates, ...added]);
        toast({ title: `${added.length} certificate${added.length === 1 ? '' : 's'} added`, description: 'Press Save to keep them on the job.' });
      }
    } finally {
      setIsUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const remove = async (certificate: Attachment) => {
    try {
      const path = certificate.path || extractJobAttachmentPath(certificate.url);
      if (path) await supabase.storage.from('job-attachments').remove([path]);
    } catch (err) {
      console.error('Could not delete certificate file:', err);
    }
    onCertificatesChange(certificates.filter(c => c.id !== certificate.id));
  };

  const download = async (certificate: Attachment) => {
    setBusyId(certificate.id);
    try {
      await downloadAttachment(certificate, { jobId });
    } catch {
      toast({ title: 'Download failed', description: certificate.name, variant: 'destructive' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-3">
      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".pdf,.doc,.docx,image/*"
        className="hidden"
        aria-label="Choose certificate files"
        onChange={(e) => void handleFiles(e.target.files)}
      />
      <Button type="button" variant="outline" size="sm" onClick={() => inputRef.current?.click()} disabled={isUploading}>
        {isUploading ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Upload className="w-4 h-4 mr-1" />}
        {isUploading ? 'Uploading…' : 'Add certificate'}
      </Button>
      {certificates.length === 0 ? (
        <p className="text-xs text-muted-foreground">No certificates yet. Add a PDF, Word document or a photo of the certificate.</p>
      ) : (
        <ul className="space-y-1.5">
          {certificates.map((c) => (
            <li key={c.id} className="flex items-center gap-2 rounded-md border border-border bg-muted/30 px-2 py-1.5">
              {c.type === 'image' && thumbs[c.id] ? (
                <img src={thumbs[c.id]} alt="" className="w-9 h-9 rounded object-cover flex-shrink-0" />
              ) : c.type === 'image' ? (
                <Award className="w-5 h-5 text-amber-700 flex-shrink-0" />
              ) : (
                <FileText className="w-5 h-5 text-amber-700 flex-shrink-0" />
              )}
              <span className="text-sm truncate flex-1" title={c.name}>{c.name}</span>
              <Button type="button" variant="ghost" size="sm" className="h-7 px-2" onClick={() => void download(c)} disabled={busyId === c.id} aria-label={`Download ${c.name}`}>
                {busyId === c.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              </Button>
              <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-destructive" onClick={() => void remove(c)} aria-label={`Remove ${c.name}`}>
                <X className="w-4 h-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

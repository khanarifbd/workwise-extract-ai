import * as pdfjsLib from 'pdfjs-dist';
import PDFWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = PDFWorker;

export const extractTextFromPDF = async (file: File): Promise<string> => {
  const timeoutMs = 30000;
  
  const extractionPromise = (async () => {
    try {
      const arrayBuffer = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      
      const textParts: string[] = [];
      
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const textContent = await page.getTextContent();
        const pageText = textContent.items
          .map((item: any) => item.str)
          .join(' ');
        textParts.push(pageText);
      }
      
      const fullText = textParts.join('\n\n');
      
      if (!fullText.trim()) {
        throw new Error('PDF contains no extractable text. It may be a scanned image - try uploading as an image instead.');
      }
      
      return fullText;
    } catch (error) {
      console.error('Error extracting text from PDF:', error);
      throw new Error(`Failed to extract PDF text: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  })();

  const timeoutPromise = new Promise<never>((_, reject) => {
    setTimeout(() => reject(new Error('PDF extraction timed out after 30 seconds.')), timeoutMs);
  });

  return Promise.race([extractionPromise, timeoutPromise]);
};

/** Text of a PDF with its line breaks kept (one string per page), so the rows
 *  of a job list stay apart. Wide gaps on a line become tabs. */
export const extractPdfLinesByPage = async (file: File): Promise<string[]> => {
  const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const items = (content.items as any[])
      .filter((it) => typeof it.str === 'string' && it.str.trim())
      .map((it) => ({ str: it.str as string, x: it.transform[4] as number, y: it.transform[5] as number, w: (it.width as number) || 0 }));
    items.sort((a, b) => (Math.abs(a.y - b.y) > 2 ? b.y - a.y : a.x - b.x));
    const lines: string[] = [];
    let line = '';
    let lastY: number | null = null;
    let lastEnd = 0;
    for (const it of items) {
      if (lastY === null || Math.abs(it.y - lastY) > 2) {
        if (line) lines.push(line);
        line = it.str;
      } else {
        line += (it.x - lastEnd > 12 ? '\t' : ' ') + it.str;
      }
      lastY = it.y;
      lastEnd = it.x + it.w;
    }
    if (line) lines.push(line);
    pages.push(lines.join('\n'));
  }
  if (!pages.join('').trim()) {
    throw new Error('This PDF holds no readable text. It may be a scan.');
  }
  return pages;
};

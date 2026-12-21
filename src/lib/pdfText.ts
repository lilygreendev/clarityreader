import { pageParagraphs, PdfFragment } from '@/lib/pdfLayout';

/**
 * Reads the text of a PDF on this device. Nothing is uploaded.
 * `cancelled` is polled between pages so a long file can be abandoned.
 */
export async function readPdfText(data: ArrayBuffer, cancelled: () => boolean = () => false): Promise<string> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const worker = await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;

  const task = pdfjs.getDocument({ data: new Uint8Array(data), isEvalSupported: false });
  try {
    const doc = await task.promise;
    const paragraphs: string[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      if (cancelled()) return '';
      const page = await doc.getPage(n);
      const width = page.getViewport({ scale: 1 }).width;
      const content = await page.getTextContent();
      const fragments: PdfFragment[] = [];
      for (const item of content.items as Array<{ str?: string; transform?: number[]; width?: number; height?: number }>) {
        if (!item.str || !item.transform) continue;
        const size = item.height || Math.hypot(item.transform[2], item.transform[3]);
        fragments.push({ text: item.str, x: item.transform[4], y: item.transform[5], width: item.width || 0, height: size });
      }
      paragraphs.push(...pageParagraphs(fragments, width));
    }
    return paragraphs.join('\n\n');
  } finally {
    task.destroy().catch(() => undefined);
  }
}

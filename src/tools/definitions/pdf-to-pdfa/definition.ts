import { defineTool } from '../../types';
import { officeBrowserBytes } from '../../office/limits';

const accept = ['.pdf', 'application/pdf'] as const;

export default defineTool({
  slug: 'pdf-to-pdfa',
  category: 'pdf',
  workflow: 'browser',
  maxTotalBytes: officeBrowserBytes,
  inputs: [{ id: 'document', accept, minFiles: 1, maxFiles: 1, maxFileBytes: officeBrowserBytes }],
  copy: { en: {
    title: 'Convert PDF to PDF/A',
    description: 'Turn a PDF into a structurally validated PDF/A-2b archival copy right in your browser, with no upload.',
    searchTerms: ['pdf to pdfa', 'pdf to pdf/a', 'pdf to archival pdf', 'validate pdfa', 'archive pdf'],
    processingNote: 'This tool processes files on your device.',
    limitations: [
      'Choose one unlocked PDF up to 10 MB. Password-protected documents are rejected.',
      'Exports the PDF/A-2b archival profile. Every export is structurally checked (PDF 1.7, XMP/pdfaid markers, OutputIntents) before download.',
      'First run downloads a conversion engine of about 243 MB and needs about 1.3 GB of free memory; later runs reuse it.',
      'Conversion runs locally in your browser. Your file is never uploaded.',
      'Scanned pages need searchable text first — try Make searchable (OCR). Complex transparency or embedded files may fail with an honest message instead of a download.',
      'External conformance validation (veraPDF) runs in CI where Java is available; this page makes no external conformance claim.',
    ],
    instructions: ['Choose or drop an unlocked PDF.', 'Select Convert to PDF/A-2b.', 'Download the validated archival copy.'],
    action: 'Convert to PDF/A-2b',
    download: 'Download PDF/A',
    success: 'Your PDF/A-2b copy is ready to download.',
    files: { document: {
      label: 'PDF file',
      choose: 'Choose PDF',
      formats: '.pdf · 1 file · 10 MB per file',
    } },
    processorMessages: {
      missing: 'Choose a PDF file to continue.',
      invalid: 'This file could not be converted. Choose a valid, unlocked .pdf file.',
      encrypted: 'This PDF is password-protected. Unlock it first — try Unlock PDF — then convert the unlocked copy.',
      engine: 'The conversion engine failed to load. Check your connection and try again.',
      conformance: 'The archival export did not pass structural validation for PDF/A-2b, so no file was produced. Try Make searchable (OCR) for scanned pages, or a simpler source PDF.',
    },
    marketing: {
      subtitle: 'Convert PDFs to validated PDF/A-2b archival copies directly in your browser — free, with no uploads, watermarks, or sign-up.',
      trustBullets: [
        '100% on-device conversion — your document never leaves your browser tab',
        'Declared PDF/A-2b profile with a structural check before every download',
        'Free on Windows, Mac, Linux, iOS, and Android with no account',
      ],
      features: [
        {
          icon: 'file-text',
          title: 'Archival Copies in PDF/A-2b',
          body: 'Export a self-contained PDF/A-2b file built for long-term archiving: embedded fonts, an XMP metadata packet, and output intents that keep the document renderable without its original environment.',
        },
        {
          icon: 'shield',
          title: 'Private by Design — Zero Uploads',
          body: 'The whole conversion runs inside your browser tab using a local document engine. Nothing is transmitted to an external server while your PDF becomes an archival copy.',
        },
        {
          icon: 'zap',
          title: 'Checked Before Download, Honest on Failure',
          body: 'Every export is structurally verified — PDF 1.7 header, XMP/pdfaid markers, OutputIntents — before the download appears. If validation fails, you get a clear message and no file, never a mislabeled PDF.',
        },
        {
          icon: 'devices',
          title: 'Works Across Desktop & Mobile Browsers',
          body: 'Open the converter in Chrome, Safari, Firefox, or Edge on any laptop, tablet, or phone. The first run fetches the engine (about 243 MB); later conversions start immediately.',
        },
        {
          icon: 'layers',
          title: 'Prepare Scans and Finish the Job',
          body: 'Scanned pages need searchable text before archiving, and small files travel best. Continue directly to the companion PDF tools.',
          links: [
            { label: 'Make searchable (OCR)', href: '/pdf-tools/pdf-ocr/' },
            { label: 'Unlock PDF', href: '/pdf-tools/unlock-pdf/' },
            { label: 'Compress PDF', href: '/pdf-tools/compress-pdf/' },
          ],
        },
        {
          icon: 'share',
          title: 'Download Instantly or Share Privately',
          body: 'Save the finished archival copy straight to your device, or click Share privately afterward to generate an expiring link locked to a single verified email address.',
          links: [{ label: 'Shared files', href: '/shared-files/' }],
        },
      ],
      howToHeading: 'How to Convert a PDF to PDF/A for Free',
      howToSteps: [
        'Drag an unlocked PDF (up to 10 MB) into the dropzone, or click Choose PDF to pick one.',
        'Select Convert to PDF/A-2b to run the conversion locally in your browser.',
        'Click Download PDF/A to save your validated archival copy.',
      ],
      artworkVariant: 'convert-pdf',
      faqsHeading: 'PDF to PDF/A FAQs',
      faqs: [
        {
          question: 'Which archival profile does this tool export?',
          answer: 'PDF/A-2b: the ISO archival profile that preserves visual appearance with embedded fonts, metadata, and output intents. It is the single declared V1 profile.',
        },
        {
          question: 'Are my documents uploaded anywhere?',
          answer: 'No. The conversion engine downloads to your browser (about 243 MB on first run) and your file is converted inside your own tab with zero network uploads.',
        },
        {
          question: 'How is the archival copy validated?',
          answer: 'Every export is structurally checked in your browser — PDF 1.7 header, XMP/pdfaid markers, and OutputIntents — before the download appears. External conformance validation with veraPDF runs in CI; this page makes no external conformance claim.',
        },
        {
          question: 'What if my PDF cannot become PDF/A-2b?',
          answer: 'You get a clear message and no file — never a mislabeled download. Scanned pages usually need searchable text first (try Make searchable (OCR)), and files with complex transparency or embedded content may not convert.',
        },
        {
          question: 'Do password-protected PDFs work?',
          answer: 'No. Password-protected documents are rejected with a clear message. Unlock the PDF first, then convert the unlocked copy.',
        },
        {
          question: 'Is this PDF to PDF/A converter free?',
          answer: 'Yes. Conversion is completely free for guests with no watermark, daily limit, or account. Sign-in is only needed if you create a private recipient-only link.',
        },
      ],
      relatedSlugs: ['pdf-ocr', 'unlock-pdf', 'compress-pdf', 'merge-pdf'],
    },
  } },
});

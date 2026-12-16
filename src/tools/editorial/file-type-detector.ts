import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'File Type Detector — Magic Bytes & True MIME',
      description: 'Identify a file from its leading magic bytes rather than its extension. Inspect detected MIME type, browser declared type, exact size, and 16-byte hex header.',
    },
    marketing: {
      subtitle: 'Verify what a file actually contains by inspecting its leading signature bytes alongside the browser-declared MIME type and filename extension.',
      howToHeading: 'Detect a file from its magic bytes',
      howToSteps: [
        'Select Choose file or drop one file onto the workspace.',
        'Select File Type Detector to inspect its leading bytes.',
        'Compare Detected type and Magic bytes (first 16) against Declared type and Extension.',
      ],
      features: [
        {
          icon: 'search',
          title: 'Signature check beats file extensions',
          body: 'Reads binary headers for PDF, PNG, JPEG, GIF, WebP, WAV, AVI, ZIP, WebM, HEIC, MP4, MP3, FLAC, and Ogg before checking extensions.',
        },
        {
          icon: 'file-text',
          title: 'Full Property and Value breakdown',
          body: 'Reports filename, detected format, detected MIME, browser-declared type, lowercase extension, exact byte count, and the first 16 hex bytes.',
        },
        {
          icon: 'info',
          title: 'Catches renamed or truncated files',
          body: 'Spots mismatched extensions like a PDF saved as .txt, and falls back cleanly on truncated headers or unknown binary data.',
        },
      ],
      faqsHeading: 'File Type Detector questions',
      faqs: [
        {
          question: 'Why does a .docx or .xlsx file report as ZIP / Office Open XML?',
          answer: 'Office Open XML documents are ZIP containers starting with 50 4b 03 04. Because magic-byte checks run before extension lookup, a valid .docx or .xlsx file matches ZIP / Office Open XML first.',
        },
        {
          question: 'Why can an empty file report as Plain Text / UTF-8?',
          answer: 'When no magic signature or known text/markup extension matches, the detector checks whether the first 64 bytes are readable ASCII characters. A 0-byte file with an unlisted extension passes that empty check as Plain Text / UTF-8.',
        },
        {
          question: 'Is there a Copy output or download button?',
          answer: 'No. File Type Detector renders a read-only Property / Value table and summary line, so nothing is modified or written to a downloadable file.',
        },
      ],
      relatedSlugs: ['file-info', 'zip-browser', 'file-size-analyzer'],
    },
  },
};

export default editorial;

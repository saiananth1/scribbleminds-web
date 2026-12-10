import type { ToolMarketingContent } from '../../types';
import { advancedPdfTool } from '../../pdf/advanced-definition';

const base = advancedPdfTool('compress-pdf', 100, [{
  id: 'level',
  kind: 'radio',
  initial: 'basic',
  values: ['basic', 'moderate', 'strong'],
}], {
  title: 'Compress PDF',
  description: 'Reduce PDF file size in your browser: Basic lossless cleanup, or Moderate and Strong image rebuilds for smaller files. Best for portal upload limits.',
  searchTerms: ['compress pdf', 'reduce pdf size', 'shrink pdf', 'optimize pdf'],
  action: 'Compress PDF',
  fields: {
    level: {
      label: 'Compression strength',
      hint: 'Basic keeps text selectable. Moderate and Strong rebuild pages as images, so text becomes pixels and cannot be selected.',
      choices: {
        basic: 'Basic — lossless cleanup, keeps selectable text and page size',
        moderate: 'Moderate — smaller file, pages become images near 1700 px, text not selectable',
        strong: 'Strong (Smallest) — smallest file, pages become images near 1100 px, small text may blur',
      },
    },
  },
  limitations: ['Optimization rewrites the file structure. Scanned-image PDFs may shrink only slightly.', 'Exporting rewrites the file and can invalidate existing certificate signatures.', 'Basic keeps selectable text and page dimensions; already-compact files may stay the same size or grow slightly.', 'Moderate and Strong rebuild every page as an image (about 1700 px and 1100 px long edge at reduced quality): text becomes pixels and cannot be selected, and small text may blur.'],
  instructions: ['Choose a PDF up to 10 MB.', 'Pick a compression strength and read the approximate estimate.', 'Compress PDF and download the optimized copy.'],
});

export default {
  ...base,
  copy: {
    en: {
      ...base.copy.en,
      marketing: {
        subtitle: 'Shrink PDF file sizes directly in your browser so large documents pass strict email, scholarship, job, and visa upload limits—without sacrificing crisp vector text or creating an account.',
        trustBullets: [
          'Runs locally via WebAssembly — zero bytes uploaded to external servers',
          'Optimizes internal PDF streams and object structure for up to 100 pages (10 MB max)',
          'Free across Windows, Mac, Linux, iOS, and Android browsers',
        ],
        features: [
          {
            icon: 'compress',
            title: 'How Structural PDF Compression Works',
            body: 'Instead of blurring sharp text into low-res images, Compress PDF reorganizes object streams, recompresses Flate data, and strips unreferenced internal objects inside your browser—preserving crisp fonts and vector graphics.',
          },
          {
            icon: 'shield',
            title: 'True On-Device Document Privacy',
            body: 'Sensitive tax returns, contracts, and transcripts never leave your tab. Compression executes inside a local Web Worker powered by QPDF WebAssembly, keeping every page strictly on your hardware.',
          },
          {
            icon: 'devices',
            title: 'Works Anywhere Without Desktop Installs',
            body: 'Reduce bulky PDFs from Chrome, Safari, Firefox, or Edge on laptops, tablets, or phones—no software downloads, browser extensions, or registration forms needed.',
          },
          {
            icon: 'layers',
            title: 'Smart Workflows for Stubborn Scans & Large Files',
            body: 'Handles unlocked PDFs up to 10 MB and 100 pages. Because structure optimization keeps embedded photos intact, scan-heavy PDFs may shrink modestly—pair with page trimming or image compression when hitting tight caps.',
            links: [
              { label: 'Delete PDF Pages', href: '/pdf-tools/delete-pdf-pages/' },
              { label: 'Split PDF', href: '/pdf-tools/split-pdf/' },
              { label: 'Unlock PDF', href: '/pdf-tools/unlock-pdf/' },
              { label: 'Compress image', href: '/image-tools/compress-image/' },
            ],
          },
          {
            icon: 'sliders',
            title: 'Accessible One-Click Export & Instant Feedback',
            body: 'Keyboard-friendly controls validate file integrity, page counts, and encryption status upfront, then display the finished file size beside your download button so you know immediately if it meets portal limits.',
          },
          {
            icon: 'share',
            title: 'Download Straightaway or Share Privately',
            body: 'Save the lighter PDF directly to your device, or choose Share privately to generate an expiring link restricted to one verified recipient email address.',
            links: [{ label: 'Shared files', href: '/shared-files/' }],
          },
        ],
        howToHeading: 'How to Compress a PDF Online for Free',
        howToSteps: [
          'Select or drop an unlocked PDF (up to 10 MB and 100 pages) into the blue upload area.',
          'Verify the selected filename and byte count before starting optimization.',
          'Click Compress PDF to streamline object streams and remove unused data locally.',
          'Check the resulting file size, download your compressed copy, or share it via a recipient-only link.',
        ],
        artworkVariant: 'pdf-compress',
        faqsHeading: 'Compress PDF FAQs',
        faqs: [
          {
            question: 'How does Compress PDF reduce file size without losing text clarity?',
            answer: 'It runs QPDF optimization locally to enable object streams, recompress Flate-encoded streams, and discard unreferenced objects. Because pages are not rasterized, fonts, line art, and searchable text remain sharp.',
          },
          {
            question: 'Why did my scanned PDF only shrink by a small amount?',
            answer: 'Scanned documents store most of their weight inside already-compressed JPEG or bitmap images. Structural cleanup trims overhead without downsampling those images; to reduce scan weight further, remove unneeded pages with Delete PDF Pages or compress source photos before rebuilding with Images to PDF.',
          },
          {
            question: 'Does Compress PDF upload my file to a server?',
            answer: 'No. Optimization runs inside a local Web Worker in your browser, so no document data leaves your device unless you intentionally click Share privately after processing.',
          },
          {
            question: 'Can I compress a password-protected or digitally signed PDF?',
            answer: 'Encrypted PDFs must be decrypted first using Unlock PDF before optimization can inspect their streams. Also keep in mind that saving a restructured file will break existing cryptographic certificate signatures.',
          },
          {
            question: 'What are the size and page limits for Compress PDF?',
            answer: 'You can optimize one unlocked PDF per run up to 10 MB and 100 pages directly in browser memory.',
          },
          {
            question: 'Is this PDF compressor free to use on mobile and desktop?',
            answer: 'Yes. It works free of charge for guests on Windows, macOS, Linux, iOS, and Android browsers without accounts or watermarks.',
          },
        ],
        relatedSlugs: ['delete-pdf-pages', 'split-pdf', 'unlock-pdf', 'merge-pdf', 'pdf-converter'],
      } satisfies ToolMarketingContent,
    },
  },
} satisfies typeof base;

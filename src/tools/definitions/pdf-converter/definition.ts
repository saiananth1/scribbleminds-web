import { defineTool } from '../../types';
import { imageMessages } from '../../image/image-tool';

const maxBytes = 10 * 1024 * 1024;
const accept = [
  '.pdf', 'application/pdf',
  '.txt', 'text/plain',
  '.csv', 'text/csv',
  '.html', '.htm', 'text/html',
  '.jpg', '.jpeg', 'image/jpeg',
  '.png', 'image/png',
  '.bmp', 'image/bmp',
  '.webp', 'image/webp',
  '.avif', 'image/avif',
  '.gif', 'image/gif',
  '.tif', '.tiff', 'image/tiff',
  '.heic', '.heif', 'image/heic', 'image/heif',
  '.svg', 'image/svg+xml',
  '.psd', 'image/vnd.adobe.photoshop',
  '.cr2', 'image/x-canon-cr2',
  '.dng', 'image/x-adobe-dng',
] as const;

export default defineTool({
  slug: 'pdf-converter',
  category: 'pdf',
  workflow: 'browser',
  maxTotalBytes: maxBytes,
  inputs: [{ id: 'file', accept, minFiles: 1, maxFiles: 1, maxFileBytes: maxBytes }],
  fields: [
    { id: 'pdf-output', kind: 'select', initial: 'jpg', values: ['jpg', 'png'] },
    { id: 'paper-size', kind: 'select', initial: 'a4', values: ['a4', 'letter', 'fit'] },
    { id: 'image-orientation', kind: 'select', initial: 'portrait', values: ['portrait', 'landscape'] },
    { id: 'image-margin', kind: 'select', initial: 'none', values: ['none', 'small', 'large'] },
  ],
  copy: {
    en: {
      title: 'PDF Converter',
      description: 'Convert images, TXT, CSV, and HTML files into clean PDFs, or export PDF pages as JPG or PNG directly in your browser.',
      searchTerms: ['pdf converter', 'convert to pdf', 'pdf to image', 'universal converter', 'file to pdf'],
      processingNote: 'This tool processes files on your device.',
      limitations: [
        'One file per conversion. For bundles, use Images to PDF or Merge PDFs.',
        'Supports unlocked PDFs (up to 30 exported pages), TXT/CSV/HTML (up to 256 KiB and 50 pages), and still/animated images up to 10 MB.',
        'Image inputs export onto a white page background. HTML conversion keeps readable text and drops styles, scripts, and remote assets.',
        'Word (.doc, .docx), Excel (.xlsx), PowerPoint (.pptx), OpenDocument (.odt, .ods, .odp), and RTF files convert on their dedicated pages, and ZIP bundles on the ZIP to PDF page. Archival PDF/A-2b copies convert on the dedicated Convert PDF to PDF/A page.',
        'PDFs export as page images here. Editable Word, Excel, and PowerPoint exports and OCR are not offered in this browser converter; PDF/A exports run on the dedicated Convert PDF to PDF/A page.',
      ],
      instructions: [
        'Choose or drag a PDF, image, TXT, CSV, or HTML file into the converter.',
        'If converting from PDF, pick JPG or PNG output; if converting an image to PDF, pick paper size, orientation, and Fit-page margins.',
        'Select Convert file to process locally in your browser.',
        'Download the converted PDF or exported page images, or share privately with one verified recipient.',
      ],
      action: 'Convert file',
      download: 'Download converted file',
      success: 'Your converted output is ready to download.',
      files: {
        file: {
          label: 'Document or image file',
          choose: 'Choose file',
          formats: 'PDF, JPG, PNG, BMP, WebP, AVIF, HEIC, GIF, TIFF, SVG, PSD, DNG, CR2, TXT, CSV, HTML · 1 file · 10 MB per file',
        },
      },
      fields: {
        'pdf-output': {
          label: 'Output format when converting a PDF',
          hint: 'Used when your selected file is a PDF.',
          choices: {
            jpg: 'JPG images (one per page)',
            png: 'PNG images (one per page)',
          },
        },
        'paper-size': {
          label: 'Page size when converting an image to PDF',
          hint: 'Used when your selected file is an image.',
          choices: {
            a4: 'A4 portrait',
            letter: 'US Letter portrait',
            fit: 'Fit to image dimensions',
          },
        },
        'image-orientation': {
          label: 'Orientation when converting an image to PDF',
          hint: 'Used when your selected file is an image. Landscape swaps A4 and US Letter dimensions.',
          choices: {
            portrait: 'Portrait',
            landscape: 'Landscape',
          },
        },
        'image-margin': {
          label: 'Margins when converting an image to PDF',
          hint: 'Used when your selected file is an image. Applies to Fit to image pages.',
          choices: {
            none: 'None',
            small: 'Small',
            large: 'Large',
          },
        },
      },
      processorMessages: {
        ...imageMessages,
        invalid: 'This file could not be converted. Check that it is an unlocked PDF, valid UTF-8 TXT/CSV/HTML, or supported image.',
        characters: 'The text document contains characters outside the supported Western European PDF font.',
        pages: 'The document exceeds the browser page or row limit (50 pages or 200 CSV rows). Split it into smaller files.',
        encrypted: 'This PDF is password-protected. Unlock it with Unlock PDF before converting.',
      },
      marketing: {
        subtitle: 'Convert supported images, text logs, CSV tables, and saved HTML pages into high-quality PDFs, or export PDF pages back to JPG or PNG—free, fast, and completely inside your browser without installing software or creating an account.',
        trustBullets: [
          '100% browser-local conversion — zero file bytes leave your device',
          'Convert to PDF from 14+ image and text formats, or export PDF to JPG/PNG',
          'Works seamlessly on Windows, Mac, Linux, iOS, and Android browsers',
        ],
        features: [
          {
            icon: 'zap',
            title: 'How Does the Free PDF Converter Work?',
            body: 'Drop any supported file—like JPG, PNG, HEIC, WebP, SVG, TXT, CSV, HTML, or an existing PDF—into the electric-blue converter above. Images and text documents turn into crisp PDFs, while PDFs export cleanly to page images.',
          },
          {
            icon: 'shield',
            title: 'On-Device Privacy Without Server Uploads',
            body: 'Scribbleminds treats your files carefully: conversions run inside your own browser tab using WebAssembly and local Canvas/PDF engines. Your documents are never uploaded to external servers just to convert them.',
          },
          {
            icon: 'devices',
            title: 'Convert on Windows, Mac, Linux, iOS & Android',
            body: 'Use the online PDF converter right in Chrome, Safari, Firefox, or Edge across desktop and mobile devices—no plugins or desktop installers required. Download outputs immediately when finished.',
          },
          {
            icon: 'layers',
            title: 'Convert Between Images, Text, and PDF',
            body: 'Switch seamlessly between universal conversion here and specialized workflows when you need multi-file merging, custom page ordering, image-only extraction, or password locking.',
            links: [
              { label: 'Images to PDF', href: '/pdf-tools/images-to-pdf/' },
              { label: 'PDF to JPG', href: '/pdf-tools/pdf-to-jpg/' },
              { label: 'PDF to PNG', href: '/pdf-tools/pdf-to-png/' },
              { label: 'TXT to PDF', href: '/pdf-tools/txt-to-pdf/' },
              { label: 'CSV to PDF', href: '/pdf-tools/csv-to-pdf/' },
              { label: 'HTML to PDF', href: '/pdf-tools/html-to-pdf/' },
            ],
          },
          {
            icon: 'sliders',
            title: 'Quick Controls & Transparent Limits',
            body: 'Pick A4, US Letter, or Fit-to-Image sizing for photos, or choose JPG vs. PNG resolution when exporting PDF pages. Clear error checks verify unlocked PDFs, UTF-8 text encoding, and image dimensions before saving.',
          },
          {
            icon: 'share',
            title: 'Keep Local or Share Privately',
            body: 'Download converted files straight to your phone or computer—or deliberately share an eligible PDF or image output with one verified recipient email, an automatic expiry timer, and instant revocation.',
            links: [{ label: 'Shared files', href: '/shared-files/' }],
          },
        ],
        howToHeading: 'How to Convert to and From PDF for Free',
        howToSteps: [
          'Choose or drag & drop a supported image, TXT, CSV, HTML, or PDF file into the converter.',
          'Review your output format (JPG or PNG for PDF inputs) or paper size (A4, US Letter, or Fit for images).',
          'Click Convert file to run the conversion immediately inside your browser.',
          'Download your converted PDF or page images, or choose Share privately if you need a recipient-only link.',
        ],
        artworkVariant: 'convert-pdf',
        faqsHeading: 'PDF Converter FAQs',
        faqs: [
          {
            question: 'What file formats can I convert to and from PDF?',
            answer: 'You can convert JPG, PNG, WebP, AVIF, HEIC, GIF, TIFF, SVG, PSD, DNG, CR2, TXT, CSV, and saved HTML files to PDF, and convert unlocked PDF files (up to 30 pages) into JPG or PNG page images.',
          },
          {
            question: 'How does the browser PDF converter work?',
            answer: 'Select a file in the dropzone above. Scribbleminds automatically detects the file type, applies your selected page size or image output format, and renders the converted file directly in browser memory.',
          },
          {
            question: 'Can I convert multi-page photo bundles or merge PDFs?',
            answer: 'This universal converter converts one file at a time. To combine multiple images into a multi-page PDF, use Images to PDF or Scan to PDF; to combine multiple PDFs, use Merge PDFs.',
          },
          {
            question: 'How do I convert a file on Mac, Windows, or mobile?',
            answer: 'Open this page in any modern desktop or mobile browser—no installation needed. Choose a file from your device storage or photo library, tap Convert file, and save the download.',
          },
          {
            question: 'Is my data safe when using the PDF converter?',
            answer: 'Yes. Every conversion in this tool runs locally on your device without sending file bytes to a server. Only if you explicitly click Share privately on a finished result is that file uploaded to host a recipient-restricted link.',
          },
          {
            question: 'Is Scribbleminds a free PDF converter?',
            answer: 'Yes. All processing tools on Scribbleminds are completely free for guests with no sign-up, daily paywall, or subscription required.',
          },
        ],
        relatedSlugs: ['images-to-pdf', 'pdf-to-jpg', 'pdf-to-png', 'txt-to-pdf', 'csv-to-pdf', 'html-to-pdf'],
      },
    },
  },
});

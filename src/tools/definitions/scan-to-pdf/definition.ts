import type { ToolMarketingContent } from '../../types';
import { imageLimits } from '../../pdf/limits';
import { pdfWorkspace } from '../../pdf/tool-definitions';

const base = pdfWorkspace('scan', {
  title: 'Scan to PDF',
  description: 'Photograph paper documents with your phone or choose existing photos and combine the pages into one PDF.',
  searchTerms: ['scan documents', 'camera scanner', 'photo scan pdf'],
  limitations: [
    imageLimits,
    'Camera access depends on your device and browser. If the camera is unavailable or produces HEIC, take or export a JPEG and choose it from your device.',
    'Pages are photo images with a white background, up to 2,400 pixels per side and 5 megapixels after conversion. Automatic edge correction is unavailable here; for searchable text continue into Make PDF Searchable after saving. The PDF can be up to 80 MB.',
  ],
  instructions: ['Use Camera for each paper page, or choose JPEG and PNG images already on your device.', 'Check orientation and order, and choose a paper size.', 'Save and download your scanned PDF. The file downloads as scan.pdf; rename it after downloading to keep multiple scans apart.'],
});

export default {
  ...base,
  copy: {
    en: {
      ...base.copy.en,
      marketing: {
        subtitle: 'Snap paper pages directly with your phone’s rear camera or import existing photos, check orientation in a live preview, and save a multi-page PDF without uploading receipts or records.',
        trustBullets: [
          'Browser-based scanning — captured photos stay on your phone or computer',
          'Direct camera capture button plus batch JPEG/PNG import (up to 30 pages / 50 MB)',
          'Defaults to A4 with US Letter & Fit options, rotation, and reordering',
        ],
        features: [
          {
            icon: 'pdf',
            title: 'Capture Paper Pages Straight Into a Multi-Page PDF',
            body: 'Tap Use camera on supported phones and tablets to launch your rear camera page by page—or mix in existing photos—then preview, rotate, and export one clean scan.pdf.',
          },
          {
            icon: 'shield',
            title: 'Keep Receipts, IDs & Forms Strictly Private',
            body: 'Captured camera frames and selected photos are processed inside browser memory via Canvas and pdf-lib, ensuring personal paperwork never passes through cloud scanners.',
          },
          {
            icon: 'devices',
            title: 'Built for Mobile Cameras & Desktop Uploads',
            body: 'Works in Safari on iOS, Chrome on Android, and desktop browsers when choosing scanner or camera images saved on your computer—no mobile app subscription needed.',
          },
          {
            icon: 'layers',
            title: 'Honest Output Specs & Companion Tools',
            body: 'Supports 1–30 JPEG/PNG pages (10 MB each, 50 MB combined; exported up to 80 MB). Note that pages save as visual photos without automatic edge cropping or OCR text search—crop or rotate pages further anytime.',
            links: [
              { label: 'Images to PDF', href: '/pdf-tools/images-to-pdf/' },
              { label: 'Rotate PDF Pages', href: '/pdf-tools/rotate-pdf-pages/' },
              { label: 'Crop PDF Pages', href: '/pdf-tools/crop-pdf-pages/' },
              { label: 'HEIC to JPG', href: '/image-tools/heic-to-jpg/' },
            ],
          },
          {
            icon: 'sliders',
            title: 'Preview, Rotate, Reorder & Choose Paper Size',
            body: 'Verify legibility with zoom controls, fix sideways phone captures with 90° rotation buttons, drag or step pages into order, and switch between A4 (default), US Letter, and Fit each image.',
          },
          {
            icon: 'share',
            title: 'Instant Save or One-Recipient Private Sharing',
            body: 'Download your scanned packet straightaway, or click Share privately for PDFs up to 10 MB to create a time-limited link restricted to one verified email.',
            links: [{ label: 'Shared files', href: '/shared-files/' }],
          },
        ],
        howToHeading: 'How to Scan Documents to PDF for Free',
        howToSteps: [
          'Tap Use camera to photograph paper sheets with your device camera, or pick existing JPEG/PNG photos. Adding finished photos without the camera? Images to PDF uses the same steps with Fit each image as the default.',
          'Preview every captured page, rotate sideways sheets 90°, and arrange pages in order.',
          'Confirm your preferred Paper size (A4 by default, or switch to US Letter or Fit each image) plus orientation and Fit-page margins.',
          'Click Save scanned PDF to generate the file locally and download (as scan.pdf) or share outputs up to 10 MB. Need searchable text or tighter borders? Continue with the finished scan into Make searchable, Crop, Rotate, or Compress next.',
        ],
        artworkVariant: 'convert-pdf',
        faqsHeading: 'Scan to PDF FAQs',
        faqs: [
          {
            question: 'How does the Use camera button work?',
            answer: 'On supported mobile browsers, Use camera triggers your rear environment camera so you can snap paper documents one after another and add each shot straight into your page list.',
          },
          {
            question: 'What if my phone camera saves HEIC images or won’t open inside the browser?',
            answer: 'Some mobile setups restrict in-browser camera capture or default to HEIC. If that happens, shoot standard JPEG photos in your phone’s camera app—or convert HEIC shots with our HEIC to JPG tool—and add them with Choose images.',
          },
          {
            question: 'Does Scan to PDF auto-crop edges or run OCR for searchable text?',
            answer: 'No. It preserves your photos as crisp JPEG pages on a white sheet (capped at 2,400 px per side and 5 MP per page) without automatic perspective deskewing or optical character recognition. You can manually trim borders afterward with Crop PDF Pages, or continue with the finished scan into Make PDF Searchable.',
          },
          {
            question: 'How many scanned pages can I combine in one run?',
            answer: 'You can include between 1 and 30 still JPEG or PNG pages (up to 10 MB per image and 50 MB total input, up to 24 MP / 8,192 px per source side), producing a PDF up to 80 MB.',
          },
          {
            question: 'Are photos of my documents uploaded to a server?',
            answer: 'No. All image resizing, rotation, and PDF assembly run locally inside your browser tab. Uploading occurs only if you explicitly choose Share privately for a finished PDF up to 10 MB.',
          },
          {
            question: 'Can I rearrange or remove a blurry photo before saving?',
            answer: 'Yes. Check each page in the live zoomable preview, click Remove on any blurry shot to replace it, or use drag-and-drop and Move up / Move down controls to fix page order.',
          },
        ],
        relatedSlugs: ['images-to-pdf', 'crop-pdf-pages', 'rotate-pdf-pages', 'compress-pdf', 'heic-to-jpg'],
      } satisfies ToolMarketingContent,
    },
  },
} satisfies typeof base;

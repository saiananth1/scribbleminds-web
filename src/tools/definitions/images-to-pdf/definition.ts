import type { ToolMarketingContent } from '../../types';
import { pdfWorkspace } from '../../pdf/tool-definitions';

const base = pdfWorkspace('images', {
  title: 'Images to PDF',
  description: 'Arrange JPEG or PNG images and save them as one PDF, with one image per page.',
  searchTerms: ['jpg to pdf', 'png to pdf', 'photos to pdf', 'combine images'],
  limitations: ['1–30 still images (JPEG, PNG, BMP, GIF, WebP, HEIC, or TIFF), up to 10 MB each and 50 MB combined. Each image may have up to 24 megapixels and 8,192 pixels per side.', 'Images are saved as JPEG with a white background and scaled down if above 2,400 pixels on either side or 5 megapixels. Animated inputs export their opening frame. The PDF can be up to 80 MB.'],
  instructions: ['Choose the images to include.', 'Arrange and rotate the images, then choose paper size, orientation, and margins.', 'Select Create PDF and download the result.'],
});

export default {
  ...base,
  copy: {
    en: {
      ...base.copy.en,
      marketing: {
        subtitle: 'Combine up to 30 photos (JPEG, PNG, BMP, GIF, WebP, HEIC, or TIFF stills) into a single neatly ordered PDF right in your browser—complete with live page previews, 90° rotation controls, and Fit, A4, or US Letter layouts.',
        trustBullets: [
          '100% browser-local PDF assembly — zero photos uploaded to servers',
          'Combine up to 30 still images (50 MB total) with reorder, zoom & rotation',
          'Choose Fit each image, A4, or US Letter plus orientation and margins on desktop and mobile browsers',
        ],
        features: [
          {
            icon: 'image',
            title: 'Multi-Page Photo Assembly With Live Preview',
            body: 'Load one or more still images (JPEG, PNG, BMP, GIF, WebP, HEIC, or TIFF), inspect each image in the scrollable zoomable previewer, rotate sideways shots in 90° steps, and arrange page order before generating your PDF.',
          },
          {
            icon: 'shield',
            title: 'Private On-Device Image Conversion',
            body: 'ID cards, receipts, and personal photos remain strictly in browser memory. Canvas rendering and pdf-lib assembly happen on your hardware with zero network transfers.',
          },
          {
            icon: 'devices',
            title: 'Works Across Desktop and Mobile Browsers',
            body: 'Assemble picture albums or multi-page forms in Chrome, Safari, Firefox, or Edge on Windows, macOS, Linux, iOS, or Android—no app install required.',
          },
          {
            icon: 'layers',
            title: 'Flexible Paper Sizes & Format Companions',
            body: 'Supports 1–30 still images up to 10 MB each (50 MB total, 24 MP / 8,192 px max input). BMP, GIF, WebP, HEIC, and TIFF stills are converted through the built-in image pipeline before assembly; camera RAW and Office inputs stay out of scope here.',
            links: [
              { label: 'Scan to PDF', href: '/pdf-tools/scan-to-pdf/' },
              { label: 'HEIC to JPG', href: '/image-tools/heic-to-jpg/' },
              { label: 'WebP to JPG', href: '/image-tools/webp-to-jpg/' },
              { label: 'PDF Converter', href: '/pdf-tools/pdf-converter/' },
            ],
          },
          {
            icon: 'sliders',
            title: 'Keyboard-Accessible Ordering & Rotation',
            body: 'Drag rows into sequence or use the dedicated Move up, Move down, Rotate right, and Remove buttons, plus select Fit each image, A4, or US Letter sizing with portrait or landscape orientation and none, small, or large Fit-page margins.',
          },
          {
            icon: 'share',
            title: 'Save Locally or Share Privately Up to 10 MB',
            body: 'Download your finished PDF (up to 80 MB locally), or use Share privately on PDFs up to 10 MB to send an expiring link limited to one verified email.',
            links: [{ label: 'Shared files', href: '/shared-files/' }],
          },
        ],
        howToHeading: 'How to Convert Images to PDF for Free',
        howToSteps: [
          'Click Choose images or drag up to 30 still images (10 MB each, 50 MB total) into the workspace.',
          'Inspect pages in the preview panel, rotate any sideways photos, and drag or move rows into the exact page order.',
          'Select your Paper size option (Fit each image, A4, or US Letter), orientation, and Fit-page margins. Photos marked Scaled for PDF are reduced to 2,400 px / 5 MP at export.',
          'Click Create PDF to build the document locally, then download or share outputs up to 10 MB privately.',
        ],
        artworkVariant: 'convert-pdf',
        faqsHeading: 'Images to PDF FAQs',
        faqs: [
          {
            question: 'Which image formats can I combine in Images to PDF?',
            answer: 'You can combine 1 to 30 still images per PDF: JPEG, PNG, BMP, GIF, WebP, HEIC, and TIFF (up to 10 MB each and 50 MB combined, within 24 MP and 8,192 px per side). Animated GIF or WebP inputs export their opening frame; HEIC and TIFF previews may show a neutral card where the browser cannot render them, but the export still works.',
          },
          {
            question: 'What do the Paper size options do?',
            answer: 'Fit each image sizes every PDF page to that photo’s proportions with your chosen margin (None, Small, or Large). A4 and US Letter place each photo centered inside standard printable page dimensions with balanced margins, in portrait or landscape orientation.',
          },
          {
            question: 'How are transparent PNGs and oversize photos handled?',
            answer: 'Transparent regions are filled onto a crisp white background, EXIF orientation is respected, and the workspace shows a running total plus a Scaled for PDF badge on photos above 2,400 pixels or 5 megapixels. Images are encoded as high-quality JPEG so the combined PDF stays manageable (up to 80 MB).',
          },
          {
            question: 'Are my images uploaded to a server?',
            answer: 'No. Every image is decoded, rotated, and embedded directly inside your browser tab, so nothing leaves your device unless you later choose Share privately.',
          },
          {
            question: 'Can I reorder or rotate photos after selecting them?',
            answer: 'Yes. Before exporting, use drag-and-drop or the Move up and Move down buttons to change page sequence, and use Rotate right to turn individual images in 90° increments.',
          },
          {
            question: 'How is Images to PDF different from PDF Converter?',
            answer: 'PDF Converter converts one file at a time (including single HEIC, WebP, SVG, or PSD files). Images to PDF lets you combine up to 30 JPEG/PNG images into a multi-page PDF with interactive ordering, rotation, and paper selection.',
          },
        ],
        relatedSlugs: ['scan-to-pdf', 'merge-pdf', 'pdf-converter', 'heic-to-jpg', 'compress-pdf'],
      } satisfies ToolMarketingContent,
    },
  },
} satisfies typeof base;

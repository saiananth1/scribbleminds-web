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
      seo: {
        title: 'Images to PDF — Combine Photos One per Page, in Your Order',
        description: 'Combine up to 30 JPG, PNG, WebP, HEIC, BMP, GIF, or TIFF photos into one PDF in your browser — one image per page, your order, Fit, A4, or US Letter paper.',
        heading: 'Images to PDF',
      },
      marketing: {
        subtitle: 'Put photos, scans, and screenshots into one PDF — one image per page, in the order you arrange them, without uploading them.',
        trustBullets: [
          '1–30 still images up to 10 MB each (50 MB combined), processed on your device',
          'One image per page, in your arranged order — rotate a page 90° before creating',
          'Fit each image, A4, or US Letter, portrait or landscape, with margin choices in Fit mode',
        ],
        example: {
          title: 'Two small images, two differently sized pages',
          input: 'scene.png · 120 × 80 px\nred-and-transparent.png · 48 × 24 px\nPaper size: Fit each image · Margins: None · Portrait',
          output: 'images.pdf — 2 pages\nPage 1: 612 × 408 pt (scene scaled into the Letter-width frame)\nPage 2: 612 × 306 pt (same proportional scaling)',
          note: 'Fit mode sizes each page to its image scaled proportionally into a US Letter frame (612 × 792 pt), so small images produce large page boxes. Switch to A4 or US Letter for fixed-size sheets (842 × 595 pt in the A4 landscape check) with the image fitted inside an 18 pt inset. Verified against the repository fixtures in tests/images-to-pdf-editorial.spec.ts.',
        },
        comparison: {
          title: 'Fit, A4, or US Letter — which page size?',
          columns: ['', 'Fit each image', 'A4 / US Letter'],
          rows: [
            ['Page size', 'Each page matches its image, scaled proportionally into a Letter frame.', 'Every page is the exact sheet: A4 595 × 842 pt or Letter 612 × 792 pt (swapped in landscape).'],
            ['Margins', 'None, Small (18 pt), or Large (36 pt) added around the image.', 'Fixed 18 pt inset; the image is fitted inside and centered.'],
            ['Use it when', 'The PDF is for screens or portals that accept any page size.', 'You will print it, or a form expects standard paper.'],
          ],
        },
        features: [
          {
            icon: 'layers',
            title: 'Your order, one image per page',
            body: 'Add up to 30 stills (JPEG, PNG, BMP, GIF, WebP, HEIC, or TIFF), then drag rows into sequence or use Move up, Move down, Rotate right, and Remove on each thumbnail. Page order in the download follows the arranged list, and each image gets exactly one page — this tool does not lay several photos on a single sheet.',
          },
          {
            icon: 'sliders',
            title: 'Fit, A4, or Letter — sized before you run',
            body: 'Fit each image (the default) scales every image proportionally into a 612 × 792 pt Letter frame and sizes the page to match, adding your choice of no margin or 18/36 pt around it. A4 (595 × 842 pt) and US Letter (612 × 792 pt) keep fixed sheets with an 18 pt inset, and Landscape swaps width and height. Small images are scaled up to that frame in Fit mode, so page points can greatly exceed pixel counts.',
            links: [
              { label: 'Scan to PDF', href: '/pdf-tools/scan-to-pdf/' },
              { label: 'Merge PDFs', href: '/pdf-tools/merge-pdf/' },
            ],
          },
          {
            icon: 'shield',
            title: 'Converted once, on your device',
            body: 'BMP, GIF, WebP, HEIC, and TIFF inputs are first converted to JPEG in your browser (animated inputs export their opening frame), then each page is drawn as a quality-92 JPEG on a white background, scaled down when above 2,400 px on a side or 5 megapixels — the workspace badges those photos “Scaled for PDF”. Transparent pixels become white. Nothing is uploaded unless you share the finished PDF.',
          },
        ],
        howToHeading: 'Combine images into one PDF',
        howToSteps: [
          'Choose up to 30 still images (JPEG, PNG, BMP, GIF, WebP, HEIC, or TIFF), each up to 10 MB and 50 MB combined.',
          'Reorder the thumbnails into page order and rotate any sideways image in 90° steps.',
          'Pick Fit each image, A4, or US Letter; choose Portrait or Landscape, and a margin in Fit mode (None, Small, or Large).',
          'Select Create PDF and download images.pdf. BMP, GIF, WebP, HEIC, and TIFF inputs are converted to JPEG pages on your device first.',
        ],
        artworkVariant: 'convert-pdf',
        faqsHeading: 'Images to PDF',
        faqs: [
          {
            question: 'How many images, and which formats?',
            answer: '1 to 30 still images per PDF: JPEG, PNG, BMP, GIF, WebP, HEIC, and TIFF, each up to 10 MB (50 MB combined), within 24 megapixels and 8,192 px per side. Animated GIF or WebP inputs export their opening frame, and animated PNGs are rejected with a “choose a still PNG” message. HEIC or TIFF previews may show a neutral card in browsers that cannot render them, but export still works.',
          },
          {
            question: 'Will pages be A4 by default?',
            answer: 'No. The default Paper size is Fit each image: each page is sized to its image scaled proportionally into a 612 × 792 pt Letter frame, with your chosen margin (None, Small 18 pt, or Large 36 pt) added around it. Choose A4 (595 × 842 pt) or US Letter (612 × 792 pt) when every page must be the same standard sheet, fitted inside an 18 pt inset; Landscape swaps the dimensions.',
          },
          {
            question: 'What happens to transparency and resolution?',
            answer: 'Pages are drawn as JPEG on a solid white background, so transparent pixels become white. Images above 2,400 px on either side or 5 megapixels are scaled down for the PDF (badged “Scaled for PDF”), and encoding is quality 92. In Fit mode a small image is scaled up to the Letter-width frame — the measured 120 × 80 px fixture becomes a 612 × 408 pt page — which enlarges the page box without adding detail.',
          },
          {
            question: 'Can I reorder or rotate photos after selecting them?',
            answer: 'Yes. Drag rows into sequence or use Move up and Move down, and turn an individual page with Rotate right in 90° steps before creating. The download keeps that exact order, one image per page, and the selected total is shown as “N images selected · size of 50 MB” while you build the list.',
          },
          {
            question: 'Why does a HEIC or WebP photo become a JPEG page?',
            answer: 'Non-JPEG/PNG inputs are converted to a JPEG still on your device first, with recorded orientation applied, so every format lands in the same quality-92 JPEG pipeline. Your original files are never modified, and camera metadata is not carried into the PDF pages.',
          },
          {
            question: 'Is my PDF uploaded anywhere?',
            answer: 'No. Decoding, conversion, rotation, and PDF assembly run in your browser tab, with a running combined-size total against the 50 MB limit. The finished PDF (up to 80 MB) is uploaded only if you choose Share privately, subject to the share size limit.',
          },
        ],
        relatedSlugs: ['scan-to-pdf', 'merge-pdf', 'pdf-converter', 'heic-to-jpg', 'compress-pdf'],
      } satisfies ToolMarketingContent,
    },
  },
} satisfies typeof base;

import { editDefinition } from '../../image/edit-tools';
import { defineTool } from '../../types';

const base = editDefinition('compress-image');

export default defineTool({
  ...base,
  copy: {
    ...base.copy,
    en: {
      ...base.copy.en,
      marketing: {
        subtitle:
          'Shrink JPG, PNG, HEIC, WebP, AVIF, GIF, or TIFF images to fit an exact maximum byte limit in JPG or WebP—fast, free, and processed privately inside your browser without installing software or creating an account.',
        trustBullets: [
          'Hit an exact byte ceiling from 1 byte up to 16 MiB via automated quality search',
          'Runs inside your browser tab with WebAssembly—zero files leave your device',
          'Export universally compatible JPG or transparency-preserving lossy WebP',
        ],
        features: [
          {
            icon: 'compress',
            title: 'Target a Strict Maximum Byte Limit',
            body: 'Type the exact byte ceiling your portal or upload form allows—such as 250,000 bytes for ~250 KB—and the encoder binary-searches quality levels 5 through 94 to keep the sharpest detail that fits under your cap.',
          },
          {
            icon: 'sliders',
            title: 'Optional Smart Dimension Scaling',
            body: 'Need to fit a high-resolution camera photo under a small KB ceiling? Check Allow smaller dimensions to let the tool step width and height down by 70% per pass whenever reducing quality alone cannot meet your target.',
            links: [
              { label: 'Resize Image', href: '/image-tools/resize-image/' },
              { label: 'Portal Size Guide', href: '/guides/resize-and-compress-images-to-exact-kb/' },
            ],
          },
          {
            icon: 'image',
            title: 'Choose JPG Compatibility or WebP Alpha',
            body: 'Select JPG for maximum acceptance on government, job, and school forms (transparent pixels render on white), or pick WebP for compact lossy files that preserve transparent backgrounds.',
            links: [
              { label: 'PNG to JPG', href: '/image-tools/png-to-jpg/' },
              { label: 'HEIC to JPG', href: '/image-tools/heic-to-jpg/' },
            ],
          },
          {
            icon: 'shield',
            title: 'On-Device Privacy & Clean Metadata',
            body: 'ID photos, receipts, and personal images stay strictly in local browser memory using Magick WebAssembly. EXIF orientation is baked in automatically and camera or location tags are stripped from the 8-bit sRGB export.',
          },
          {
            icon: 'devices',
            title: 'Compress on Desktop, Tablet & Phone',
            body: 'Reduce image file size directly in Chrome, Safari, Firefox, or Edge across Windows, Mac, Linux, iOS, and Android—with zero plugins, apps, or account registration required.',
          },
          {
            icon: 'share',
            title: 'Check Exact Output Bytes & Share Privately',
            body: 'Confirm the exact byte count, pixel dimensions, and visual preview right after compression, download to your device, or click Share privately to create an expiring link locked to one verified email (up to 10 MB).',
            links: [{ label: 'Shared files', href: '/shared-files/' }],
          },
        ],
        howToHeading: 'How to Compress an Image Under a Byte Limit',
        howToSteps: [
          'Click Choose image or drag a JPG, PNG, WebP, AVIF, GIF, TIFF, or HEIC file (up to 16 MiB) into the dropzone.',
          'Set your Maximum bytes limit (default 250,000) and select JPG or WebP under Output format.',
          'Enable Allow smaller dimensions if an oversized photo needs automatic downscaling to satisfy a tight byte ceiling.',
          'Click Compress image, verify the exact byte count and pixel dimensions, then download or share privately.',
        ],
        artworkVariant: 'image-edit',
        faqsHeading: 'Compress Image FAQs',
        faqs: [
          {
            question: 'How does the exact byte ceiling and quality binary search work?',
            answer:
              'After you enter a Maximum bytes ceiling (anywhere from 1 to 16,777,216 bytes), the encoder runs a binary search between quality 5 and quality 94 in your chosen output format. It automatically selects the highest quality level whose resulting file size is less than or equal to your byte limit.',
          },
          {
            question: 'How does Allow smaller dimensions help meet tight file-size caps?',
            answer:
              'When Allow smaller dimensions is off, only encoder quality is reduced; if quality 5 still exceeds your byte limit, an unreachable-ceiling alert lets you adjust settings. When Allow smaller dimensions is checked, the tool progressively scales image dimensions to 70% per pass using Lanczos filtering and re-runs the quality search until the file fits under your byte cap (down to 1 × 1 px if needed).',
          },
          {
            question: 'Should I choose JPG or WebP as my compressed output format?',
            answer:
              'Pick JPG when submitting to legacy upload forms, visa portals, or document systems that require standard JPEG files; transparent areas in PNG or WebP sources are composited over a white background. Pick WebP when your destination supports modern images and you want lossy compression with alpha transparency intact.',
          },
          {
            question: 'Which source formats, dimensions, and animations are accepted?',
            answer:
              'You can load still JPG, PNG, WebP, AVIF, and HEIC images, 8-bit RGB/RGBA TIFF files, or animated GIF and WebP files up to 16 MiB, 4,096 pixels per side, and 12.5 megapixels (animated inputs up to 48 frames / 12 million combined frame pixels). Animated GIF/WebP inputs and multi-page TIFFs export their first displayed frame or page.',
          },
          {
            question: 'Are my photos uploaded to a server during compression?',
            answer:
              'No. Decoding, downscaling, and compression run locally inside a browser Web Worker on your hardware, and embedded GPS or camera tags are cleared from the output. A file is uploaded only if you choose Share privately on a finished result.',
          },
          {
            question: 'How can I confirm the exact output size before uploading elsewhere?',
            answer:
              'As soon as compression finishes, the result row shows the exact output byte count (for example, 241,812 bytes), final width × height pixel dimensions, and a live preview image so you can verify sharpness before downloading.',
          },
        ],
        relatedSlugs: ['resize-image', 'crop-image', 'bulk-resize-images', 'png-to-jpg', 'heic-to-jpg', 'images-to-pdf'],
      },
    },
  },
});

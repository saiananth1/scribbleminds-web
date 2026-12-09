import { editDefinition } from '../../image/edit-tools';
import { defineTool } from '../../types';

const base = editDefinition('rotate-image');

export default defineTool({
  ...base,
  copy: {
    ...base.copy,
    en: {
      ...base.copy.en,
      marketing: {
        subtitle:
          'Turn sideways or upside-down JPG, PNG, HEIC, WebP, AVIF, GIF, or TIFF images by 90° clockwise, 90° counterclockwise, or 180°—free, crisp, and rotated locally inside your browser as a lossless PNG.',
        trustBullets: [
          'Exact 90°, 180°, and 270° (90° counterclockwise) orthogonal turns with zero blur',
          'Applies camera EXIF orientation automatically before your selected turn',
          'Runs privately inside your browser tab and exports lossless PNG with transparency',
        ],
        features: [
          {
            icon: 'rotate',
            title: '90° Clockwise, 90° Counterclockwise & 180° Turns',
            body: 'Straighten sideways phone photos, vertical receipts, or inverted scans in one click. Pick 90° clockwise, 90° counterclockwise (270°), or 180° right from the Rotation selector.',
          },
          {
            icon: 'zap',
            title: 'Automatic EXIF Orient + Crisp Pixel-Grid Turns',
            body: 'Phone cameras often save orientation as metadata instead of rotating pixels. The decoder applies existing EXIF orientation first so the preview matches your screen, then rotates pixels cleanly on the grid without soft resampling.',
          },
          {
            icon: 'image',
            title: 'Dimension Swapping & Transparent PNG Export',
            body: 'Quarter turns cleanly swap width and height to convert landscape shots to portrait (or vice versa), exporting an 8-bit sRGB PNG that keeps transparent backgrounds untouched.',
            links: [
              { label: 'Flip Image', href: '/image-tools/flip-image/' },
              { label: 'Crop Image', href: '/image-tools/crop-image/' },
            ],
          },
          {
            icon: 'shield',
            title: 'On-Device Security & Metadata Stripping',
            body: 'Documents, ID cards, and personal snapshots stay strictly inside your browser memory using Magick WebAssembly. Location and camera EXIF metadata are removed from the exported PNG.',
          },
          {
            icon: 'devices',
            title: 'Rotate From Any Desktop or Mobile Browser',
            body: 'Fix image orientation immediately in Safari, Chrome, Firefox, or Edge on iOS, Android, Mac, Windows, or Linux—with no desktop software or login needed.',
          },
          {
            icon: 'share',
            title: 'Verify Final Dimensions & Share Privately',
            body: 'Confirm the rotated result preview and updated width × height pixel dimensions before saving locally, or send an expiring recipient-only download link with Share privately (up to 10 MB).',
            links: [
              { label: 'Resize Image', href: '/image-tools/resize-image/' },
              { label: 'Shared files', href: '/shared-files/' },
            ],
          },
        ],
        howToHeading: 'How to Rotate an Image Online for Free',
        howToSteps: [
          'Click Choose image or drag a JPG, PNG, WebP, AVIF, GIF, TIFF, or HEIC photo (up to 16 MiB) into the dropzone.',
          'Check the Original image preview to see its current upright state after EXIF orientation is read.',
          'Select 90° clockwise, 90° counterclockwise, or 180° under Rotation.',
          'Click Rotate image to inspect the updated pixel dimensions and download your PNG locally or share privately.',
        ],
        artworkVariant: 'image-edit',
        faqsHeading: 'Rotate Image FAQs',
        faqs: [
          {
            question: 'Which rotation angles are supported—and what does 270° mean?',
            answer:
              'You can choose 90° clockwise, 90° counterclockwise (which equals a 270° clockwise rotation), or 180° to turn an image upside down. Because every choice is an exact 90-degree multiple, pixels move cleanly without interpolation softening.',
          },
          {
            question: 'How does rotation change image width and height?',
            answer:
              'Rotating by a quarter turn—either 90° clockwise or 90° counterclockwise (270°)—swaps the image’s width and height (for example, 4,000 × 3,000 px becomes 3,000 × 4,000 px). Rotating 180° keeps the exact same width and height while inverting the image top-to-bottom and left-to-right.',
          },
          {
            question: 'How are camera EXIF orientation tags handled before rotation?',
            answer:
              'When your file loads, the decoder reads and applies its embedded EXIF orientation automatically so the Original image preview matches how modern viewers display it. Your chosen 90°, 180°, or 270° turn then rotates cleanly from that upright orientation.',
          },
          {
            question: 'What input formats, pixel limits, and animations are supported?',
            answer:
              'You can upload still JPG, PNG, WebP, AVIF, and HEIC images, 8-bit RGB/RGBA TIFFs, or GIF/WebP animations up to 16 MiB, 4,096 px per side, and 12.5 megapixels (animated inputs up to 48 frames / 12 million combined frame pixels). Rotated outputs download as lossless 8-bit sRGB PNGs with transparency kept; animated inputs and multi-page TIFFs rotate their first frame or page.',
          },
          {
            question: 'Are my photos uploaded to a server when I rotate them?',
            answer:
              'No. Decoding and rotation happen locally inside a browser Web Worker on your hardware, and embedded camera or GPS tags are stripped from the PNG download. Files leave your device only if you choose Share privately on a finished result.',
          },
          {
            question: 'How do I mirror an image horizontally or convert the rotated PNG to JPG?',
            answer:
              'To mirror pixels left-to-right or top-to-bottom without changing width and height, use Flip image. To convert a rotated PNG into a JPG or compress it under a specific byte cap, run it through PNG to JPG or Compress image.',
          },
        ],
        relatedSlugs: ['flip-image', 'crop-image', 'resize-image', 'compress-image', 'rotate-pdf-pages', 'png-to-jpg'],
      },
    },
  },
});

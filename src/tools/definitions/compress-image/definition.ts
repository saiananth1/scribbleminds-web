import type { ToolMarketingContent } from '../../types';
import { editDefinition } from '../../image/edit-tools';
import { defineTool } from '../../types';

const base = editDefinition('compress-image');

export default defineTool({
  ...base,
  copy: {
    ...base.copy,
    en: {
      ...base.copy.en,
      seo: {
        title: 'Compress Image to a Byte Limit — JPG or WebP',
        description: 'Set a maximum file size in bytes and download a JPG or WebP that fits. Quality is searched first; smaller dimensions are used only if you allow them.',
        heading: 'Compress image',
      },
      fields: {
        bytes: {
          label: 'Maximum bytes',
          hint: 'Enter the exact limit in bytes, for example 200000 for a 200 KB limit counted at 1,000 bytes per KB.',
        },
        output: { label: 'Output format', choices: { jpg: 'JPG', webp: 'WebP' } },
        downscale: {
          label: 'Allow smaller dimensions',
          hint: 'Only used when reducing quality cannot meet the ceiling.',
        },
      },
      marketing: {
        subtitle:
          'Enter the upload limit in bytes. The tool encodes JPG or WebP and keeps the highest quality that fits under that limit, on your device.',
        trustBullets: [
          'Maximum bytes accepts 1 to 16,777,216; a limit the encoder cannot reach ends in an error, not an oversized download',
          'Pixel dimensions stay the same unless you allow smaller dimensions',
          'The result shows its exact byte count and dimensions before you download',
        ],
        comparison: {
          title: 'Choose JPG or WebP for your destination',
          columns: ['Destination', 'Choose', 'Result'],
          rows: [
            ['Upload form, email, or older software that lists JPG or JPEG', 'JPG', 'Lossy JPG that opens almost anywhere. Transparent areas become white.'],
            ['Website or app that accepts WebP and needs a transparent background', 'WebP', 'Lossy WebP that keeps transparent areas transparent.'],
          ],
        },
        example: {
          title: 'Meet a 100,000-byte limit without resizing',
          input: 'photo-noise.png · PNG · 800 × 600 px · 1,338,505 bytes\nMaximum bytes: 100000\nOutput format: JPG\nAllow smaller dimensions: off',
          output: 'photo-noise-compress.jpg · 99,361 bytes\n800 × 600 px',
          note: 'Reducing quality alone met this limit, so the width and height did not change. Your own image will land at a different byte count under the same limit.',
        },
        features: [
          {
            icon: 'sliders',
            title: 'Quality is searched for you',
            body: 'There is no quality slider to guess. The encoder searches quality levels from 5 to 94 and keeps the highest one whose file is at or under your Maximum bytes. If even quality 5 is over the limit at the current size, the tool fails unless smaller dimensions are allowed.',
          },
          {
            icon: 'compress',
            title: 'Smaller dimensions only when you allow them',
            body: 'With Allow smaller dimensions off, the pixel dimensions never change. With it on, the image is scaled to 70% of its size per pass and the quality search runs again, down to 1 × 1 px if needed. The finished width and height are shown with the result, so check them before you upload.',
          },
          {
            icon: 'shield',
            title: 'Transparency, orientation, and metadata',
            body: 'JPG has no transparency channel, so transparent areas are placed on white; WebP keeps them transparent. EXIF orientation is applied before export, and camera and location metadata are removed from the 8-bit sRGB output.',
          },
        ],
        howToHeading: 'Compress an image under a byte limit',
        howToSteps: [
          'Choose a JPG, PNG, WebP, AVIF, GIF, TIFF, HEIC, BMP, or TGA image up to 16 MiB.',
          'Enter Maximum bytes (default 250,000) and choose JPG or WebP. For a 200 KB limit counted at 1,000 bytes per KB, enter 200000.',
          'Leave Allow smaller dimensions off to keep the original pixel dimensions, or check it if a smaller image is acceptable.',
          'Select Compress image. Check the exact byte count and dimensions shown, then download the file.',
        ],
        artworkVariant: 'image-edit',
        faqsHeading: 'Compress Image',
        faqs: [
          {
            question: 'How do I compress an image to a specific KB limit?',
            answer:
              'The Maximum bytes field takes bytes, not KB. Convert the limit first: a 100 KB limit is 100000 bytes if the form counts 1 KB as 1,000 bytes, or 102400 bytes if it counts 1 KB as 1,024 bytes. Entering 100000 stays under either count. The tool then keeps the highest quality whose output is at or under the bytes you entered.',
          },
          {
            question: 'Does compressing to a byte limit resize my image?',
            answer:
              'Not by default. Quality is searched between 5 and 94 while the width and height stay exactly as they are. Dimensions change only if you check Allow smaller dimensions and quality 5 still exceeds your limit; the image is then scaled to 70% per pass and re-encoded until it fits or reaches 1 × 1 px. The result shows the final dimensions either way.',
          },
          {
            question: 'Should I choose JPG or WebP?',
            answer:
              'Choose JPG when the destination lists JPG or JPEG — most upload forms and older software accept it everywhere, and transparent areas from a PNG or WebP source are filled white. Choose WebP when the destination accepts WebP: it is lossy like JPG, keeps transparency, and is often smaller than a comparable JPG at similar visual quality. If a form rejects WebP, re-run with JPG.',
          },
          {
            question: 'What happens if the byte limit is too small to reach?',
            answer:
              'No file is downloaded. The tool shows “The encoder could not reach this byte ceiling. Increase the ceiling or allow smaller dimensions.” To recover, raise Maximum bytes, check Allow smaller dimensions, or try the other output format. If it still cannot fit, the message becomes “Increase the ceiling or try a different output format” — cropping empty background or resizing the image first with Resize Image usually makes a tight limit reachable.',
          },
          {
            question: 'Which files are accepted, and what happens to animation and metadata?',
            answer:
              'Still JPG, PNG, WebP, AVIF, and HEIC images, 8-bit RGB or RGBA TIFF files, and BMP and TGA images up to 16 MiB, 4,096 pixels on either side, and 12.5 megapixels. Animated GIF and WebP files and multi-page TIFFs export their first frame or page. EXIF orientation is applied, then camera and location metadata are stripped; exports use 8-bit sRGB pixels.',
          },
          {
            question: 'Are my images uploaded anywhere?',
            answer:
              'No. Decoding, quality search, and any downscaling run on your device in a browser worker, and GPS or camera tags are cleared from the output. A file is uploaded only if you choose Share privately on a finished result, which sends that result — not your original — to host an expiring link for one verified recipient.',
          },
        ],
        relatedSlugs: ['resize-image', 'crop-image', 'bulk-resize-images', 'png-to-jpg', 'heic-to-jpg', 'images-to-pdf'],
      } satisfies ToolMarketingContent,
    },
  },
});

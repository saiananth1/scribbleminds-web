import { editDefinition } from '../../image/edit-tools';
import type { BrowserTool } from '../../types';

const base = editDefinition('upscale-image');

export default {
  ...base,
  copy: {
    ...base.copy,
    en: {
      ...base.copy.en,
      marketing: {
        subtitle:
          'Scale images up to 2×, 3×, or 4× their original pixel dimensions using high-precision Lanczos resampling—fast, free, and processed privately in your browser.',
        trustBullets: [
          '100% browser-local Lanczos scaling — no image files leave your device',
          'Exact 2×, 3×, and 4× enlargement exported as lossless PNG up to 12.5 MP',
          'Compatible with Windows, Mac, Linux, iOS, and Android browsers',
        ],
        features: [
          {
            icon: 'spark',
            title: '2×, 3×, and 4× Lanczos Enlargement',
            body: 'Choose a 2×, 3×, or 4× multiplier to scale width and height proportionally. Lanczos filtering weighs neighboring pixels mathematically to keep diagonal lines and curves far smoother than basic pixel stretching.',
          },
          {
            icon: 'image',
            title: 'Lossless PNG Output With Alpha Transparency',
            body: 'Your enlarged picture saves as a crisp, lossless 8-bit sRGB PNG—preserving transparent backgrounds on graphics or logos without introducing blotchy JPG compression halos.',
          },
          {
            icon: 'shield',
            title: 'On-Device Processing & Automatic Metadata Cleanup',
            body: 'Resampling executes inside a local WebAssembly worker right in your browser tab. Sideways images are auto-rotated via EXIF orientation, while embedded camera and GPS details are removed.',
          },
          {
            icon: 'sliders',
            title: 'Clear Dimension Guardrails & Next-Step Tools',
            body: 'Automatic checks ensure the enlarged output stays within 4,096 pixels per side and 12.5 megapixels. Trim extra margins beforehand or compress oversized PNG exports afterward.',
            links: [
              { label: 'Resize Image', href: '/image-tools/resize-image/' },
              { label: 'Crop Image', href: '/image-tools/crop-image/' },
              { label: 'Compress Image', href: '/image-tools/compress-image/' },
              { label: 'PNG to JPG', href: '/image-tools/png-to-jpg/' },
            ],
          },
          {
            icon: 'devices',
            title: 'Enlarge Graphics on Any Desktop or Mobile Browser',
            body: 'Upscale small avatars, UI captures, or legacy photos up to 16 MB in Chrome, Safari, Firefox, or Edge with no plugins or desktop utilities to install.',
          },
          {
            icon: 'share',
            title: 'Direct Download or Expiring Private Sharing',
            body: 'Download the upscaled PNG immediately, or send eligible PNGs up to 10 MB through Share privately with an automatic expiry window and single-email access.',
            links: [{ label: 'Shared files', href: '/shared-files/' }],
          },
        ],
        howToHeading: 'How to Upscale an Image Online for Free',
        howToSteps: [
          'Pick or drop a supported image (JPG, PNG, WebP, AVIF, GIF, TIFF, or HEIC up to 16 MB) into the workspace.',
          'Select 2×, 3×, or 4× in the Enlargement menu so the scaled result stays within 4,096 px per side and 12.5 megapixels.',
          'Click Upscale image to run Lanczos resampling directly inside your browser.',
          'Check the output dimensions and download your enlarged PNG, or share eligible results privately.',
        ],
        artworkVariant: 'image-edit',
        faqsHeading: 'Upscale Image FAQs',
        faqs: [
          {
            question: 'How do 2×, 3×, and 4× Lanczos upscaling work?',
            answer:
              'Selecting 2×, 3×, or 4× multiplies both image width and height by that factor using ImageMagick Lanczos resampling, a windowed sinc interpolation method that preserves edge contrast and minimizes jagged stair-stepping better than nearest-neighbor or simple bilinear scaling.',
          },
          {
            question: 'What are the maximum image sizes for 2×, 3×, and 4× enlargement?',
            answer:
              'The final upscaled PNG must fit within 4,096 pixels on each side and 12.5 million pixels overall—meaning source images can be up to roughly 2,048 px per side (~3.1 MP) for 2×, ~1,365 px (~1.38 MP) for 3×, or 1,024 px (~0.78 MP) for 4×. Crop unnecessary edges first if you hit a dimension limit.',
          },
          {
            question: 'Does Lanczos upscaling add AI-generated detail or fix blurry focus?',
            answer:
              'No. Lanczos resampling calculates intermediate pixels strictly from existing image data without generative AI guessing. Sharp icons, clean illustrations, and clear photos scale cleanly without hallucinated artifacts, whereas heavily blurred or compressed originals will remain soft when enlarged.',
          },
          {
            question: 'Which input formats are accepted, and is transparency preserved?',
            answer:
              'You can upscale JPG, PNG, WebP, AVIF, first-frame GIF, first-page 8-bit RGB TIFF, and still HEIC files up to 16 MB. Every result exports as a lossless 8-bit sRGB PNG with existing transparent pixels preserved.',
          },
          {
            question: 'Why is the upscaled PNG larger, and can I resize to exact pixels instead?',
            answer:
              'Enlarging dimensions multiplies pixel count (4× scaling creates 16 times as many pixels) and saving losslessly as PNG avoids compression loss. If you need custom pixel targets, use Resize Image; if you need a smaller file size afterward, run the result through Compress Image or PNG to JPG.',
          },
          {
            question: 'Is Upscale image free, and do my images stay on my device?',
            answer:
              'Yes. The tool is free for guests with no account required, processes every image locally in browser memory with zero server uploads, and removes EXIF location and camera metadata from the download.',
          },
        ],
        relatedSlugs: ['resize-image', 'crop-image', 'compress-image', 'photo-editor', 'png-to-jpg', 'images-to-pdf'],
      },
    },
  },
} satisfies BrowserTool;

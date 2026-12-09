import { editDefinition } from '../../image/edit-tools';
import { defineTool } from '../../types';

const base = editDefinition('resize-image');

export default defineTool({
  ...base,
  copy: {
    ...base.copy,
    en: {
      ...base.copy.en,
      marketing: {
        subtitle:
          'Resize JPG, PNG, HEIC, WebP, AVIF, GIF, or TIFF images by proportional fit, exact pixel width and height, or percentage scale—fast, free, and exported locally in your browser as a crisp lossless PNG.',
        trustBullets: [
          'Three sizing modes: Fit within dimensions, Exact dimensions, or 1%–400% Scale',
          'Sharp Lanczos resampling inside your browser with zero server uploads',
          'Exports lossless 8-bit sRGB PNG files with transparency preserved',
        ],
        features: [
          {
            icon: 'sliders',
            title: 'Fit, Exact, or Percentage Resize Modes',
            body: 'Choose Fit within dimensions to stay under target pixel bounds without distortion, Exact dimensions to lock both width and height to exact values, or Percentage of original to scale uniformly from 1% up to 400%.',
          },
          {
            icon: 'zap',
            title: 'Crisp Lanczos Pixel Resampling',
            body: 'Resizing runs through Lanczos filtering in local WebAssembly to keep edges clean and textures detailed whether you are shrinking a large phone snapshot or enlarging graphics within the 4,096 px per-side ceiling.',
          },
          {
            icon: 'image',
            title: 'Lossless PNG Export & Transparency Support',
            body: 'Resized graphics save as lossless PNGs so UI screenshots, logos, and transparent alpha backgrounds stay sharp. Need to hit a strict KB ceiling afterward? Send your resized PNG straight into Compress image.',
            links: [
              { label: 'Compress Image', href: '/image-tools/compress-image/' },
              { label: 'Crop Image', href: '/image-tools/crop-image/' },
            ],
          },
          {
            icon: 'shield',
            title: 'Browser-Local Privacy & Metadata Removal',
            body: 'Your pictures stay inside your browser memory from upload through download. EXIF orientation is normalized before resizing, and embedded camera or location details are removed from the exported PNG.',
          },
          {
            icon: 'layers',
            title: 'Single Photo Preview or 10-Image Batch Mode',
            body: 'Preview your original photo right alongside the dimension controls here, or switch to Bulk resize images when you want one uniform pixel size or scale applied across up to 10 files at once.',
            links: [
              { label: 'Bulk Resize Images', href: '/image-tools/bulk-resize-images/' },
              { label: 'Upscale Image', href: '/image-tools/upscale-image/' },
            ],
          },
          {
            icon: 'devices',
            title: 'Works Across Desktop & Mobile Browsers',
            body: 'Change pixel dimensions from Chrome, Safari, Firefox, or Edge on Windows, Mac, Linux, iOS, or Android—then download straight away or generate an expiring recipient-only link with Share privately.',
            links: [{ label: 'Shared files', href: '/shared-files/' }],
          },
        ],
        howToHeading: 'How to Resize an Image Online for Free',
        howToSteps: [
          'Click Choose image or drag a supported JPG, PNG, WebP, AVIF, GIF, TIFF, or HEIC file (up to 16 MiB) into the workspace.',
          'Pick a Resize method: Fit within dimensions, Exact dimensions, or Percentage of original.',
          'Type Width (px), Height (px), or both—or enter a Scale (%) value from 1 to 400 in percentage mode.',
          'Click Resize image to process locally, verify the final pixel dimensions, and download your PNG.',
        ],
        artworkVariant: 'image-edit',
        faqsHeading: 'Resize Image FAQs',
        faqs: [
          {
            question: 'How do Fit within dimensions, Exact dimensions, and Percentage of original differ?',
            answer:
              'Fit within dimensions preserves your aspect ratio and scales proportionally so the image stays inside both entered Width (px) and Height (px) limits (or matches whichever single side you provide). Exact dimensions forces both pixel sides to your exact numbers when both fields are filled, which stretches or squashes the image if the aspect ratio differs. Percentage of original scales width and height equally from 1% to 400%.',
          },
          {
            question: 'Can I specify only a width or only a height?',
            answer:
              'Yes. In both Fit within dimensions and Exact dimensions, leaving either Width (px) or Height (px) blank automatically scales the missing side proportionally to keep your original aspect ratio intact.',
          },
          {
            question: 'What are the file-size, pixel, and animation limits?',
            answer:
              'Source files may be up to 16 MiB, and both input and resized output images must stay within 4,096 pixels per side and 12.5 million total pixels (12.5 megapixels). Animated GIF/WebP inputs (up to 48 frames / 12 million combined frame pixels) and multi-page 8-bit RGB TIFFs resize and export their first displayed frame or page.',
          },
          {
            question: 'Which format does Resize image export, and does it preserve transparency?',
            answer:
              'Every resized image downloads as an 8-bit sRGB PNG using lossless compression with alpha transparency intact. If you need a JPG or a specific KB file size after resizing, drop the PNG into PNG to JPG or Compress image.',
          },
          {
            question: 'How can I resize several photos to the same dimensions together?',
            answer:
              'Use Bulk resize images to apply any of the three resize modes across up to 10 images in a single batch and download each resized PNG individually.',
          },
          {
            question: 'Is my photo sent to an external server when resizing?',
            answer:
              'No. Image decoding and Lanczos scaling happen completely inside a local browser Web Worker, with camera and location metadata removed from the output. Only clicking Share privately on a result uploads that file to create a recipient-restricted link.',
          },
        ],
        relatedSlugs: ['bulk-resize-images', 'compress-image', 'crop-image', 'upscale-image', 'rotate-image', 'png-to-jpg'],
      },
    },
  },
});

import { editDefinition } from '../../image/edit-tools';
import { defineTool } from '../../types';

const base = editDefinition('flip-image');

export default defineTool({
  ...base,
  copy: {
    ...base.copy,
    en: {
      ...base.copy.en,
      marketing: {
        subtitle:
          'Mirror any JPG, PNG, HEIC, WebP, AVIF, GIF, or TIFF picture horizontally (left to right) or vertically (top to bottom) with zero sharpness loss—free, instant, and processed locally inside your browser.',
        trustBullets: [
          'Exact left-to-right horizontal flop or top-to-bottom vertical mirror flip',
          'Runs inside your browser tab via WebAssembly—zero files leave your device',
          'Keeps original width, height, and alpha transparency in a lossless PNG',
        ],
        features: [
          {
            icon: 'sliders',
            title: 'Horizontal or Vertical Mirror Flip in One Click',
            body: 'Choose Left to right to reverse mirrored webcam shots and backward signs in selfies, or pick Top to bottom to reflect artwork, landscapes, or overlays vertically.',
          },
          {
            icon: 'zap',
            title: 'True 1:1 Pixel Mirroring With Zero Blur',
            body: 'Flipping remaps pixels across the horizontal or vertical axis without interpolation or resampling. Crisp text, vector-like UI borders, and fine textures keep their exact original sharpness.',
          },
          {
            icon: 'image',
            title: '7 Supported Input Formats & Transparent PNG Output',
            body: 'Load JPG, PNG, WebP, AVIF, GIF, TIFF, or HEIC images and download an 8-bit sRGB PNG with transparent areas preserved. Pair with Rotate image or Crop image whenever you need framing adjustments too.',
            links: [
              { label: 'Rotate Image', href: '/image-tools/rotate-image/' },
              { label: 'Crop Image', href: '/image-tools/crop-image/' },
            ],
          },
          {
            icon: 'shield',
            title: 'On-Device Privacy & Metadata Stripping',
            body: 'Personal portraits, scans, and design drafts never leave your phone or computer during mirroring. EXIF orientation is applied automatically first, and camera or GPS metadata is cleared from the PNG.',
          },
          {
            icon: 'devices',
            title: 'Works Seamlessly on Mobile & Desktop',
            body: 'Mirror photos right inside Safari, Chrome, Firefox, or Edge on iOS, Android, Mac, Windows, or Linux with zero desktop installs or account sign-ups.',
          },
          {
            icon: 'share',
            title: 'Preview Mirrored Result & Share Privately',
            body: 'Verify the flipped result and exact pixel dimensions right below the workspace before saving locally, or generate an expiring Share privately link restricted to one verified email (up to 10 MB).',
            links: [
              { label: 'Edit Photo', href: '/image-tools/photo-editor/' },
              { label: 'Shared files', href: '/shared-files/' },
            ],
          },
        ],
        howToHeading: 'How to Flip an Image Online for Free',
        howToSteps: [
          'Click Choose image or drag a JPG, PNG, WebP, AVIF, GIF, TIFF, or HEIC file (up to 16 MiB) into the dropzone.',
          'Review the Original image preview to check its current orientation.',
          'Choose Left to right for a horizontal mirror or Top to bottom for a vertical flip under Flip direction.',
          'Click Flip image to download your mirrored PNG locally or share it privately with one verified recipient.',
        ],
        artworkVariant: 'image-edit',
        faqsHeading: 'Flip Image FAQs',
        faqs: [
          {
            question: 'What is the difference between Left to right and Top to bottom flipping?',
            answer:
              'Left to right creates a horizontal mirror reflection across a vertical centerline—ideal for fixing backward lettering in front-facing selfies or reversing the direction a subject faces. Top to bottom creates a vertical mirror reflection across a horizontal centerline, flipping the top edge to the bottom.',
          },
          {
            question: 'How is flipping an image different from rotating it 180°?',
            answer:
              'Flipping produces a true mirror reflection along one axis, whereas rotating 180° turns the entire image half a circle in the plane without reversing left and right. If text looks upside down rather than mirrored backward, use Rotate image set to 180° instead.',
          },
          {
            question: 'Does flipping alter image dimensions or soften pixels?',
            answer:
              'No. Mirroring preserves your exact original width × height pixel dimensions and copies each pixel directly to its mirrored position without resampling or lossy compression, saving as a lossless 8-bit sRGB PNG.',
          },
          {
            question: 'What formats, size caps, and animations does Flip image support?',
            answer:
              'You can flip JPG, PNG, WebP, AVIF, GIF, TIFF, and HEIC images up to 16 MiB, 4,096 px per side, and 12.5 megapixels (animated GIF/WebP inputs up to 48 frames / 12 million combined frame pixels). Alpha transparency stays intact in the PNG export; animated inputs and multi-page TIFFs export their first frame or page.',
          },
          {
            question: 'Is my picture uploaded to a server when I flip it?',
            answer:
              'No. Image decoding and pixel mirroring run locally inside a browser Web Worker on your device, and embedded camera or location tags are removed from the exported PNG. Only clicking Share privately on a finished result uploads that file to host a recipient-verified link.',
          },
          {
            question: 'Can I convert or compress my flipped PNG afterward?',
            answer:
              'Yes. Once you download the mirrored PNG, drop it into PNG to JPG for standard JPEG compatibility or Compress image if you need to satisfy a strict maximum byte limit.',
          },
        ],
        relatedSlugs: ['rotate-image', 'crop-image', 'resize-image', 'photo-editor', 'compress-image', 'png-to-jpg'],
      },
    },
  },
});

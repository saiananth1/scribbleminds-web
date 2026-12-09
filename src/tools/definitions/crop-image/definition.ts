import { editDefinition } from '../../image/edit-tools';
import { defineTool } from '../../types';

const base = editDefinition('crop-image');

export default defineTool({
  ...base,
  copy: {
    ...base.copy,
    en: {
      ...base.copy.en,
      marketing: {
        subtitle:
          'Frame and trim any JPG, PNG, HEIC, WebP, AVIF, GIF, or TIFF picture using an interactive click-to-place region preview and exact percentage controls—free, lossless, and processed locally in your browser.',
        trustBullets: [
          'Interactive preview outline synced live with percentage crop coordinates',
          'Zero file uploads—preview rendering and cropping run inside your browser',
          'Exports crisp lossless 8-bit sRGB PNG files with transparency intact',
        ],
        features: [
          {
            icon: 'crop',
            title: 'Interactive Click-to-Reposition Region Preview',
            body: 'Load an image to see it rendered on a checkerboard transparency backdrop with a live blue crop outline. Tap or click anywhere on the preview to center your crop rectangle right away.',
          },
          {
            icon: 'sliders',
            title: 'Exact Percentage Edge & Area Controls',
            body: 'Fine-tune Left edge (%) and Top edge (%) from 0 to 99 alongside Area width (%) and Area height (%) from 1 to 100. Live validation checks keep the selected region cleanly inside the 100% canvas.',
          },
          {
            icon: 'image',
            title: 'Lossless PNG Cropping With Alpha Preserved',
            body: 'Trimming discards unwanted margins cleanly at pixel boundaries without adding lossy compression artifacts, and keeps transparent areas intact. Follow up with Resize image or Compress image if a form requires exact pixel dimensions or KB limits.',
            links: [
              { label: 'Resize Image', href: '/image-tools/resize-image/' },
              { label: 'Compress Image', href: '/image-tools/compress-image/' },
            ],
          },
          {
            icon: 'shield',
            title: 'Private On-Device Cropping & Metadata Stripping',
            body: 'IDs, scans, and personal photos remain inside local browser memory from selection to save. EXIF orientation is applied before the preview appears, and camera or GPS tags are stripped from your PNG.',
          },
          {
            icon: 'devices',
            title: 'Responsive on Touchscreens & Desktop Keyboards',
            body: 'Tap to reposition the crop box on phones and tablets or enter exact percentage values in Chrome, Safari, Firefox, and Edge across Windows, Mac, Linux, iOS, and Android—no software installs required.',
          },
          {
            icon: 'share',
            title: 'Preview Final Pixels & Share Privately',
            body: 'Inspect the cropped output image and its exact width × height pixel dimensions before downloading, or click Share privately for an expiring link restricted to one verified recipient email (up to 10 MB).',
            links: [
              { label: 'Rotate Image', href: '/image-tools/rotate-image/' },
              { label: 'Shared files', href: '/shared-files/' },
            ],
          },
        ],
        howToHeading: 'How to Crop an Image Online for Free',
        howToSteps: [
          'Click Choose image or drop a JPG, PNG, WebP, AVIF, GIF, TIFF, or HEIC image (up to 16 MiB) into the workspace.',
          'Set Area width (%) and Area height (%) from 1 to 100 to size the portion of the image you want to keep.',
          'Click or tap on the interactive image preview to center the blue crop outline, or type Left edge (%) and Top edge (%) manually.',
          'Click Crop image to trim the region locally, verify the resulting pixel dimensions, and download your PNG.',
        ],
        artworkVariant: 'image-edit',
        faqsHeading: 'Crop Image FAQs',
        faqs: [
          {
            question: 'How does the interactive region preview work in Crop image?',
            answer:
              'When you pick a file, the workspace renders a preview of the image (showing a checkerboard grid behind transparent areas) with a blue dashed crop outline drawn over it. Clicking or tapping anywhere on the preview moves the center of that rectangle to your cursor while updating Left edge (%) and Top edge (%) in real time—clamped so the box stays inside the image.',
          },
          {
            question: 'How do the four percentage crop inputs map to output pixels?',
            answer:
              'Left edge (%) and Top edge (%) specify the top-left corner offset (0–99%), while Area width (%) and Area height (%) specify the kept span (1–100%). The cropper computes exact pixel bounds proportionally against the full-resolution image and prints the final width × height pixel dimensions beside your download link.',
          },
          {
            question: 'Why did the crop outline disappear or report an area bounds error?',
            answer:
              'Your selected rectangle cannot extend beyond the image edges, so Left edge (%) + Area width (%) must be at most 100 and Top edge (%) + Area height (%) must be at most 100. If a combination goes past 100%, the outline hides until you reduce the offset or area size.',
          },
          {
            question: 'What formats, pixel ceilings, and animated inputs are supported?',
            answer:
              'You can crop JPG, PNG, WebP, AVIF, GIF, TIFF, and HEIC images up to 16 MiB, 4,096 px on each side, and 12.5 megapixels, exporting as a lossless 8-bit sRGB PNG with transparency preserved. Animated GIF/WebP inputs (up to 48 frames / 12 million combined frame pixels) and multi-page TIFFs crop their first displayed frame or page.',
          },
          {
            question: 'Does Crop image send my picture to a server?',
            answer:
              'No. Both the interactive region preview and final crop run inside local browser Web Workers on your device, and embedded camera or location tags are removed from the exported PNG. Files leave your device only if you choose Share privately after cropping.',
          },
          {
            question: 'How can I resize or compress the cropped image to an exact KB target?',
            answer:
              'After downloading your cropped PNG, open Resize image to set exact pixel dimensions or Compress image to fit under a strict byte ceiling in JPG or WebP.',
          },
        ],
        relatedSlugs: ['resize-image', 'compress-image', 'rotate-image', 'flip-image', 'blur-faces', 'remove-image-background'],
      },
    },
  },
});

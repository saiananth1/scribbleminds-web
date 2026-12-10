import { editDefinition } from '../../image/edit-tools';
import type { BrowserTool } from '../../types';

const base = editDefinition('blur-faces');

export default {
  ...base,
  copy: {
    ...base.copy,
    en: {
      ...base.copy.en,
      marketing: {
        subtitle:
          'Hide faces, license plates, or badges in photos with up to three blur boxes and adjustable strength—processed privately inside your browser.',
        trustBullets: [
          '100% client-side blurring — sensitive photos never leave your browser',
          'Click-to-place region preview plus 1%–100% Gaussian blur strength control',
          'Free on Windows, Mac, Linux, iOS, and Android with no account needed',
        ],
        features: [
          {
            icon: 'eye',
            title: 'Visual Preview for Exact Region Placement',
            body: 'Once you pick an image, a live preview frames your selection box directly over the picture. Click or tap any face in the preview to recenter the first box, or fine-tune Left edge (%), Top edge (%), width, and height.',
          },
          {
            icon: 'sliders',
            title: 'Adjustable Blur Strength (1%–100%)',
            body: 'Choose how aggressively pixels are softened—from a gentle 1% haze up to heavy 100% Gaussian smoothing scaled to the selected region—while keeping everything outside the boxes crisp.',
          },
          {
            icon: 'shield',
            title: 'Manual Control & EXIF Metadata Cleanup',
            body: 'Because blurring runs strictly on your device without cloud face-detection APIs, no private snapshots are transmitted. Exported PNGs also convert to 8-bit sRGB and strip hidden camera and GPS tags.',
          },
          {
            icon: 'layers',
            title: 'Multi-Face Blur in One Run & Complementary Edits',
            body: 'Tick Include second area or Include third area to cover up to three faces, reflections, or license plates at once, each with its own position and size. Combine easily with cropping, watermarking, or JPG compression.',
            links: [
              { label: 'Crop Image', href: '/image-tools/crop-image/' },
              { label: 'Watermark Image', href: '/image-tools/watermark-image/' },
              { label: 'Compress Image', href: '/image-tools/compress-image/' },
              { label: 'PNG to JPG', href: '/image-tools/png-to-jpg/' },
            ],
          },
          {
            icon: 'devices',
            title: 'Fast Privacy Edits on Phone or Computer',
            body: 'Anonymize event snapshots, classroom photos, or street scenes right in Safari, Chrome, Firefox, or Edge before posting online—no desktop app required.',
          },
          {
            icon: 'share',
            title: 'Instant PNG Download or Recipient-Locked Shares',
            body: 'Grab your blurred PNG immediately at original dimensions, or use Share privately on results up to 10 MB to restrict access to a single verified email address.',
            links: [{ label: 'Shared files', href: '/shared-files/' }],
          },
        ],
        howToHeading: 'How to Blur Faces in a Photo Online',
        howToSteps: [
          'Select or drag your image (JPG, PNG, WebP, AVIF, GIF, TIFF, or HEIC up to 16 MB) into the tool.',
          'Set Area width (%) and Area height (%), then tap the preview image—or edit Left edge (%) and Top edge (%)—to cover the first face.',
          'Tick Include second area or Include third area and position each extra box over another face.',
          'Pick a Blur strength (%) from 1% to 100% (75% by default) and press Blur faces to process every chosen area locally in one run.',
          'Verify the finished preview and download your PNG.',
        ],
        artworkVariant: 'image-edit',
        faqsHeading: 'Blur Faces FAQs',
        faqs: [
          {
            question: 'How do I position the blur box accurately over a face?',
            answer:
              'After choosing a file, set Area width (%) and Area height (%) to match the face size, then click or tap right on the face in the Original image preview. The blue outline snaps to center on your click and updates Left edge (%) and Top edge (%), keeping left + width and top + height within 100%.',
          },
          {
            question: 'How does Blur strength (%) affect privacy and legibility?',
            answer:
              'Blur strength (%) scales Gaussian blur intensity from 1% to 100% relative to the box dimensions while leaving surrounding areas sharp. Because blur softens rather than blacks out pixels, inspect the exported PNG at full size and raise the percentage if features still appear identifiable.',
          },
          {
            question: 'How can I blur multiple faces or license plates in one picture?',
            answer:
              'Tick Include second area or Include third area to blur up to three rectangular areas in a single run, each with its own position and size controls. Leave an include box unticked to keep that area sharp.',
          },
          {
            question: 'Does this tool use AI face detection automatically?',
            answer:
              'No. You define each blurred area manually in the preview. That keeps processing fast and predictable on your device and lets you obscure angled profiles, background bystanders, ID badges, or screens that automated detectors often miss.',
          },
          {
            question: 'What formats are accepted, and is location metadata stripped?',
            answer:
              'Supports JPG, PNG, WebP, AVIF, GIF (first frame), 8-bit RGB TIFF (first page), and still HEIC files up to 16 MB and 4,096 pixels per side (12.5 megapixels max). Exports save as 8-bit sRGB PNGs with embedded GPS and camera EXIF metadata removed.',
          },
          {
            question: 'Is Blur faces free and safe for sensitive photos?',
            answer:
              'Yes. All guests can use it free without signing up, and every pixel operation runs inside your local browser tab with zero server uploads unless you later click Share privately.',
          },
        ],
        relatedSlugs: ['crop-image', 'watermark-image', 'photo-editor', 'compress-image', 'resize-image', 'png-to-jpg'],
      },
    },
  },
} satisfies BrowserTool;

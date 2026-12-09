import { editDefinition } from '../../image/edit-tools';
import type { BrowserTool } from '../../types';

const base = editDefinition('watermark-image');

export default {
  ...base,
  copy: {
    ...base.copy,
    en: {
      ...base.copy.en,
      marketing: {
        subtitle:
          'Stamp a crisp text watermark across any image—customize placement, size, color, and opacity right in your browser with no software install or account needed.',
        trustBullets: [
          '100% browser-local watermarking — zero image bytes leave your device',
          'Supports JPG, PNG, WebP, AVIF, GIF, TIFF & HEIC and exports a lossless PNG',
          'Runs smoothly across Windows, Mac, Linux, iOS, and Android browsers',
        ],
        features: [
          {
            icon: 'pen',
            title: 'Readable Text Watermarks in Seconds',
            body: 'Add a copyright notice, draft label, or brand handle up to 100 characters long. Bold sans-serif lettering includes a contrasting outline so text stays legible over both light highlights and dark shadows.',
          },
          {
            icon: 'sliders',
            title: 'Control Placement, Scale & Opacity',
            body: 'Position your stamp along the top, center, or bottom edge with balanced margins. Fine-tune opacity from a faint 10% mark to solid 100% lettering and scale font height from 3% to 40% of the shorter image side.',
          },
          {
            icon: 'shield',
            title: 'On-Device Privacy & Clean Metadata',
            body: 'Your photos stay inside your browser tab using WebAssembly image processing and local canvas rendering. Exports normalize colors to 8-bit sRGB and strip hidden EXIF camera and location tags automatically.',
          },
          {
            icon: 'layers',
            title: 'Transparency-Safe PNG Export & Next Steps',
            body: 'Existing transparent backgrounds carry over into the downloaded PNG, and oversized phrases scale to fit horizontally. Pair your watermarked image with cropping, compression, or JPG conversion.',
            links: [
              { label: 'Photo Editor', href: '/image-tools/photo-editor/' },
              { label: 'Compress Image', href: '/image-tools/compress-image/' },
              { label: 'PNG to JPG', href: '/image-tools/png-to-jpg/' },
              { label: 'Watermark PDF', href: '/pdf-tools/watermark-pdf/' },
            ],
          },
          {
            icon: 'devices',
            title: 'No Downloads or Plugins on Any Device',
            body: 'Apply watermarks from Chrome, Safari, Firefox, or Edge on your phone, tablet, or computer. Sideways camera shots are auto-oriented using EXIF tags before saving.',
          },
          {
            icon: 'share',
            title: 'Instant Download or Recipient-Only Sharing',
            body: 'Save the finished PNG straight to your device, or use Share privately on eligible exports up to 10 MB to create an expiring link locked to one verified email.',
            links: [{ label: 'Shared files', href: '/shared-files/' }],
          },
        ],
        howToHeading: 'How to Watermark an Image Online for Free',
        howToSteps: [
          'Pick or drop a supported photo or graphic (up to 16 MB) into the watermark workspace.',
          'Type your watermark text, then pick Top, Center, or Bottom placement along with White or Black ink.',
          'Adjust Text size (%) and Watermark opacity (%) until the balance matches your layout, then click Watermark image.',
          'Preview the output and download your watermarked PNG, or send an expiring private share link.',
        ],
        artworkVariant: 'image-edit',
        faqsHeading: 'Watermark Image FAQs',
        faqs: [
          {
            question: 'How do I adjust watermark placement, size, and opacity?',
            answer:
              'Use Text placement to anchor your text at the Top, Center, or Bottom with an automatic 4% edge margin, pick White or Black ink (each rendered with a contrasting border), set Text size (%) between 3% and 40% of the shorter edge, and dial Watermark opacity (%) anywhere from 10% to 100%.',
          },
          {
            question: 'Can viewers delete my watermark later, or is it permanently embedded?',
            answer:
              'The overlay is rendered and composited directly onto the image pixels rather than saved as an editable layer, so recipients receive a flat lossless PNG without detachable text objects.',
          },
          {
            question: 'Which file formats and dimensions can I watermark?',
            answer:
              'You can upload JPG, PNG, WebP, AVIF, GIF, 8-bit RGB TIFF, and still HEIC files up to 16 MB and 4,096 pixels per side (12.5 megapixels max). Animated GIF or WebP files use their first frame, multi-page TIFFs use page one, and animated PNG/AVIF or HEIC sequences are not accepted.',
          },
          {
            question: 'Can I add a logo image, diagonal text, or watermark a PDF instead?',
            answer:
              'This tool focuses on a single horizontal line of text up to 100 characters across photos and graphics. If you want to stamp diagonal text across every page of a document, switch to our Watermark PDF tool.',
          },
          {
            question: 'Are my photos uploaded to a server when I add a watermark?',
            answer:
              'No. Rendering runs entirely in browser memory and a local Web Worker—zero file bytes are transmitted while watermarking. Embedded EXIF camera and GPS details are also removed from the resulting PNG.',
          },
          {
            question: 'Is Watermark image free on mobile without creating an account?',
            answer:
              'Yes. Guest visitors can watermark images for free on iOS, Android, Mac, Windows, and Linux without signing up. Sign-in is only needed if you choose Share privately afterward on a PNG up to 10 MB.',
          },
        ],
        relatedSlugs: ['photo-editor', 'crop-image', 'compress-image', 'resize-image', 'watermark-pdf', 'png-to-jpg'],
      },
    },
  },
} satisfies BrowserTool;

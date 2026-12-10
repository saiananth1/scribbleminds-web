import { editDefinition } from '../../image/edit-tools';
import { basicInputs, formats, maxInputBytes } from '../../image/formats';
import type { BrowserTool } from '../../types';

const base = editDefinition('watermark-image');

export default {
  ...base,
  inputs: [
    ...base.inputs,
    {
      id: 'logo',
      accept: basicInputs.flatMap((input) => [...formats[input].accepts]),
      minFiles: 0,
      maxFiles: 1,
      maxFileBytes: maxInputBytes,
    },
  ],
  maxTotalBytes: 2 * maxInputBytes,
  copy: {
    ...base.copy,
    en: {
      ...base.copy.en,
      files: {
        ...base.copy.en.files,
        logo: {
          label: 'Logo image',
          choose: 'Choose logo',
          formats: basicInputs.map((input) => formats[input].label).join(', '),
        },
      },
      marketing: {
        subtitle:
          'Stamp a crisp text watermark or a corner logo across any image—customize placement, size, and opacity right in your browser with no software install or account needed.',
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
            body: 'Anchor text along the top, center, or bottom edge, or pin a logo image to any corner with balanced margins. Fine-tune opacity from a faint 10% mark to solid 100% coverage and scale the logo from 5% to 50% of the image width.',
          },
          {
            icon: 'shield',
            title: 'On-Device Privacy & Clean Metadata',
            body: 'Your photos stay inside your browser tab using WebAssembly image processing and local canvas rendering. Exports normalize colors to 8-bit sRGB and strip hidden EXIF camera and location tags automatically.',
          },
          {
            icon: 'layers',
            title: 'Transparency-Safe PNG Export & Next Steps',
            body: 'Existing transparent backgrounds carry over into the downloaded PNG, oversized phrases scale to fit horizontally, and logo transparency is preserved at the opacity you choose. Pair your watermarked image with cropping, compression, or JPG conversion.',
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
          'Choose Text mode and type up to 100 characters, or choose Logo image mode and pick a second image file as the mark.',
          'Set placement, size, and Watermark opacity (%) until the balance matches your layout, then click Watermark image.',
          'Preview the output and download your watermarked PNG, or send an expiring private share link.',
        ],
        artworkVariant: 'image-edit',
        faqsHeading: 'Watermark Image FAQs',
        faqs: [
          {
            question: 'How do I adjust watermark placement, size, and opacity?',
            answer:
              'Use Text placement to anchor text at the Top, Center, or Bottom with an automatic 4% edge margin, pick White or Black ink (each rendered with a contrasting border), set Text size (%) between 3% and 40% of the shorter edge, and dial Watermark opacity (%) anywhere from 10% to 100%. Logo marks use the same opacity control with corner presets instead.',
          },
          {
            question: 'Can viewers delete my watermark later, or is it permanently embedded?',
            answer:
              'The overlay is rendered and composited directly onto the image pixels rather than saved as an editable layer, so recipients receive a flat lossless PNG without detachable text or logo objects.',
          },
          {
            question: 'Which file formats and dimensions can I watermark?',
            answer:
              'You can upload JPG, PNG, WebP, AVIF, GIF, 8-bit RGB TIFF, and still HEIC files up to 16 MB and 4,096 pixels per side (12.5 megapixels max). Animated GIF or WebP files use their first frame, multi-page TIFFs use page one, and animated PNG/AVIF or HEIC sequences are not accepted.',
          },
          {
            question: 'Can I add a logo image, diagonal text, or watermark a PDF instead?',
            answer:
              'Choose Logo image mode and pick a second image file to stamp it into any corner at 5% to 50% of the image width with your chosen opacity. Diagonal or tiled text is not offered; to stamp diagonal text across every page of a document, switch to our Watermark PDF tool.',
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

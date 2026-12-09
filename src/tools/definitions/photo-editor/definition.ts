import { editDefinition } from '../../image/edit-tools';
import type { BrowserTool } from '../../types';

const base = editDefinition('photo-editor');

export default {
  ...base,
  copy: {
    ...base.copy,
    en: {
      ...base.copy.en,
      marketing: {
        subtitle:
          'Fine-tune photo brightness, contrast, and color saturation or add a bold caption directly in your browser—free, private, and free of desktop installs.',
        trustBullets: [
          'Browser-local pixel editing — your photos never leave your device',
          'Adjust RGB brightness, contrast, saturation (0%–200%) & optional captions',
          'Works on Windows, Mac, Linux, iOS, and Android with zero sign-up',
        ],
        features: [
          {
            icon: 'wand',
            title: 'Balanced Brightness, Contrast & Color Tone',
            body: 'Dial Brightness and Contrast anywhere from -100 to +100 to rescue underexposed shots or boost punchy shadows. Adjust Saturation from 0% (pure black-and-white grayscale) up to 200% for vivid color.',
          },
          {
            icon: 'pen',
            title: 'Optional High-Contrast Captions',
            body: 'Leave Caption text empty for pure color correction, or enter up to 100 characters to place crisp, full-opacity sans-serif lettering with a contrasting outline at the top, center, or bottom.',
          },
          {
            icon: 'shield',
            title: 'Private On-Device Edits & Metadata Stripping',
            body: 'Every adjustment happens inside a local WebAssembly worker in your browser tab. Output pixels are mapped to 8-bit sRGB with embedded EXIF camera settings and GPS coordinates wiped clean.',
          },
          {
            icon: 'image',
            title: 'Transparency-Safe PNG Output & Auto-Rotation',
            body: 'Brightness and contrast alter RGB channels without disturbing transparent backgrounds, and sideways phone photos auto-orient cleanly. Continue refining with cropping, rotation, or compression.',
            links: [
              { label: 'Crop Image', href: '/image-tools/crop-image/' },
              { label: 'Rotate Image', href: '/image-tools/rotate-image/' },
              { label: 'Watermark Image', href: '/image-tools/watermark-image/' },
              { label: 'Compress Image', href: '/image-tools/compress-image/' },
            ],
          },
          {
            icon: 'devices',
            title: 'Quick Adjustments on Desktop or Mobile',
            body: 'Open the photo editor in any modern browser to tweak screenshots, product photos, or portraits up to 16 MB without downloading heavy editing suites.',
          },
          {
            icon: 'share',
            title: 'Download PNG or Share With One Verified Email',
            body: 'Save your edited PNG at original dimensions immediately, or click Share privately on eligible files up to 10 MB to send an expiring recipient-locked download link.',
            links: [{ label: 'Shared files', href: '/shared-files/' }],
          },
        ],
        howToHeading: 'How to Edit a Photo Online for Free',
        howToSteps: [
          'Choose or drop a JPG, PNG, WebP, AVIF, GIF, TIFF, or HEIC image (up to 16 MB) into the editor.',
          'Set Brightness (-100 to 100), Contrast (-100 to 100), and Saturation (%) from 0% grayscale to 200% vibrance.',
          'Optionally enter Caption text and pick its placement, color, and size percentage, then select Edit photo.',
          'Inspect the result preview and click Download image to save your new PNG, or share it privately.',
        ],
        artworkVariant: 'image-edit',
        faqsHeading: 'Photo Editor FAQs',
        faqs: [
          {
            question: 'How do Brightness, Contrast, and Saturation (%) adjust my image?',
            answer:
              'Brightness and Contrast accept values from -100 to +100, with 0 leaving tones unchanged. Saturation (%) defaults to 100% for natural color, drops to 0% for black-and-white grayscale, and reaches 200% to intensify colors.',
          },
          {
            question: 'How does the optional caption feature work?',
            answer:
              'If you leave Caption text blank, only color and tone edits run. Typing up to 100 characters draws a solid, full-opacity bold caption with a contrasting border at the Top, Center, or Bottom, sized from 3% to 40% of the shorter edge.',
          },
          {
            question: 'Does editing preserve transparent backgrounds and original resolution?',
            answer:
              'Yes. Tone and contrast target RGB channels while keeping alpha transparency intact, and your image exports as an uncropped lossless PNG matching the original orientation and pixel dimensions (up to 4,096 pixels per side and 12.5 megapixels).',
          },
          {
            question: 'What if I also need to crop, rotate, or reduce file size?',
            answer:
              'This workspace focuses on brightness, contrast, saturation, and captions. Use Crop Image, Rotate Image, Flip Image, or Resize Image to adjust framing, and Compress Image or PNG to JPG when you need a smaller upload.',
          },
          {
            question: 'Are my photos uploaded or stored on external servers while editing?',
            answer:
              'No. All image decoding and pixel transformations run inside your browser without transmitting bytes over the network, and hidden EXIF location or device tags are discarded on export.',
          },
          {
            question: 'Which input formats work, and is the editor free to use?',
            answer:
              'You can edit JPG, PNG, WebP, AVIF, still/first-frame GIF, 8-bit RGB TIFF (first page), and still HEIC files up to 16 MB for free with no registration required.',
          },
        ],
        relatedSlugs: ['crop-image', 'rotate-image', 'watermark-image', 'compress-image', 'resize-image', 'png-to-jpg'],
      },
    },
  },
} satisfies BrowserTool;

import { editDefinition } from '../../image/edit-tools';
import type { BrowserTool } from '../../types';

const base = editDefinition('remove-image-background');

export default {
  ...base,
  copy: {
    ...base.copy,
    en: {
      ...base.copy.en,
      marketing: {
        subtitle:
          'Turn solid or evenly lit image backgrounds transparent using corner-sampled flood fill and adjustable color tolerance—exported straight to PNG inside your browser.',
        trustBullets: [
          '100% on-device flood-fill processing — zero images sent to external servers',
          'Pick any corner color sample, dial tolerance (0%–100%) & export up to 4 MP PNGs',
          'Free in any modern browser on Windows, Mac, Linux, iOS, and Android',
        ],
        features: [
          {
            icon: 'spark',
            title: 'Corner-Sampled Flood-Fill Transparency',
            body: 'Choose Top left, Top right, Bottom left, or Bottom right as your background sample. A connected flood fill traces outward from that corner and clears matching backdrop pixels to full alpha transparency.',
          },
          {
            icon: 'sliders',
            title: 'Fine-Tuned Color Tolerance (0%–100%)',
            body: 'Keep tolerance near 0%–5% for crisp flat logos, or raise it toward 15%–35% to absorb soft shadows and JPG compression noise around a solid backdrop without over-erasing the subject.',
          },
          {
            icon: 'shield',
            title: 'Local Browser Execution & EXIF Cleanup',
            body: 'All pixel inspection runs inside your own browser tab via WebAssembly rather than uploading product shots or signatures to third-party APIs. Exports convert to 8-bit sRGB and strip hidden camera metadata.',
          },
          {
            icon: 'image',
            title: 'Genuine Alpha PNG Preview & Format Workflows',
            body: 'Inspect the cleared cutout right over a checkerboard preview before downloading your PNG. Resize photos larger than 4 megapixels beforehand, or convert the transparent PNG to WebP or JPG afterward.',
            links: [
              { label: 'Resize Image', href: '/image-tools/resize-image/' },
              { label: 'Crop Image', href: '/image-tools/crop-image/' },
              { label: 'PNG to WebP', href: '/image-tools/png-to-webp/' },
              { label: 'PNG to JPG', href: '/image-tools/png-to-jpg/' },
            ],
          },
          {
            icon: 'devices',
            title: 'Clean Up Logos & Product Shots Anywhere',
            body: 'Remove white or monochrome backdrops from JPG, PNG, WebP, AVIF, GIF, TIFF, or HEIC images up to 16 MB right in Chrome, Safari, Firefox, or Edge.',
          },
          {
            icon: 'share',
            title: 'Save Transparent PNGs or Share Privately',
            body: 'Download your cutout PNG with zero watermarks, or use Share privately on results up to 10 MB to create an expiring link restricted to one verified recipient.',
            links: [{ label: 'Shared files', href: '/shared-files/' }],
          },
        ],
        howToHeading: 'How to Remove an Image Background for Free',
        howToSteps: [
          'Upload or drag a photo, logo, or graphic (up to 4 megapixels and 16 MB) into the workspace.',
          'Pick the Background color sample corner that touches the clearest area of your backdrop.',
          'Set Color tolerance (%)—15% is a balanced default—and click Remove image background.',
          'Check the checkerboard transparency preview, adjust tolerance if needed, and download your transparent PNG.',
        ],
        artworkVariant: 'image-edit',
        faqsHeading: 'Remove Image Background FAQs',
        faqs: [
          {
            question: 'How does corner flood-fill background removal work?',
            answer:
              'The tool reads the pixel color at the corner you choose (Top left, Top right, Bottom left, or Bottom right) and spreads outward to neighboring pixels whose RGB values fall within your Color tolerance (%) threshold, setting their alpha channel to zero.',
          },
          {
            question: 'How should I pick Color tolerance (%) and the best corner?',
            answer:
              'Select whichever corner sits cleanly in the background away from borders or props. Start at the 15% default—lower toward 0%–5% for exact digital colors, or increase carefully if faint backdrop gradients remain, watching that foreground details matching the backdrop color stay intact.',
          },
          {
            question: 'Why is there a 4-megapixel ceiling, and what if my photo is larger?',
            answer:
              'Flood filling evaluates pixel-by-pixel connections locally in browser memory, which is capped at 4 million pixels (such as 2,000 × 2,000 px) to keep devices responsive. If your camera photo exceeds 4 MP, shrink it first with Resize Image and then remove the background.',
          },
          {
            question: 'Why do enclosed holes or busy patterned scenes behave differently?',
            answer:
              'Because the flood fill only follows pixels connected continuously to the sampled corner, enclosed loops (like inside the letter "O") remain opaque, and multi-colored or textured scenes cannot separate cleanly by color similarity alone. Use Crop Image first if an unwanted border blocks the corner.',
          },
          {
            question: 'What output format do I get, and does it keep real transparency?',
            answer:
              'Every export is a lossless 8-bit sRGB PNG featuring a genuine transparent alpha channel verified on the checkerboard result preview. You can convert the downloaded PNG to WebP or AVIF for smaller web embeds, or composite it onto white via PNG to JPG.',
          },
          {
            question: 'Is Remove image background free, and are my images kept private?',
            answer:
              'Yes. Guests can remove backgrounds free without creating an account, and processing stays completely inside your browser tab with EXIF location and device metadata stripped from the PNG.',
          },
        ],
        relatedSlugs: ['resize-image', 'crop-image', 'png-to-webp', 'png-to-jpg', 'compress-image', 'photo-editor'],
      },
    },
  },
} satisfies BrowserTool;

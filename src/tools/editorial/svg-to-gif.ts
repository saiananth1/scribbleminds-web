import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Convert SVG to GIF for Sharing Anywhere',
      description: 'Turn a self-contained SVG logo or icon into a still GIF that opens anywhere. Keep the declared size or set smaller bounds; linked art stays out.',
    },
    marketing: {
      subtitle: 'Turn a self-contained SVG into a still GIF that opens anywhere, keeping the declared size or a smaller size you set.',
      howToHeading: 'Rasterize an SVG logo into a GIF',
      howToSteps: [
        'Choose one self-contained SVG file with its artwork stored inside.',
        'Leave Width (px) and Height (px) blank for the declared size, or type smaller bounds to shrink the GIF.',
        'Select Convert SVG to GIF, then check flat colors and edges before downloading the GIF.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'A GIF that opens where SVG cannot',
          body: 'Some chats, forms, and older apps reject vector uploads. This export writes a genuine still GIF that displays in those places.',
        },
        {
          icon: 'eye',
          title: 'Linked extras stay out',
          body: 'Remote images, web fonts, scripts, and motion never load. Only artwork stored inside the file reaches the GIF.',
        },
        {
          icon: 'layers',
          title: 'Flat art survives the small palette',
          body: 'Logos and icons with solid colors convert crisply. Soft shadows turn hard and smooth blends show bands, so inspect them first.',
        },
      ],
      faqsHeading: 'SVG to GIF questions',
      faqs: [
        {
          question: 'Will my SVG animation play in the GIF?',
          answer: 'No. The raster output is a single still frame, so motion never carries into the GIF. Keep the SVG original wherever movement matters.',
        },
        {
          question: 'Why do soft shadows or gradients look harsh after conversion?',
          answer: 'GIF keeps a small palette with all-or-nothing transparency. Feathered edges turn hard and smooth blends split into bands. Convert to PNG or WebP instead when soft shading matters.',
        },
        {
          question: 'What happens to linked images or web fonts in my SVG?',
          answer: 'Anything loaded from outside the file is omitted, and the result notes that only stored artwork was converted. Embed the art before converting for a complete picture.',
        },
        {
          question: 'What are the file and dimension limits?',
          answer: 'Each conversion takes one SVG up to 16 MB. With both size fields blank the GIF keeps the declared drawing size, and typed bounds fit it smaller.',
        },
      ],
      relatedSlugs: ['svg-to-png', 'svg-to-webp', 'svg-to-jpg'],
    },
  },
};

export default editorial;

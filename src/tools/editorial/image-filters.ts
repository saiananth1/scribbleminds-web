import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Image Filters — Apply 8 Film Presets to Photos',
      description: 'Apply noir, warm, matte, vivid, fade, cool, mono, or chrome presets to an image at original pixel dimensions and download a PNG named after the preset.',
    },
    marketing: {
      subtitle: 'Pick from eight calibrated colour and monochrome presets, inspect the filtered preview at full size, and download a PNG.',
      howToHeading: 'Apply a preset filter to an image',
      howToSteps: [
        'Choose an image file up to 40 megapixels under Choose file(s).',
        'Select a look under Preset, such as noir, warm, matte, or vivid.',
        'Select Image Filters, review the preview, and download the PNG.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Eight calibrated filter chains',
          body: 'Switch between noir, warm, matte, vivid, fade, cool, mono, and chrome without tuning individual colour sliders.',
        },
        {
          icon: 'file-text',
          title: 'Preset-labelled PNG exports',
          body: 'Each download keeps the original width and height and adds the preset slug, such as portrait-warm.png.',
        },
        {
          icon: 'eye',
          title: 'Side-by-side look testing',
          body: 'Keep your source file loaded and re-run a different Preset to compare highlights, shadows, and skin tones.',
        },
      ],
      faqsHeading: 'Image Filters questions',
      faqs: [
        {
          question: 'How do noir and mono differ for black-and-white images?',
          answer: 'Both use grayscale, but noir pushes contrast to 125% and lowers brightness to 92% for deeper shadows, while mono uses a gentler 108% contrast curve.',
        },
        {
          question: 'Does applying a preset resize my photo or flatten transparency?',
          answer: 'No. The canvas stays at your original pixel width and height up to 40 megapixels and preserves transparent background pixels in the exported PNG.',
        },
        {
          question: 'Why did a filter look unchanged in Safari or an older browser?',
          answer: 'Presets run through the HTML Canvas 2D filter property. Some WebKit builds ignore ctx.filter when drawing images, so check the output preview before downloading.',
        },
      ],
      relatedSlugs: ['image-effects', 'photo-editor', 'image-optimizer'],
    },
  },
};

export default editorial;

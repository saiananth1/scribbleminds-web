import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Bulk Resize Images — One Rule for Up to 10 PNG',
      description: 'Resize up to 10 images at once with Fit, Exact, or Percentage rules. Each file exports as PNG with its own download link.',
    },
    marketing: {
      subtitle: 'Load up to 10 images, apply one Fit, Exact, or Percentage rule, and save each resized PNG separately.',
      howToHeading: 'Resize a batch with one rule',
      howToSteps: [
        'Choose 1 to 10 supported files within 16 MB each and 32 MB combined.',
        'Select Resize method and enter Width (px), Height (px), or Scale (%).',
        'Select Bulk resize images, check each output size, and save every PNG.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Fit keeps every shape intact',
          body: 'A 240 × 120 landscape at Fit 60 × 60 becomes 60 × 30 while a tall portrait becomes 30 × 60.',
        },
        {
          icon: 'sliders',
          title: 'Exact forces identical pixels',
          body: 'Exact 60 × 60 stretches both shapes to 60 × 60, so reserve it for uniform grids and icons.',
        },
        {
          icon: 'shield',
          title: 'Bad files warn, never abort',
          body: 'An undecodable file triggers a named per-file warning while valid rows still finish with download links.',
        },
      ],
      faqsHeading: 'Bulk Resize Images questions',
      faqs: [
        {
          question: 'Do the resized files download as one ZIP?',
          answer: 'No. Each output appears as its own PNG row with a separate Download image link, exact dimensions, and file size, so you can keep only the ones you need.',
        },
        {
          question: 'What are the batch size limits?',
          answer: 'Send 1 to 10 files at up to 16 MB each and 32 MB combined input. Combined PNG downloads are capped at 48 MB; any file past that cap is skipped with a warning.',
        },
        {
          question: 'When should I use single-image Resize instead?',
          answer: 'Use Resize image when each picture needs different dimensions or you want a visual preview beside the controls. Bulk resize applies one identical rule to every file.',
        },
      ],
      relatedSlugs: ['resize-image', 'compress-image', 'image-transform'],
    },
  },
};

export default editorial;

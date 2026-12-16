import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Make a Custom Placeholder Image PNG',
      description:
        'Generate a solid-color PNG placeholder with your own label and colors. Set the shape, wording, fill, and text shade for mockups and layouts.',
    },
    marketing: {
      subtitle:
        'Pick a shape, write a label, choose fill and text colors, and download a crisp PNG for mockups and wireframes.',
      howToHeading: 'Build a placeholder for a mockup',
      howToSteps: [
        'Set Width (px) and Height (px) for the shape, then type the wording into Overlay label.',
        'Pick Fill color and Text & border to set the background and the label shade.',
        'Select Generate PNG and download the finished placeholder image.',
      ],
      features: [
        {
          icon: 'pen',
          title: 'Centered label with a fallback',
          body: 'Leave Overlay label empty and the tool prints the current shape as the label, so a blank run still describes the slot.',
        },
        {
          icon: 'eye',
          title: 'Lettering sized to the artwork',
          body: 'The label scales with the smaller side of the shape, staying legible on tall banners and compact squares alike.',
        },
        {
          icon: 'grid',
          title: 'Soft inner frame included',
          body: 'Every export carries a faint inset border in the text shade, giving wireframe boxes a finished edge with no extra work.',
        },
      ],
      faqsHeading: 'Placeholder Image questions',
      faqs: [
        {
          question: 'What happens if I leave Overlay label empty?',
          answer:
            'The tool prints the current shape as the label text, so the export still describes the slot. Add your own wording whenever that fallback does not fit.',
        },
        {
          question: 'How large or small can a placeholder be?',
          answer:
            'Width and Height accept whole values from 16 at the smallest end to 4096 at the largest end. Values outside that span are brought back inside it automatically.',
        },
        {
          question: 'Does the label stay readable on narrow shapes?',
          answer:
            'Yes. Lettering scales with the smaller side of the shape, so tall or compact placeholders keep balanced text. Very long wording can still crowd a tight shape, so keep labels short.',
        },
        {
          question: 'What file do I get back?',
          answer:
            'Each run downloads a single PNG image with the label centered and a faint inset border. Use it directly in mockups, slides, or page drafts.',
        },
      ],
      relatedSlugs: ['meme-generator', 'noise-texture-generator', 'add-text-to-image'],
    },
  },
};

export default editorial;

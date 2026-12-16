import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'See Every PDF Page Size at a Glance',
      description: 'Upload a PDF to list every page with its paper name, orientation and rotation, in points and millimetres, before you print or share.',
      heading: 'See every sheet size in a PDF',
    },
    marketing: {
      subtitle: 'Upload a PDF to list every page with its paper name, orientation, and rotation, ready for print checks.',
      howToHeading: 'Measure every sheet in a PDF',
      howToSteps: [
        'Add one PDF through Choose file(s).',
        'Select PDF Page Dimensions to build one row per sheet.',
        'Read the Paper, Orientation, and Rotation columns beside each row, with sizes in points and millimetres.',
      ],
      features: [
        {
          icon: 'file-text',
          title: 'A named size for every sheet',
          body: 'Each row carries a paper name for familiar stock and falls back to plain measures for custom trims.',
        },
        {
          icon: 'rotate',
          title: 'Turns you can explain',
          body: 'The rotation entry records any turn stored on the sheet, which settles debates about sideways prints.',
        },
        {
          icon: 'eye',
          title: 'Mixed stacks made obvious',
          body: 'Portrait and landscape rows sit side by side, so a handout mixing layouts is spotted before printing.',
        },
      ],
      faqsHeading: 'PDF Page Dimensions questions',
      faqs: [
        {
          question: 'What does the Paper entry mean?',
          answer: 'It names the familiar sheet the row matches, like the stock a print shop would recognise. A custom trim shows plain measures instead, so the row still describes its sheet.',
        },
        {
          question: 'How is orientation decided?',
          answer: 'A row reads landscape when the sheet is wider than it is tall, and portrait otherwise. The call comes from the stored sheet shape, not from how the words sit on it.',
        },
        {
          question: 'What does the Rotation entry tell me?',
          answer: 'Any turn stored on that sheet, applied by the viewer on top of the sheet shape. A sideways print often traces back to this entry rather than to the orientation itself.',
        },
        {
          question: 'Some sheets in one file differ. Is that normal?',
          answer: 'Yes. Scanned bundles and merged handouts often mix sheet shapes inside a single file. The per-row table exists so each sheet can be checked on its own.',
        },
      ],
      relatedSlugs: ['pdf-page-counter', 'pdf-structure', 'pdf-resize'],
    },
  },
};

export default editorial;

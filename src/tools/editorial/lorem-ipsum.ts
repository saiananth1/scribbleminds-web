import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Lorem Ipsum Generator — Paragraphs & Sentences',
      description: 'Generate fixed Latin placeholder text in 1–30 paragraphs or sentences for page mockups, wireframes, and layout drafts.',
    },
    marketing: {
      subtitle: 'Pick Paragraphs or Sentences, set Count from 1 to 30, and copy fixed Latin filler for mockups and layout drafts.',
      howToHeading: 'Generate placeholder copy',
      howToSteps: [
        'Enter a Count from 1 to 30; an empty or zero value falls back to 3.',
        'Choose Paragraphs or Sentences under Unit, which appears after the first Generate Lorem run.',
        'Select Generate Lorem, then Copy output; repeating the same settings repeats the same text.',
      ],
      features: [
        {
          icon: 'copy',
          title: 'Same settings, same text',
          body: 'Five fixed sentences rotate by index, so re-running identical settings reproduces the identical block for stable mockups.',
        },
        {
          icon: 'layers',
          title: 'Four sentences per paragraph',
          body: 'Each paragraph joins four sentences with single spaces, and paragraphs are separated by one blank line for easy pasting.',
        },
        {
          icon: 'info',
          title: 'Count clamps and fallbacks',
          body: 'Values above 30 clamp to 30, negatives clamp to 1, and empty or zero counts fall back to 3 paragraphs or sentences.',
        },
      ],
      faqsHeading: 'Lorem Ipsum questions',
      faqs: [
        {
          question: 'Why do the same settings give the same text every time?',
          answer: 'The generator holds five fixed sentences and rotates through them by index instead of picking randomly. Sentences mode joins the first Count sentences with single spaces, and Paragraphs mode builds four-sentence blocks the same way, so identical settings always reproduce identical output.',
        },
        {
          question: 'What happens with 0, an empty Count, or 99?',
          answer: 'Zero, empty, and non-numeric counts fall back to 3. Counts above 30 clamp down to 30, and a negative count clamps up to 1 paragraph or sentence.',
        },
        {
          question: 'How are paragraphs structured?',
          answer: 'Each paragraph holds exactly four sentences joined with single spaces, and paragraphs are separated by a blank line. Longer requests cycle through the five sentences again from the top.',
        },
        {
          question: 'Is there a download or a result count?',
          answer: 'No. The tool returns text only with no meta line and offers Copy output without a download link.',
        },
      ],
      relatedSlugs: ['word-count', 'paragraph-counter', 'sentence-counter'],
    },
  },
};

export default editorial;

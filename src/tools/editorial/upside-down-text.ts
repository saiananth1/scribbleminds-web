import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Flip Text Upside Down — Copy Unicode',
      description: 'Paste a phrase and flip it into upside-down Unicode for bios, chats, and headlines. One field and one click, with letters mirrored and order reversed.',
    },
    marketing: {
      subtitle: 'Type a normal phrase and get flipped Unicode letters you can paste into bios, chats, and playful posts.',
      howToHeading: 'Flip a phrase upside down',
      howToSteps: [
        'Type or paste your phrase into Text to flip.',
        'Select Flip Upside Down to mirror each letter and reverse the whole string.',
        'Copy the flipped Unicode result and paste it into your post or chat.',
      ],
      features: [
        {
          icon: 'rotate',
          title: 'Letters mirrored and reversed',
          body: 'Each letter swaps to its flipped twin and the whole string runs backward, so hello reads as its upside-down twin.',
        },
        {
          icon: 'text',
          title: 'Lowercase-first matching',
          body: 'Capitals flip the same as small letters because input lowercases first, keeping results steady across mixed-case typing.',
        },
        {
          icon: 'copy',
          title: 'Paste-anywhere Unicode',
          body: 'Output is plain characters with no image or file, so it drops into bios, comments, and chats that accept text.',
        },
      ],
      faqsHeading: 'Upside Down Text questions',
      faqs: [
        {
          question: 'Why did my capital letters turn lowercase?',
          answer: 'The tool lowercases everything before flipping, so HELLO and hello produce the same result. Keep a copy of the original when casing matters elsewhere.',
        },
        {
          question: 'What happens to numbers and punctuation?',
          answer: 'An exclamation mark returns as ¡ and a question mark as ¿, while digits simply ride along in reverse order. A period and comma swap to their flipped marks the same way.',
        },
        {
          question: 'Why do some letters look unchanged?',
          answer: 'A few letters are their own twins, so l, o, s, x, and z look the same after flipping. The order still reverses, which is how you can tell the tool ran.',
        },
        {
          question: 'Can I paste the flipped text back to restore it?',
          answer: 'Not exactly. A second pass only reverses the order again while flipped glyphs pass through unchanged, so keep the original for readable copies.',
        },
      ],
      relatedSlugs: ['fancy-text-generator', 'smart-quotes', 'reverse-lines'],
    },
  },
};

export default editorial;

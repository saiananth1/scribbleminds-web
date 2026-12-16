import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Convert Numbers to Roman Numerals Online',
      description: 'Translate whole numbers from 1 to 3999 into Roman numerals and decode numerals back to digits instantly, with both directions in one input.',
    },
    marketing: {
      subtitle: 'Type any whole number or Roman numeral to get the matching conversion instantly, for homework, outlines, and clock faces.',
      howToHeading: 'Convert a number or numeral',
      howToSteps: [
        'Type 2026 or MCMLXXXIV into Integer (1–3999) or Roman numeral.',
        'Select Convert Numerals to run the conversion and read the result line.',
        'Copy the converted value for your outline, inscription, or homework.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Both directions in one field',
          body: 'Whole numbers become numerals and numerals become digits. The tool picks the direction from what you type.',
        },
        {
          icon: 'check',
          title: 'Standard subtractive spelling',
          body: 'Results use familiar forms like IV for four and CM for nine hundred, so outputs match textbooks and formal usage.',
        },
      ],
      faqsHeading: 'Roman Numeral Converter questions',
      faqs: [
        {
          question: 'Does typing in lowercase still work?',
          answer: 'Yes. Every entry becomes capitals before processing, so lowercase letters give the same result as uppercase ones.',
        },
        {
          question: 'Which letters count as a valid numeral?',
          answer: 'Only the seven standard symbols qualify, combined in the usual subtractive style. Anything else is refused with a prompt to enter a whole number or a valid numeral instead.',
        },
        {
          question: 'Why is there no zero in the results?',
          answer: 'The classical system has no symbol for zero, and the supported span starts at one. Entries below that span are refused rather than converted.',
        },
        {
          question: 'Can I include spaces inside my entry?',
          answer: 'Space around the entry is ignored. Remove gaps between characters first, since inner gaps stop the run.',
        },
      ],
      relatedSlugs: ['number-to-words', 'date-difference', 'age-calculator'],
    },
  },
};

export default editorial;

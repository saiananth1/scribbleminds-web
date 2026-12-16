import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Regex Match Extractor — Lists & Groups',
      description: 'Run a JavaScript pattern over pasted text and collect every match, or one capture group, into a clean line-by-line list.',
    },
    marketing: {
      subtitle: 'Pull every match, or a single capture group, from pasted text into a list with one result per line.',
      howToHeading: 'Extract matches into a list',
      howToSteps: [
        'Paste the source into Input text and type the pattern into Pattern.',
        'Keep Flags at g, adding i for case-insensitive matching, and set Group to the capture number you want.',
        'Select Regex Match Extractor and copy the line-by-line list from the output.',
      ],
      features: [
        {
          icon: 'search',
          title: 'One result per line',
          body: 'Each match prints on its own line, so long pastes collapse into a compact list you can copy elsewhere.',
        },
        {
          icon: 'sliders',
          title: 'Group picker with safe fallback',
          body: 'Group 0 returns whole matches; any numbered group returns that capture, falling back to the whole match when empty.',
        },
        {
          icon: 'zap',
          title: 'Global matching forced on',
          body: 'The g flag is added automatically when missing, so a pattern without flags still scans the entire input.',
        },
      ],
      faqsHeading: 'Regex Match Extractor questions',
      faqs: [
        {
          question: 'What happens when Group points past the last group?',
          answer: 'That match falls back to the whole match text, so no line comes back empty when a group does not participate.',
        },
        {
          question: 'Do I need g in Flags?',
          answer: 'No. The extractor appends g when it is missing, so matching always scans the full input; add i or m only when you need them.',
        },
        {
          question: 'How is this different from Regex Tester?',
          answer: 'The extractor returns a plain list of matches or group values, while Regex Tester shows match positions, group detail, and a replacement preview.',
        },
      ],
      relatedSlugs: ['regex-tester', 'regex-escape', 'regex-splitter'],
    },
  },
};

export default editorial;

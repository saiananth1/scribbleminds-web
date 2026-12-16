import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Restrict PDF Copying, Editing and Printing',
      description: 'Set an optional password on an unlocked PDF and block printing, editing, or text copying. Readers keep every page; only the allowed actions change.',
      heading: 'Block copying, editing, or printing',
    },
    marketing: {
      subtitle: 'Set an optional password on an unlocked PDF and block printing, editing, or copying, so readers get only the actions you allow.',
      howToHeading: 'Restrict a PDF you can already open',
      howToSteps: [
        'Choose an unlocked PDF of up to 100 pages with Choose file(s); a file that already asks for a password is refused with no download.',
        'Type an optional password in Password, then leave Allow printing, Allow editing, or Allow copying text unticked for each action to block.',
        'Select PDF Restrict and download the copy ending in -restricted.pdf, then open it to confirm only the allowed actions work.',
      ],
      features: [
        {
          icon: 'lock',
          title: 'Password stays optional',
          body: 'Leave Password blank and the file still opens, while unticked actions stay blocked for readers.',
        },
        {
          icon: 'sliders',
          title: 'Each action is a separate choice',
          body: 'Printing, editing, and copying are ticked separately, so a handout can allow printing while blocking copying.',
        },
        {
          icon: 'check',
          title: 'Locked files are refused',
          body: 'A file that already asks for a password is refused with no download, so an encrypted file never gets a second layer by accident.',
        },
      ],
      faqsHeading: 'Restrict PDF questions',
      faqs: [
        {
          question: 'Do I need to set a password?',
          answer: 'No. Leave Password blank and the file opens with no prompt, while every unticked action stays blocked. Add a password only when opening itself should need one.',
        },
        {
          question: 'What happens if my file is already locked?',
          answer: 'The tool refuses it and produces no download. Unlock it first with Unlock PDF, then restrict the open copy.',
        },
        {
          question: 'Will blocked readers still find a way to copy?',
          answer: 'Mainstream readers honor the flags and grey out the blocked actions. Treat this as a guardrail for casual reuse, not a barrier against tools built to ignore permissions.',
        },
        {
          question: 'What does the downloaded file contain?',
          answer: 'Every page arrives unchanged with the permission flags you chose. Its name ends in -restricted.pdf, so open it once to confirm only the actions you allowed are available.',
        },
      ],
      relatedSlugs: ['protect-pdf', 'unlock-pdf', 'pdf-change-password'],
    },
  },
};

export default editorial;

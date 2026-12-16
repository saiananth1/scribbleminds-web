import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Change PDF Password — Set a New One',
      description: 'Replace the current password of a protected PDF you can open with a new one, and download a locked copy the old password no longer opens.',
      heading: 'Replace a known PDF password',
    },
    marketing: {
      subtitle: 'Enter the current password and a different new one, then download a copy that opens only with the new password.',
      howToHeading: 'How to Change a PDF Password',
      howToSteps: [
        'Choose one protected PDF that you can already open.',
        'Type the existing password in Current password and a different one in New password.',
        'Select PDF Change Password, then download the copy ending in -new-password.pdf and confirm the old password no longer opens it.',
      ],
      features: [
        {
          icon: 'lock',
          title: 'Old password stops working',
          body: 'The download is re-locked under the new password, so the previous one is refused and only the new entry opens the file.',
        },
        {
          icon: 'shield',
          title: 'Wrong entries download nothing',
          body: 'A mistyped current password is refused with no file produced, so a typo never creates a corrupt or half-locked copy.',
        },
        {
          icon: 'check',
          title: 'Same-password entries are stopped',
          body: 'Identical entries in both fields are rejected before anything runs, catching the mistake that would leave protection unchanged.',
        },
      ],
      faqsHeading: 'Change PDF Password FAQs',
      faqs: [
        {
          question: 'What do I need before changing a PDF password?',
          answer: 'You need the file plus its current password, and the file must already be protected. Files that open with no prompt have nothing to change, and a forgotten current password cannot be recovered here.',
        },
        {
          question: 'Can I type the same password in both fields?',
          answer: 'No. The two entries must differ, and identical entries are rejected before anything runs. Pick a genuinely different new password, then keep it somewhere safe.',
        },
        {
          question: 'What happens to the old password after the change?',
          answer: 'It stops working. The downloaded copy opens only with the new password, so tell anyone who needs access and replace saved copies of the earlier file.',
        },
        {
          question: 'What does the downloaded file look like?',
          answer: 'It is the same document with fresh protection under the new password, and its name ends in -new-password.pdf. Open it once with the new password to confirm it works before replacing anything.',
        },
      ],
      relatedSlugs: ['protect-pdf', 'unlock-pdf', 'pdf-restrict'],
    },
  },
};

export default editorial;

import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Fill PDF Form Online — Type, Tick & Save',
      description: 'Open a fillable PDF in your browser, type into each box, tick boxes and pick list options, then save an editable copy to send.',
      heading: 'Fill the boxes of a fillable PDF',
    },
    marketing: {
      subtitle: 'Work down the field list beside the page preview to complete each box and choice, then save one finished copy that stays editable.',
      howToHeading: 'Complete the fields and save',
      howToSteps: [
        'Select Choose PDF to open one fillable PDF up to 10 MB and 30 pages.',
        'Work through the Form fields panel beside the preview, typing text, ticking boxes and picking each list option.',
        'Select Save filled PDF, then choose Download PDF and reopen the copy to check every entry.',
      ],
      features: [
        {
          icon: 'file-text',
          title: 'Names matched to the page',
          body: 'Each panel entry shows a clear label with the original field name underneath, so you know which box you are filling.',
        },
        {
          icon: 'check',
          title: 'Stays editable after saving',
          body: 'The finished copy keeps every field live, so you can proofread and fix entries before sending.',
        },
        {
          icon: 'shield',
          title: 'Skipped fields explained',
          body: 'Fields the tool cannot fill are listed by name and left unchanged, so the rest of the form still saves correctly.',
        },
      ],
      faqsHeading: 'Fill PDF Form questions',
      faqs: [
        {
          question: 'My PDF shows lines but no fields appear. Why?',
          answer: 'What you see are printed lines, not live fields. This tool only completes PDFs with built-in fillable boxes. When the file is a scan or a flat layout, place text over the page with Edit PDF instead.',
        },
        {
          question: 'Some boxes are skipped. Will the rest still save?',
          answer: 'Yes. Fields the tool cannot fill stay unchanged in the download. Everything else saves normally, so check the skipped notice for names you may need to complete another way.',
        },
        {
          question: 'Does the finished copy stay editable?',
          answer: 'Yes. Every box stays live, so reopen the copy to proofread before sending. When the recipient needs fixed entries, lock the values with Flatten PDF.',
        },
        {
          question: 'What happens to signatures already on the form?',
          answer: 'Saving a fresh copy can break existing digital signatures. Fill the form first, then add a new signature to the finished wording.',
        },
      ],
      relatedSlugs: ['edit-pdf', 'sign-pdf', 'flatten-pdf'],
    },
  },
};

export default editorial;

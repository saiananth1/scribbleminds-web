import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Excel to PDF — Convert XLSX in Browser',
      description: 'Turn one .xlsx spreadsheet into a fixed-layout PDF without uploading it. Formulas evaluate, sheets stay in order, and text stays searchable.',
    },
    marketing: {
      subtitle: 'Turn a spreadsheet into a PDF that prints and shares exactly as you see it.',
      howToHeading: 'How to Convert an Excel File to PDF for Free',
      howToSteps: [
        'Choose one .xlsx file up to 10 MB with Choose Excel, or drop it into the workspace.',
        'Select Convert Excel to PDF to run the conversion in your browser.',
        'Choose Download PDF, then open the file and check it before sharing.',
      ],
      features: [
        {
          icon: 'file-text',
          title: 'A fixed layout that travels well',
          body: 'Cell values, calculated formula results, and sheet order carry into a PDF that looks the same on every device.',
        },
        {
          icon: 'shield',
          title: 'Stays on your device',
          body: 'The conversion runs inside your browser tab. Your spreadsheet is never uploaded anywhere.',
        },
        {
          icon: 'zap',
          title: 'Text you can search and copy',
          body: 'Cells become real PDF text, not a picture of a page. Recipients can search, copy, and print cleanly.',
        },
      ],
      faqsHeading: 'Excel to PDF FAQs',
      faqs: [
        {
          question: 'Which Excel files can I convert?',
          answer: 'One modern workbook at a time, with the .xlsx ending, up to the size shown at the file picker. Workbooks locked with a password are refused, so remove the password in Excel first.',
        },
        {
          question: 'Will my formulas show as numbers?',
          answer: 'Yes. The converter evaluates each formula first, so the PDF shows the same results you see in Excel.',
        },
        {
          question: 'Why did only part of my sheet convert?',
          answer: 'A workbook with a set print area exports just that area. Widen or clear the print area in Excel, then convert again.',
        },
        {
          question: 'Will charts and special characters look the same?',
          answer: 'Most tables carry over cleanly. Complex charts can shift, and some East Asian characters may not render, so check the PDF before sending it on.',
        },
      ],
      relatedSlugs: ['powerpoint-to-pdf', 'ods-to-pdf', 'pdf-converter'],
    },
  },
};

export default editorial;

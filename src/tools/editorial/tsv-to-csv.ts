import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'TSV to CSV Converter — Tabs to Comma Rows',
      description: 'Convert tab-separated TSV into quoted comma CSV for strict importers. Blank rows drop, edge spaces stay, and Copy output takes the text.',
    },
    marketing: {
      subtitle: 'Paste tab-separated rows or import a .tsv file to get comma-separated CSV with quotes added only where commas demand them.',
      howToHeading: 'Convert tab-separated rows to CSV',
      howToSteps: [
        'Paste rows into TSV input, or choose Or import TSV file to load a .tsv or .txt file.',
        'Select Convert to CSV to parse on tabs and re-quote cells that hold commas.',
        'Copy the result with Copy output and import it where comma-separated rows are required.',
      ],
      features: [
        {
          icon: 'grid',
          title: 'Tab parsing without separator guessing',
          body: 'The input delimiter stays fixed on tabs, so commas and semicolons inside cells never trigger a column split.',
        },
        {
          icon: 'convert',
          title: 'Commas quoted only where CSV needs them',
          body: 'Cells holding commas, quotes, or newlines gain quotes with doubled escapes, while plain tabs and pipes write bare.',
        },
        {
          icon: 'check',
          title: 'Blank rows drop, spacing stays verbatim',
          body: 'Completely blank rows drop and CRLF normalizes to LF, while edge spaces, ragged widths, and codes like 00123 stay unchanged.',
        },
      ],
      faqsHeading: 'TSV to CSV Converter questions',
      faqs: [
        {
          question: 'Why does the CSV output still contain a tab character?',
          answer: 'Quoting triggers only for commas, double quotes, and newlines, so a tab preserved inside a quoted TSV cell writes back as a literal tab. Split that cell before converting if the importer rejects embedded tabs.',
        },
        {
          question: 'How are quoted TSV fields with commas handled?',
          answer: 'A quoted field such as "Ana, Maria" parses as one cell, then gains CSV quotes because the comma is now the active delimiter. Fields holding only pipes or semicolons write bare without quotes.',
        },
        {
          question: 'Do I need to pick the input separator first?',
          answer: 'No. Unlike CSV to TSV, this tool skips delimiter detection and always splits on tabs. Paste or import the TSV, select Convert to CSV, and check the Converted N row(s). meta for the parsed row count.',
        },
      ],
      relatedSlugs: ['csv-to-tsv', 'csv-delimiter-converter', 'csv-to-json'],
    },
  },
};

export default editorial;

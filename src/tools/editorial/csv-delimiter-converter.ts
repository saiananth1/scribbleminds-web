import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'CSV Delimiter Converter — Comma, Semicolon, Tab',
      description: 'Auto-detect commas, tabs, semicolons, or pipes on the first line and re-export CSV with your target delimiter and minimal quoting.',
    },
    marketing: {
      subtitle: 'Switch delimited tables between semicolons, pipes, commas, and tabs while updating quotes only where the new separator needs them.',
      howToHeading: 'Switch separators in delimited rows',
      howToSteps: [
        'Paste rows into Delimited input, or use Or import table to load a .csv, .tsv, or .txt file.',
        'Select Switch Delimiter to reveal Output delimiter, then pick Semicolon (;), Pipe (|), Comma (,), or Tab (\\t).',
        'Check the output preview and select Copy output to copy the converted text.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Minimal quoting per output delimiter',
          body: 'Drops quotes around commas when switching to semicolons or pipes, and adds quotes only where the new separator requires them.',
        },
        {
          icon: 'search',
          title: 'First-line separator detection',
          body: 'Counts commas, tabs, semicolons, and pipes on line one to parse the input before re-serializing with the chosen separator.',
        },
        {
          icon: 'grid',
          title: 'Ragged widths and edge spaces kept',
          body: 'Removes completely blank rows while preserving row widths, internal spacing, and leading zeros such as 00123.',
        },
      ],
      faqsHeading: 'CSV Delimiter Converter questions',
      faqs: [
        {
          question: 'Why did quotes disappear around values with commas after switching to semicolons?',
          answer: 'In semicolon-delimited output, a comma is ordinary text rather than a column boundary, so "Reyes, Amelia" writes as Reyes, Amelia. Quotes are added only when a cell contains the active output delimiter, a double quote, or a newline.',
        },
        {
          question: 'Why did auto-detection split a semicolon file into one column?',
          answer: 'Detection inspects only the first line, counting separator characters inside quotes as well as outside. If line one is blank or contains more quoted commas than semicolons, remove leading blank lines and ensure line one uses your real separator.',
        },
        {
          question: 'Does Switch Delimiter trim spaces or fix uneven row widths?',
          answer: 'No. It normalizes CRLF line endings to LF and skips completely blank rows, while keeping spaces around cell text and uneven column counts untouched. Use CSV Formatter to trim cell edges or CSV Validator to check column alignment.',
        },
      ],
      relatedSlugs: ['csv-to-tsv', 'tsv-to-csv', 'csv-formatter'],
    },
  },
};

export default editorial;

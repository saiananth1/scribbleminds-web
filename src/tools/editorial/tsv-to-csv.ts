import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'TSV to CSV Converter — Quoted Comma Output',
      description: 'Convert tab-separated TSV spreadsheets or .tsv files into RFC-4180 comma-separated CSV that automatically quotes embedded commas and line breaks.',
    },
    marketing: {
      subtitle: 'Convert pasted spreadsheet tabs or .tsv files into comma-separated CSV rows with automatic quoting for embedded commas.',
      howToHeading: 'Convert TSV data into quoted CSV',
      howToSteps: [
        'Paste tab-separated rows into TSV input, or use Or import TSV file to load a .tsv or .txt file.',
        'Select Convert to CSV to parse tab columns and quote cells containing commas, quotes, or newlines.',
        'Check the 100-row table preview, then copy the comma-separated output with Copy output.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Strict tab-delimited input parsing',
          body: 'Treats tab characters exclusively as column boundaries so unquoted commas inside TSV cells stay grouped together.',
        },
        {
          icon: 'check',
          title: 'RFC-4180 quoting for comma CSV',
          body: 'Wraps fields containing commas, double quotes, or newlines in quotes while leaving plain cells unquoted.',
        },
        {
          icon: 'grid',
          title: 'Cell spaces and leading zeros kept',
          body: 'Skips completely empty lines and converts CRLF to LF while keeping internal spaces and codes like 00123.',
        },
      ],
      faqsHeading: 'TSV to CSV Converter questions',
      faqs: [
        {
          question: 'Why did an unquoted cell with a comma get wrapped in double quotes?',
          answer: 'In tab-separated input, a cell such as Reyes, Amelia needs no quotes because tabs divide columns. In comma-separated CSV, that comma would split one cell into two columns, so the converter wraps "Reyes, Amelia" in quotes automatically.',
        },
        {
          question: 'Why did pasting comma or semicolon text produce a single column?',
          answer: 'TSV to CSV Converter always parses input using a tab delimiter rather than auto-detecting commas or semicolons. Use CSV Delimiter Converter when your source rows are separated by commas, semicolons, or pipes.',
        },
        {
          question: 'Does Convert to CSV trim whitespace or flag uneven columns?',
          answer: 'No. It removes completely blank rows and normalizes CRLF to LF while keeping spaces around cell values and uneven row widths intact. Run CSV Validator to inspect ragged rows or CSV Formatter to trim edges.',
        },
      ],
      relatedSlugs: ['csv-to-tsv', 'csv-delimiter-converter', 'csv-validator'],
    },
  },
};

export default editorial;

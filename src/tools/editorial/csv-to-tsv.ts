import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'CSV to TSV Converter — Tabs for Spreadsheets',
      description: 'Convert comma, semicolon, pipe, or tab rows into tab-separated TSV with minimal quoting. Auto-detects the source delimiter and copies clean output.',
    },
    marketing: {
      subtitle: 'Paste CSV rows or import a .csv file to get tab-separated text that pastes cleanly into spreadsheets and tab-based importers.',
      howToHeading: 'Convert CSV rows to tab-separated text',
      howToSteps: [
        'Paste rows into CSV input, or choose Or import CSV file to load a .csv or .txt file.',
        'Select Convert to TSV to detect the source delimiter and rebuild rows with tabs.',
        'Copy the result with Copy output and paste it into a blank sheet.',
      ],
      features: [
        {
          icon: 'search',
          title: 'Source separator read from line one',
          body: 'Counts commas, tabs, semicolons, and pipes on the first line, including characters inside quotes, before parsing the rows.',
        },
        {
          icon: 'convert',
          title: 'Tab output with quotes only where needed',
          body: 'Comma-bearing cells go bare in TSV while tabs, quotes, and newlines stay quoted, and CRLF endings normalize to LF.',
        },
        {
          icon: 'check',
          title: 'Empty input converts without errors',
          body: 'Blank, whitespace-only, or all-empty rows convert to empty text with Converted 0 row(s). and no error state.',
        },
      ],
      faqsHeading: 'CSV to TSV Converter questions',
      faqs: [
        {
          question: 'Why did quotes disappear around one name but stay around another cell?',
          answer: 'In tab output a comma is ordinary text, so "Lopez, Marta" writes bare. Quotes remain only when a cell holds a tab, a double quote, or a newline, which is why a note containing quotes keeps its quoting.',
        },
        {
          question: 'Why did a semicolon file convert correctly without any setting?',
          answer: 'This tool has no output-delimiter control. The processor counts separator candidates on the first line and parses accordingly, so semicolon, pipe, and tab sources convert as long as line one uses the real separator.',
        },
        {
          question: 'Are ragged rows, spaces, or leading zeros changed?',
          answer: 'No. Uneven column counts, edge spaces, and codes like 00123 pass through verbatim, while completely blank rows drop and CRLF normalizes to LF without a trailing newline.',
        },
      ],
      relatedSlugs: ['tsv-to-csv', 'csv-delimiter-converter', 'csv-validator'],
    },
  },
};

export default editorial;

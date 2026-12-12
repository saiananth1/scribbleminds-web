import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'CSV to JSON Converter — Headers, TSV & Type Inference',
      description: 'Convert CSV/TSV to JSON locally: auto-detect comma, tab, semicolon or pipe, map the header row to object keys, and infer numbers and booleans.',
      heading: 'Online CSV & TSV to JSON Converter',
    },
    marketing: {
      subtitle: 'Turn a spreadsheet export, a copied table, or a .csv file into a JSON array you can paste into code, fixtures, or an API payload — without uploading the file.',
      trustBullets: [
        'Paste rows or import a .csv, .tsv, or .txt file',
        'Header row becomes object keys, or keep rows as arrays',
        'Runs on your device — no upload to convert',
      ],
      comparison: {
        title: 'How header and type options shape your JSON',
        columns: ['Setting choice', 'JSON output shape', 'When to use it'],
        rows: [
          [
            'Header row + Type inference ON',
            'Array of objects ({ key: value }); plain numbers under 16 characters and lowercase true/false convert; 02138 stays a string.',
            'Best for API payloads, test fixtures, and typed records where leading-zero codes stay quoted.',
          ],
          [
            'Header row + Type inference OFF',
            'Array of objects with every cell — including 42, true, and 02138 — kept as a JSON string.',
            'Best when mixed columns (like ZIP codes 02138 and 10001) must stay uniformly typed as strings.',
          ],
          [
            'Data row → 2D array',
            'Array of arrays ([[...], [...]]); row 1 is included as data rather than object keys.',
            'Best for headerless exports, matrix inputs, or spreadsheet grid components.',
          ],
        ],
      },
      example: {
        title: 'Leading zeros stay text; scores become numbers',
        input: [
          'id,name,city,score,active',
          '00123,"Alice, A.",New York,98,true',
          '0456,Bob,Tokyo,,false',
        ].join('\n'),
        output: [
          '[',
          '  {',
          '    "id": "00123",',
          '    "name": "Alice, A.",',
          '    "city": "New York",',
          '    "score": 98,',
          '    "active": true',
          '  },',
          '  {',
          '    "id": "0456",',
          '    "name": "Bob",',
          '    "city": "Tokyo",',
          '    "score": "",',
          '    "active": false',
          '  }',
          ']',
        ].join('\n'),
        note: 'The quoted comma stays inside Alice’s name, 00123 and 0456 keep their leading zeros as text, 98 becomes a JSON number, true and false become booleans, and Bob’s empty score becomes "".',
      },
      limitations: [
        'Type inference changes only exact lowercase true/false to booleans; True, TRUE, yes, and the word null stay text.',
        'In header mode, empty or missing cells become "" — there is no option to emit null for them.',
        'Duplicate header names keep only the last column, and cells beyond the header count are dropped. Rename duplicates first.',
        'Fully blank rows are skipped, and auto-detect judges only the first line — choose the delimiter yourself if the preview has one combined column.',
        'The on-screen preview truncates after 600 lines or 120,000 characters for responsiveness; Copy output and Download data.json always include 100% of the JSON.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Typed values, or every value exactly as text',
          body: 'With type inference on (the default), 98 becomes the number 98 and lowercase true/false become booleans. Codes with a leading zero such as 00123 and numeric values 16 or more characters long stay strings, so long IDs are not rounded. Turn inference off when every cell must stay text — a quoted "42" also becomes 42 while inference is on.',
        },
        {
          icon: 'file-text',
          title: 'First row as headers, or raw rows as arrays',
          body: 'Leave First row set to Header row and each data row becomes an object keyed by the first line. Choose Data row to keep every row — including the first — as a plain array. An empty header cell is named col_1, col_2, and so on, but a repeated header keeps only its last column.',
        },
        {
          icon: 'info',
          title: 'Auto-detect reads the first line; override it when needed',
          body: 'Auto-detect counts commas, tabs, semicolons, and pipes in the first line and uses the most frequent one, so tab-separated rows copied from Excel or Sheets are detected as TSV. It counts characters inside quotes too, so a quoted comma on the first line can mislead it. If every row lands in one column, pick the delimiter yourself and check the “Parsed … using …” line above the output.',
        },
      ],
      howToHeading: 'Convert CSV or TSV to JSON',
      howToSteps: [
        'Paste rows into CSV / TSV input, paste cells copied from a spreadsheet, or use Import .csv / .tsv file (optional) to load a .csv, .tsv, or .txt file.',
        'Leave Delimiter on Auto-detect or choose comma, tab, semicolon, or pipe. After converting, check the line above the output — it names the delimiter that was used.',
        'Set First row to Header row for an array of objects (default) or Data row for a 2D array, and choose whether Type inference parses numbers and booleans or keeps every value as a string.',
        'Copy the JSON or download data.json. Spot-check leading-zero codes, empty cells, and the first record before you use it downstream.',
      ],
      faqsHeading: 'CSV / TSV to JSON',
      faqs: [
        {
          question: 'Why did every row land in a single column?',
          answer: 'The delimiter was probably misdetected. Auto-detect looks only at the first line and counts commas, tabs, semicolons, and pipes there — including characters inside quotes — so a quoted comma on line one can win. Choose the delimiter yourself (comma, tab, semicolon, or pipe), convert again, and check the “Parsed … using …” line. Rows copied from Excel or Google Sheets are tab-separated, so choose Tab when a pasted table arrives as one column.',
        },
        {
          question: 'Should the first row be treated as headers?',
          answer: 'Use Header row when line one names the columns: each following row becomes an object such as {"name":"Ada","score":98}. Use Data row when there is no header: every row, including the first, stays a plain array. Empty header cells are named col_1, col_2, and so on by position.',
        },
        {
          question: 'Which values become numbers or booleans, and which stay text?',
          answer: 'With type inference on, plain numbers such as 42, -3.5, and 1e3 become JSON numbers (1e3 is written as 1000, and 1.10 becomes 1.1; a standalone 0 and decimals like 0.5 also become numbers), and only exact lowercase true and false become booleans. True, TRUE, yes, and the word null stay text, as do dates like 2026-01-15. Digit strings with a leading zero, such as 00123, and numeric values 16 or more characters long also stay text so IDs are not rounded or stripped. Quotes do not protect a value — "42" is inferred too, so turn inference off to keep it as text.',
        },
        {
          question: 'What happens to empty cells?',
          answer: 'An empty cell becomes "" (an empty string), never null, and the literal text null also stays "null". In header mode a short row’s missing trailing cells become "" as well, while cells beyond the number of headers are dropped. Blank lines and completely empty rows are skipped.',
        },
        {
          question: 'How do commas, quotes, and line breaks inside a value work?',
          answer: 'Put the value in double quotes: "Alice, A." stays one field. Double a quote inside a quoted value to keep it — "Say ""hi""" becomes Say "hi". A line break inside quotes belongs to that field instead of starting a new record. An unquoted delimiter separates fields, so quote any value that contains it.',
        },
        {
          question: 'Are duplicate or messy headers a problem?',
          answer: 'Headers are used exactly as written, including case and surrounding spaces, so " name " becomes a key with spaces. If a header name repeats, only the last column with that name survives in each object — rename duplicates before converting. An empty header cell becomes col_N for its column number.',
        },
        {
          question: 'Is my CSV uploaded, and where does the output go?',
          answer: 'No. Pasting, importing, converting, Copy output, and Download data.json all run in your browser tab — the file is read on your device and nothing is sent to a server. Choose Pretty (2 spaces) to read the JSON, Pretty (4 spaces) for wider indentation, or Minified for a single-line payload.',
        },
      ],
    },
  },
};

export default editorial;

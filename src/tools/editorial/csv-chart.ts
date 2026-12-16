import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'CSV Chart Generator — Bar, Line & Pie SVG',
      description: 'Turn pasted CSV or TSV rows into a 640×360 bar, line, or pie SVG chart. Pick the value column index, set a title, and copy or download csv-chart.svg.',
    },
    marketing: {
      subtitle: 'Plot pasted CSV or TSV tables into a downloadable bar, line, or pie SVG chart without opening a spreadsheet.',
      howToHeading: 'Plot a CSV table as an SVG chart',
      howToSteps: [
        'Paste header and data rows into Input text using commas, tabs, semicolons, or pipes.',
        'Select CSV Chart, then choose Type, set Value column index starting at 1, and enter an optional Title.',
        'Copy the SVG markup or download csv-chart.svg once the chart looks right.',
      ],
      features: [
        {
          icon: 'grid',
          title: 'First column labels, indexed value column',
          body: 'Maps column 0 to category labels and plots whichever 0-based Value column index you pick, clamping out-of-range numbers to the last column.',
        },
        {
          icon: 'sliders',
          title: 'Bar, line, and pie vector output',
          body: 'Renders a 640×360 SVG image for bar comparisons, line trends, or proportional pie slices using an eight-color palette.',
        },
        {
          icon: 'info',
          title: 'Auto-detected separator on row one',
          body: 'Reads commas, tabs, semicolons, or pipes from the header row and drops rows whose label cell is blank.',
        },
      ],
      faqsHeading: 'CSV Chart questions',
      faqs: [
        {
          question: 'Why is my Value column index off by one?',
          answer: 'Column indexes start at 0 for the label column, so the second column in your CSV has index 1 and the third column has index 2. Leaving the field blank or entering 0 defaults to 1, and numbers higher than your column count clamp to the final column.',
        },
        {
          question: 'How does the chart handle text cells or negative numbers?',
          answer: 'Non-numeric cells in the value column evaluate as 0 instead of failing. Bar and line charts plot absolute magnitude upward, so -50 matches the height of 50, while pie slices treat negative values as zero.',
        },
        {
          question: 'Why are category names missing or shortened on the chart?',
          answer: 'Bar and line charts truncate x-axis labels at 12 characters so adjacent columns stay readable, and pie charts omit category labels completely and render only the chart title. Use short codes or month abbreviations in the first column when labels matter.',
        },
      ],
      relatedSlugs: ['csv-preview', 'csv-analyzer', 'csv-sort-filter'],
    },
  },
};

export default editorial;

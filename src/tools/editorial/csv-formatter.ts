import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo'>>> = {
  en: {
    seo: {
      title: 'CSV Formatter — Trim Cells and Change Delimiters',
      description: 'Format pasted CSV for a spreadsheet or import. Trim cell edges, remove empty rows and copy the result with commas, semicolons, pipes or tabs.',
    },
  },
};

export default editorial;

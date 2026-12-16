import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo'>>> = {
  en: {
    seo: {
      title: 'Merge PDFs in the Order You Choose',
      description: 'Combine 2–12 PDFs into one file. Set the order before merging, check the page and size limits, and download the result without uploading your PDFs.',
    },
  },
};

export default editorial;

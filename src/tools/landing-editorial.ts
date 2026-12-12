import type { Locale } from '../i18n';
import type { ToolCopy } from './types';

/** A per-tool module under editorial/ can override landing copy without editing the tool registry. */
type Editorial = Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>>;

const editorial = import.meta.glob<Editorial>('./editorial/*.ts', { eager: true, import: 'default' });

export function toolLandingEditorial(slug: string, locale: Locale) {
  return editorial[`./editorial/${slug}.ts`]?.[locale];
}

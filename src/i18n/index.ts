import { en } from './en';

export const defaultLocale = 'en';
const locales = { en } satisfies Record<string, typeof en>;

export type Locale = keyof typeof locales;

export function messages(locale: Locale = defaultLocale) {
  return locales[locale];
}

export function localizedPath(path: string, locale: Locale = defaultLocale): string {
  return locale === defaultLocale ? path : `/${locale}${path}`;
}

export function fileSize(bytes: number, locale: Locale): string {
  const units = [
    { from: 1024 * 1024, label: 'MB' },
    { from: 1024, label: 'KB' },
    { from: 1, label: 'B' },
  ];
  const unit = units.find(({ from }) => bytes >= from) ?? units[2];
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(bytes / unit.from)} ${unit.label}`;
}

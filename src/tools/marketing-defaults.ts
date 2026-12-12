import type { Locale } from '../i18n';
import type { ToolDefinition, ToolMarketingContent } from './types';

export function resolveToolMarketing(tool: ToolDefinition, locale: Locale = 'en'): ToolMarketingContent {
  const copy = tool.copy[locale];
  if (copy.marketing) return copy.marketing;

  return {
    trustBullets: [copy.processingNote],
    features: [],
    limitations: copy.limitations,
    howToHeading: `How to use ${copy.title}`,
    howToSteps: copy.instructions,
    faqsHeading: '',
    faqs: [],
  };
}

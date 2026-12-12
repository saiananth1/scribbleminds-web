import { defaultLocale, localizedPath, type Locale } from '../i18n';
import { hasProcessor } from './processor-loader';
import { workbenchTools } from './suite/registry';
import { toolCategories, type ToolCategory, type ToolDefinition } from './types';

const definitions = import.meta.glob<ToolDefinition>('./definitions/*/definition.ts', {
  eager: true,
  import: 'default',
});

const tools = new Map<string, ToolDefinition>();
const validId = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

for (const [path, tool] of Object.entries(definitions)) {
  if (!validId.test(tool.slug) || path !== `./definitions/${tool.slug}/definition.ts` || tools.has(tool.slug)) {
    throw new Error(`Invalid or duplicate tool slug: ${path}`);
  }
  registerTool(tool);
}

for (const tool of workbenchTools) {
  if (!validId.test(tool.slug) || tools.has(tool.slug)) {
    throw new Error(`Invalid or duplicate workbench tool slug: ${tool.slug}`);
  }
  registerTool(tool);
}

function registerTool(tool: ToolDefinition) {
  if (!toolCategories.includes(tool.category)) throw new Error(`Invalid category for ${tool.slug}`);
  if (tool.workflow === 'browser') {
    if (!hasProcessor(tool.slug)) throw new Error(`Missing processor for ${tool.slug}`);

    const ids = new Set<string>();
    for (const { id } of [...tool.inputs, ...(tool.fields ?? [])]) {
      if (!validId.test(id) || ids.has(id)) throw new Error(`Invalid or duplicate field ${id} for ${tool.slug}`);
      ids.add(id);
    }
    if (!Number.isSafeInteger(tool.maxTotalBytes) || tool.maxTotalBytes < 1 || !tool.inputs.length) {
      throw new Error(`Invalid input limits for ${tool.slug}`);
    }
    for (const group of tool.inputs) {
      if (!group.accept.length || !Number.isSafeInteger(group.minFiles) || group.minFiles < 0
        || !Number.isSafeInteger(group.maxFiles) || group.maxFiles < Math.max(1, group.minFiles)
        || !Number.isSafeInteger(group.maxFileBytes) || group.maxFileBytes < 1) {
        throw new Error(`Invalid file group ${group.id} for ${tool.slug}`);
      }
    }
    for (const [locale, copy] of Object.entries(tool.copy)) {
      if (tool.inputs.some(({ id }) => !Object.hasOwn(copy.files, id))
        || tool.fields?.some((field) => {
          const text = copy.fields?.[field.id];
          return !text || (field.kind === 'select'
            && field.values.some((value) => !Object.hasOwn(text.choices ?? {}, value)));
        })) {
        throw new Error(`Missing form labels for ${tool.slug} (${locale})`);
      }
    }
  }
  tools.set(tool.slug, tool);
}

export function listTools(locale: Locale = defaultLocale, category?: ToolCategory) {
  return [...tools.values()]
    .filter((tool) => Object.hasOwn(tool.copy, locale) && (!category || tool.category === category))
    .sort((a, b) => a.copy[locale].title.localeCompare(b.copy[locale].title, locale));
}

/** Slugs with explicit SSR pages (they need response headers, so they are not
 * prerendered by the [category]/[slug] and app/[slug] dynamic routes). */
export const ssrPageSlugs = new Set(['word-to-pdf', 'odt-to-pdf', 'pdf-to-word',
  'excel-to-pdf', 'powerpoint-to-pdf', 'ods-to-pdf', 'odp-to-pdf',
  'pdf-to-excel', 'pdf-to-powerpoint', 'pdf-to-pdfa',
  'rtf-to-pdf', 'zip-to-pdf']);

/** Direct lookup for explicitly routed pages (for example SSR office tools). */
export function toolBySlug(slug: string, locale: Locale = defaultLocale): ToolDefinition {
  const tool = listTools(locale).find((item) => item.slug === slug);
  if (!tool) throw new Error(`Unknown tool slug: ${slug}`);
  return tool;
}

export function categoryPath(category: ToolCategory, locale: Locale = defaultLocale) {
  return localizedPath(`/${category}-tools/`, locale);
}

export function toolPath(tool: ToolDefinition, locale: Locale = defaultLocale) {
  return `${categoryPath(tool.category, locale)}${tool.slug}/`;
}

import type { ToolProcessor } from './types';

const processors = import.meta.glob<{ process: ToolProcessor }>('./definitions/*/processor.ts');

export function hasProcessor(slug: string): boolean {
  return Object.hasOwn(processors, `./definitions/${slug}/processor.ts`);
}

export async function loadProcessor(slug: string): Promise<ToolProcessor> {
  const load = processors[`./definitions/${slug}/processor.ts`];
  if (!load) throw new Error(`Missing processor for ${slug}`);
  const { process } = await load();
  return process;
}

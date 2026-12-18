export const toolCategories = [
  'pdf',
  'image',
  'files',
  'security',
  'text',
  'data',
  'developer',
  'utilities',
  'design',
  'business',
  'social',
  'media',
  'career',
] as const;
export type ToolCategory = (typeof toolCategories)[number];

export type IconName =
  | 'bookmark'
  | 'trending'
  | 'mark'
  | 'pdf'
  | 'image'
  | 'search'
  | 'arrow'
  | 'chevron'
  | 'upload'
  | 'download'
  | 'lock'
  | 'menu'
  | 'check'
  | 'shield'
  | 'devices'
  | 'layers'
  | 'spark'
  | 'globe'
  | 'grid'
  | 'scissors'
  | 'rotate'
  | 'crop'
  | 'pen'
  | 'compress'
  | 'file-text'
  | 'sliders'
  | 'settings'
  | 'wand'
  | 'eye'
  | 'share'
  | 'book'
  | 'info'
  | 'zap'
  | 'convert'
  | 'signature'
  | 'user'
  | 'files-stack'
  | 'files'
  | 'security'
  | 'text'
  | 'data'
  | 'developer'
  | 'utilities'
  | 'design'
  | 'business'
  | 'social'
  | 'media'
  | 'career'
  | 'copy'
  | 'close';

export type ArtworkVariant =
  | 'convert-pdf'
  | 'pdf-pages'
  | 'pdf-protect'
  | 'pdf-sign'
  | 'pdf-compress'
  | 'image-convert'
  | 'image-edit';

export interface ToolFeatureBlock {
  icon: IconName;
  title: string;
  body: string;
  links?: readonly { label: string; href: string }[];
}

export interface ToolFaqItem {
  question: string;
  answer: string;
}

export interface ToolMarketingContent {
  subtitle?: string;
  comparison?: {
    title: string;
    columns: readonly [string, string, string];
    rows: readonly (readonly [string, string, string])[];
  };
  limitations?: readonly (string | { label: string; value: string })[];
  limitationsHeading?: string;
  features: readonly ToolFeatureBlock[];
  howToHeading: string;
  howToSteps: readonly string[];
  artworkVariant?: ArtworkVariant;
  faqsHeading: string;
  faqs: readonly ToolFaqItem[];
  relatedSlugs?: readonly string[];
}

export interface FileGroup {
  id: string;
  accept: readonly string[];
  minFiles: number;
  maxFiles: number;
  maxFileBytes: number;
}

type FieldBase = { id: string };
export type ToolField = FieldBase & (
  | { kind: 'text' | 'password'; initial?: string; required?: boolean; maxLength?: number }
  | { kind: 'number'; initial?: number; required?: boolean; min?: number; max?: number; step?: number | 'any' }
  | { kind: 'range'; initial: number; min: number; max: number; step?: number; unit?: string }
  | { kind: 'select'; initial: string; values: readonly string[] }
  | { kind: 'radio'; initial: string; values: readonly string[] }
  | { kind: 'checkbox'; initial?: boolean }
);

export type FieldValue = string | number | boolean | null;

export interface ToolCopy {
  title: string;
  description: string;
  /** Public landing overrides. The catalog and app keep the tool's short name. */
  seo?: {
    title?: string;
    description?: string;
    heading?: string;
  };
  searchTerms: readonly string[];
  processingNote: string;
  limitations: readonly string[];
  instructions: readonly string[];
  marketing?: ToolMarketingContent;
}

export interface BrowserToolCopy extends ToolCopy {
  action: string;
  download: string;
  success: string;
  files: Record<string, { label: string; choose: string; formats: string }>;
  fields?: Record<string, { label: string; hint?: string; placeholder?: string; choices?: Record<string, string> }>;
  processorMessages?: Record<string, string>;
}

type ToolIdentity = { slug: string; category: ToolCategory };

export type BrowserTool = ToolIdentity & {
  workflow: 'browser';
  imagePreview?: 'photo' | 'region';
  inputs: readonly FileGroup[];
  fields?: readonly ToolField[];
  maxTotalBytes: number;
  copy: { en: BrowserToolCopy } & Readonly<Record<string, BrowserToolCopy>>;
};

export type WorkbenchSuiteId =
  | 'files'
  | 'security'
  | 'text'
  | 'data'
  | 'developer'
  | 'utilities'
  | 'design'
  | 'media'
  | 'social'
  | 'images'
  | 'pdf';

export type WorkbenchField = FieldBase & (
  | { kind: 'text' | 'password'; initial?: string; required?: boolean; maxLength?: number; placeholder?: string }
  | { kind: 'textarea'; initial?: string; required?: boolean; rows?: number; placeholder?: string; monospace?: boolean }
  | { kind: 'number'; initial?: number; required?: boolean; min?: number; max?: number; step?: number | 'any' }
  | { kind: 'select'; initial: string; values: readonly string[] }
  | { kind: 'radio'; initial: string; values: readonly string[] }
  | { kind: 'checkbox'; initial?: boolean }
  | { kind: 'color'; initial?: string }
  | { kind: 'date'; initial?: string }
  | { kind: 'file'; accept?: readonly string[]; multiple?: boolean; optional?: boolean; importToText?: boolean }
);

export interface WorkbenchToolCopy extends ToolCopy {
  action: string;
  fields?: Record<string, { label: string; hint?: string; placeholder?: string; choices?: Record<string, string> }>;
}

export type WorkbenchTool = ToolIdentity & {
  workflow: 'workbench';
  suite: WorkbenchSuiteId;
  fields: readonly WorkbenchField[];
  liveRun?: boolean;
  copy: { en: WorkbenchToolCopy } & Readonly<Record<string, WorkbenchToolCopy>>;
};

export type CustomTool = ToolIdentity & {
  workflow: 'custom';
  copy: { en: ToolCopy } & Readonly<Record<string, ToolCopy>>;
};

export type ToolDefinition = BrowserTool | WorkbenchTool | CustomTool;

export interface WorkbenchOutput {
  text?: string;
  format?: 'plain' | 'json' | 'code';
  meta?: string;
  title?: string;
  status?: 'done' | 'warning' | 'empty' | 'error';
  document?: string;
  rows?: readonly (readonly string[])[];
  swatchStyle?: Record<string, string>;
  downloads?: readonly { filename: string; blob: Blob; previewKind?: 'img' | 'audio' | 'video' }[];
}

export type WorkbenchSuiteProcessor = (
  slug: string,
  values: Record<string, unknown>,
  files: readonly File[],
) => Promise<WorkbenchOutput>;

export function defineTool(definition: BrowserTool): BrowserTool;
export function defineTool(definition: WorkbenchTool): WorkbenchTool;
export function defineTool(definition: CustomTool): CustomTool;
export function defineTool(definition: ToolDefinition): ToolDefinition {
  return definition;
}

export interface ToolJob {
  files: Readonly<Record<string, readonly File[]>>;
  fields: Readonly<Record<string, FieldValue>>;
  messages: Readonly<Record<string, string>>;
  signal: AbortSignal;
  onDispose: (cleanup: () => void) => void;
  onWarning?: (message: string) => void;
}

export interface ToolResult {
  blob: Blob;
  filename: string;
  exactSize?: boolean;
  dimensions?: { width: number; height: number };
  /** Static informational line shown with the result (for example a detected page count). */
  note?: string;
  /** Dismissible notice shown with the result (for example omitted remote SVG assets). */
  notice?: string;
}

export type ToolProcessor = (job: ToolJob) => Promise<readonly ToolResult[]>;

export class ToolError extends Error {}

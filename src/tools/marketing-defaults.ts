import type { Locale } from '../i18n';
import type { ArtworkVariant, ToolDefinition, ToolMarketingContent } from './types';

function inferArtwork(tool: ToolDefinition): ArtworkVariant {
  const { slug, category } = tool;
  if (category === 'image') {
    if (slug.includes('-to-')) return 'image-convert';
    return 'image-edit';
  }
  if (slug === 'compress-pdf') return 'pdf-compress';
  if (slug === 'protect-pdf' || slug === 'unlock-pdf') return 'pdf-protect';
  if (slug === 'sign-pdf') return 'pdf-sign';
  if (
    slug === 'pdf-converter'
    || slug === 'txt-to-pdf'
    || slug === 'csv-to-pdf'
    || slug === 'html-to-pdf'
    || slug === 'images-to-pdf'
    || slug === 'scan-to-pdf'
    || slug === 'pdf-to-jpg'
    || slug === 'pdf-to-png'
    || slug === 'extract-pdf-images'
  ) {
    return 'convert-pdf';
  }
  return 'pdf-pages';
}

function defaultRelatedSlugs(tool: ToolDefinition): string[] {
  if (tool.category === 'image') {
    if (tool.slug.includes('-to-')) {
      return ['compress-image', 'resize-image', 'crop-image', 'png-to-jpg', 'heic-to-jpg', 'images-to-pdf']
        .filter((s) => s !== tool.slug);
    }
    return ['compress-image', 'resize-image', 'bulk-resize-images', 'crop-image', 'rotate-image', 'png-to-jpg']
      .filter((s) => s !== tool.slug);
  }
  if (tool.slug.includes('-to-') || tool.slug === 'pdf-converter' || tool.slug === 'extract-pdf-images') {
    return ['pdf-converter', 'compress-pdf', 'merge-pdf', 'pdf-to-jpg', 'images-to-pdf', 'txt-to-pdf']
      .filter((s) => s !== tool.slug);
  }
  return ['merge-pdf', 'split-pdf', 'compress-pdf', 'organize-pdf', 'sign-pdf', 'protect-pdf']
    .filter((s) => s !== tool.slug);
}

export function resolveToolMarketing(tool: ToolDefinition, locale: Locale = 'en'): ToolMarketingContent {
  const copy = tool.copy[locale];
  if (copy.marketing) return copy.marketing;

  const isLocal = copy.processingNote.toLowerCase().includes('on your device');
  const formatSummary = tool.workflow === 'browser'
    ? Object.values(tool.copy[locale].files).map((f) => f.formats).join(' · ')
    : tool.category === 'pdf'
      ? 'Standard unlocked PDF documents (.pdf)'
      : 'Supported raster and camera image files';

  const steps = copy.instructions.length >= 4
    ? copy.instructions.slice(0, 4)
    : [
        copy.instructions[0] ?? `Select or drop your file into ${copy.title}.`,
        copy.instructions[1] ?? 'Adjust any options or page selections shown in the workspace.',
        copy.instructions[2] ?? `Run ${copy.title} directly in your browser.`,
        'Download your finished file or share it privately with one verified recipient.',
      ];

  const isPdf = tool.category === 'pdf';
  const siblingLink = isPdf
    ? { label: 'All PDF tools', href: '/pdf-tools/' }
    : { label: 'All image tools', href: '/image-tools/' };

  return {
    subtitle: `${copy.description} Free to use without installing desktop software or creating an account.`,
    trustBullets: [
      isLocal
        ? 'Processes files locally on your device — zero bytes uploaded'
        : 'Clear pre-upload disclosure before any file leaves your browser',
      `${formatSummary}`,
      'Works on Windows, Mac, Linux, iOS, and Android browsers',
    ],
    features: [
      {
        icon: 'zap',
        title: `How ${copy.title} Works`,
        body: `Pick or drag your file into the workspace above, verify any settings, and export a clean result in seconds.`,
      },
      {
        icon: 'shield',
        title: isLocal ? 'On-Device Privacy First' : 'Protected Processing & Privacy',
        body: isLocal
          ? 'Your file stays inside your browser tab using local WebAssembly and Web APIs. No file bytes are sent to our servers during processing.'
          : 'Temporary files are handled over encrypted transport with strict size limits and automatic cleanup.',
      },
      {
        icon: 'devices',
        title: 'Convert on Windows, Mac, Linux, iOS & Android',
        body: 'Everything runs directly in modern desktop and mobile browsers—no plugins, desktop installers, or account registration needed to process files.',
      },
      {
        icon: 'layers',
        title: 'Clear Format Support & Limits',
        body: `Designed for ${formatSummary}. File size, dimension, and format expectations are validated upfront in the workspace.`,
        links: [
          siblingLink,
          { label: 'PDF Converter', href: '/pdf-tools/pdf-converter/' },
        ],
      },
      {
        icon: 'sliders',
        title: 'Accessible Controls & Immediate Feedback',
        body: 'Keyboard-navigable controls, visible status messages, and clear validation errors let you fix settings and retry without losing your setup.',
      },
      {
        icon: 'share',
        title: 'Optional Recipient-Only Sharing',
        body: 'Once your PDF or image is ready, download it immediately or click Share privately to create an expiring link restricted to one verified email.',
        links: [{ label: 'Shared files', href: '/shared-files/' }],
      },
    ],
    howToHeading: 'How to Complete This Task for Free',
    howToSteps: steps,
    artworkVariant: inferArtwork(tool),
    faqsHeading: `${copy.title} FAQs`,
    faqs: [
      {
        question: `What file formats and limits does ${copy.title} support?`,
        answer: `${formatSummary}. Check the workspace limits listed above the action button for exact byte, page, or pixel ceilings before exporting.`,
      },
      {
        question: `Does ${copy.title} upload my files to a server?`,
        answer: isLocal
          ? 'No. Processing happens locally inside your browser tab, and no file bytes leave your device unless you later choose Share privately.'
          : 'This workflow discloses its upload behavior inside the workspace before you start processing.',
      },
      {
        question: `How does ${copy.title} work on mobile and desktop?`,
        answer: 'Open this page in Chrome, Safari, Firefox, or Edge on any phone, tablet, or computer. Choose your file, adjust options if needed, and download the output directly.',
      },
      {
        question: `Is ${copy.title} free without an account?`,
        answer: 'Yes. Every processing tool on Scribbleminds is free for guests with no sign-up required. Sign-in is only used when creating or opening private recipient-only share links.',
      },
      {
        question: 'Will quality, transparency, or formatting change?',
        answer: 'Any material change—such as background fill on transparent images, lossy compression, or dimension scaling—is summarized inside the workspace panel before you run the tool.',
      },
      {
        question: 'Can I share the output file privately with someone else?',
        answer: 'Yes, for PDF and image results. After running the tool, click Share privately to sign in and generate an expiring link restricted to one recipient email address.',
      },
    ],
    relatedSlugs: defaultRelatedSlugs(tool),
  };
}

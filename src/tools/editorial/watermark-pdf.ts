import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Watermark PDF — Diagonal Text at Any Opacity',
      description: 'Stamp one line of Latin text up to 80 characters diagonally across every page of an unlocked PDF, tuning opacity from 1% to 100% for readability.',
      heading: 'Add a diagonal text stamp',
    },
    marketing: {
      subtitle: 'Type a single-line label such as DRAFT or CONFIDENTIAL and tune its opacity so the diagonal stamp stays readable on every page.',
      howToHeading: 'Stamp every page and check readability',
      howToSteps: [
        'Choose one unlocked PDF up to 20 MB and 100 pages.',
        'Type a single-line label in Watermark text up to 80 characters, such as DRAFT or CONFIDENTIAL.',
        'Move the Watermark opacity slider from the 30% start and check the preview on a dense and a pale page.',
        'Select Add watermark, then download the copy ending in -watermarked.pdf and reopen a crossed page.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Opacity tuned per page content',
          body: 'Start at 30%, slide from 1% to 100%, and preview the grey stamp over real text before committing to all pages.',
        },
        {
          icon: 'pen',
          title: 'Auto-fit single line',
          body: 'The layout measures your wording so short labels print large and long phrases shrink to fit the diagonal without clipping.',
        },
        {
          icon: 'shield',
          title: 'Visible but not secure',
          body: 'A watermark deters casual reuse yet removes nothing; stamping rewrites pages and can drop forms, bookmarks, and certificate signatures.',
        },
      ],
      faqsHeading: 'Watermark PDF questions',
      faqs: [
        {
          question: 'Why was my wording rejected?',
          answer: 'Use one line of up to 80 Latin characters with common punctuation. Line breaks, control characters, and glyphs outside the built-in bold font trigger “Enter one line of watermark text, up to 80 characters.” or a notice that some characters are unavailable.',
        },
        {
          question: 'Will the stamp cover my footer text?',
          answer: 'The grey mark sits centered on a 30° diagonal across each page, so it can cross footers on crowded pages. Lower the opacity for dense text, or shorten the label so it prints larger but touches less wording.',
        },
        {
          question: 'Can I watermark an encrypted file or keep signatures?',
          answer: 'Unlock the file first: password-protected PDFs are refused. Stamping rewrites page streams in the browser, so interactive forms, bookmarks, and certified digital signatures may not carry into the -watermarked.pdf copy.',
        },
        {
          question: 'Should I use a watermark to hide private text?',
          answer: 'No. A translucent stamp never removes the words underneath — they stay selectable and searchable. Box sensitive details with Redact PDF when the recipient must not be able to recover them.',
        },
      ],
      relatedSlugs: ['number-pdf-pages', 'protect-pdf', 'sign-pdf'],
    },
  },
};

export default editorial;

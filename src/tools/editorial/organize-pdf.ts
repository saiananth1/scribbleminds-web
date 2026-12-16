import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Reorder PDF Pages — Fix Page Order Online',
      description: 'Move pages of an unlocked PDF up to 20 MB and 100 pages into a new order. Preview each page, save the sequence, and download the reordered file.',
    },
    marketing: {
      subtitle: 'Drag pages into a new order or move them one step at a time, then save the sequence.',
      artworkVariant: 'pdf-pages',
      howToHeading: 'Reorder pages with the page list',
      howToSteps: [
        'Select Choose PDF to open one unlocked PDF up to 20 MB and 100 pages.',
        'Select Preview on any row to inspect the page, then move it with Move up and Move down or by dragging.',
        'Select Save page order, then Download PDF and reopen it to confirm the new sequence.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Cover page to the front in seconds',
          body: 'Step one page up at a time and watch its position number change. Reset pages to original order undoes every move before saving.',
        },
        {
          icon: 'eye',
          title: 'Preview before every move',
          body: 'Open any row in the viewer at 50% to 500% zoom so lookalike scans land in the right place.',
        },
        {
          icon: 'shield',
          title: 'Original file stays untouched',
          body: 'Moves happen in a workspace copy. The source PDF keeps its order until you download the reordered file.',
        },
      ],
      faqsHeading: 'Reorder PDF Pages FAQs',
      faqs: [
        {
          question: 'How do I rearrange pages without a mouse or drag-and-drop?',
          answer: 'Every page in the list includes accessible Move up and Move down buttons. You can tab through the list and press Enter or Space to step a page while keeping focus on the moved row.',
        },
        {
          question: 'Can I preview a page before deciding where to move it?',
          answer: 'Yes. Select Preview next to any page row — or use Previous page, Next page, and the page number box — to render that page at 50% to 500% zoom in the workspace preview.',
        },
        {
          question: 'Does Reorder PDF Pages send my document to a server?',
          answer: 'No. Both page rendering and re-sequencing occur locally in browser memory on your device, with no server uploads during editing.',
        },
        {
          question: 'What file size and page limits apply?',
          answer: 'You can organize one unlocked PDF weighing up to 20 MB with at most 100 pages, and save a reordered file up to 80 MB.',
        },
        {
          question: 'Can I delete or rotate pages at the same time?',
          answer: 'This workspace focuses purely on page sequencing. If you also need to drop pages or change orientation, download the reordered PDF and open it in Delete PDF Pages or Rotate PDF Pages.',
        },
        {
          question: 'Do bookmarks or interactive form widgets transfer when saving a new order?',
          answer: 'Rebuilding the page stream into a new output copy focuses on page appearance, so document-wide items like bookmark trees, fillable form controls, or digital signatures may not persist.',
        },
      ],
      relatedSlugs: ['merge-pdf', 'extract-pdf-pages', 'delete-pdf-pages'],
    },
  },
};

export default editorial;

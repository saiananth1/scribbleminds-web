import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Interleave Two PDFs Into Reading Order',
      description:
        'Merge two scan passes into one PDF in reading order. Alternate pages from both files, choose which stack starts, and download the combined copy.',
    },
    marketing: {
      subtitle:
        'Turn two one-sided scan passes into a single document that reads front page, back page in sequence.',
      howToHeading: 'Weave the two passes into one document',
      howToSteps: [
        'Select Choose file(s) and add both passes, fronts as the first file and backs as the second.',
        'Set Starts with to first or second, depending on which stack should open the document.',
        'Select PDF Interleave, then download the combined file and check the page order.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Alternating pages, rebuilt order',
          body: 'Pages weave front, back, front, back, so two single-sided passes read as one complete document.',
        },
        {
          icon: 'sliders',
          title: 'You choose which stack starts',
          body: 'Starts with picks the opening page. Keep first for fronts, or switch to second when the backs lead.',
        },
        {
          icon: 'files-stack',
          title: 'Uneven stacks still finish cleanly',
          body: 'When one pass holds more pages, the extra sheets append at the end instead of dropping anything.',
        },
      ],
      faqsHeading: 'PDF Interleave FAQs',
      faqs: [
        {
          question: 'Which pass should I add first?',
          answer:
            'Add the fronts as the first file and the backs as the second, then leave Starts with on first. When the second stack should open the document instead, switch Starts with to second.',
        },
        {
          question: 'What happens when the two passes hold different page counts?',
          answer:
            'Pages alternate until the shorter pass runs out. The remaining sheets of the longer pass append at the end, so nothing is dropped.',
        },
        {
          question: 'My backs came out last-page-first. What should I do?',
          answer:
            'Reverse that pass first with Reverse PDF Page Order, then interleave the corrected copy. Each back then lands directly behind its front.',
        },
        {
          question: 'What do I get after the run?',
          answer:
            'One combined PDF in the woven order, plus a result line naming the page count from each pass. Reopen the download and flip through it before sharing.',
        },
      ],
      relatedSlugs: ['merge-pdf', 'pdf-extract-odd-even', 'pdf-reverse'],
    },
  },
};

export default editorial;

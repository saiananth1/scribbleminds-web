import { defineTool, type ToolMarketingContent } from '../../types';

export const pdfAnnotatorLimits = { bytes: 10 * 1024 * 1024, pages: 100, objects: 200 };

export default defineTool({
  slug: 'pdf-annotator',
  category: 'pdf',
  workflow: 'custom',
  copy: { en: {
    title: 'Annotate PDF',
    description: 'Add text, images and notes to a PDF. Highlight, underline, draw, redact or organize pages in your browser.',
    searchTerms: ['annotate pdf', 'highlight pdf', 'draw on pdf', 'pdf markup', 'add sticky note pdf', 'pdf shapes'],
    processingNote: 'This tool processes files on your device.',
    limitations: [
      'One unlocked PDF up to 10 MB and 100 pages, with up to 200 annotations per export.',
      'Annotations are drawn onto the page: highlights, ink, notes, and shapes travel with the exported file and survive flattening.',
      'Notes use a built-in Latin font up to 500 characters. Some characters outside Latin text and common punctuation are unavailable.',
      'The optional flatten pass reuses Flatten tool behaviour for standard form fields; signature, hidden, or appearance-less fields stay interactive.',
    ],
    instructions: ['Choose an unlocked PDF.', 'Choose a tool in Settings and click or draw on the page.', 'Drag or use the arrow keys to move an annotation, resize with the handle or the plus and minus keys, then save and download the annotated PDF.'],
    marketing: {
      subtitle: 'Highlight text, draw freehand, or add notes, arrows and shapes to a PDF.',
      features: [
        {
          icon: 'pen',
          title: 'Highlights, Ink, Notes & Shapes',
          body: 'Highlight a passage, underline a phrase or draw an arrow. Adjust the color and opacity to keep the underlying text readable.',
        },
        {
          icon: 'shield',
          title: 'Appearance That Survives Export',
          body: 'Every annotation is drawn onto the page itself, so highlights, ink, notes, and shapes look identical in any reader and stay intact through the optional flatten pass.',
        },
        {
          icon: 'devices',
          title: 'Works on Phones, Tablets & Computers',
          body: 'Tap to place a box, drag to move it, or use the arrow keys for small adjustments. The preview zooms from 50% to 500% with a fit-width control so small text stays legible.',
        },
        {
          icon: 'layers',
          title: 'Part of a Complete Document Toolkit',
          body: 'Need signatures, page numbers, or editing after reviewing? Continue directly to the sibling tools.',
          links: [
            { label: 'Sign PDF', href: '/pdf-tools/sign-pdf/' },
            { label: 'Edit PDF', href: '/pdf-tools/edit-pdf/' },
            { label: 'Flatten PDF', href: '/pdf-tools/flatten-pdf/' },
            { label: 'Redact PDF', href: '/pdf-tools/redact-pdf/' },
          ],
        },
        {
          icon: 'sliders',
          title: 'Annotation List, Preview & Checks',
          body: 'Every annotation floats over the live page preview and appears in a labelled list with select and delete controls. Empty notes, oversized files, and page-range problems are flagged before export so nothing fails silently.',
        },
        {
          icon: 'download',
          title: 'Search scanned pages',
          body: 'Find a phrase in Pages & search. For scanned English documents of up to 10 pages, choose Recognize text first.',
        },
      ],
      howToHeading: 'How to Annotate a PDF Online for Free',
      howToSteps: [
        'Choose or drag an unlocked PDF (up to 10 MB and 100 pages) into the drop zone.',
        'Choose a tool in Settings and click or draw on the page.',
        'Drag annotations to move them, pull the resize handle or use the arrow and plus/minus keys, and type your note wording.',
        'Select Save PDF, then download your annotated copy.',
      ],
      artworkVariant: 'pdf-pages',
      faqsHeading: 'Annotate PDF FAQs',
      faqs: [
        {
          question: 'Do my annotations survive flattening and other readers?',
          answer: 'Yes. Highlights, ink strokes, notes, and shapes are drawn onto the page content, so they look the same in every PDF reader and stay intact when you tick the flatten option on export.',
        },
        {
          question: 'What does the flatten option do?',
          answer: 'It reuses the Flatten tool behaviour for standard form fields, making completed entries permanent alongside your annotations. Signature, hidden, or appearance-less fields stay interactive rather than blocking your export.',
        },
        {
          question: 'Can I draw freehand on a phone or tablet?',
          answer: 'Yes. Choose Draw and sketch directly on the page preview with a finger, stylus, or mouse. Choose a preset or custom color and one of four stroke widths.',
        },
        {
          question: 'Are my files uploaded to Scribbleminds?',
          answer: 'No. Annotation happens completely inside your browser tab, so file contents never travel over the network.',
        },
        {
          question: 'Is annotating a PDF free without signing up?',
          answer: 'Yes. Guest users can annotate eligible PDFs in their browser for free with no account, watermark, or document limit.',
        },
      ],
      relatedSlugs: ['edit-pdf', 'sign-pdf', 'flatten-pdf', 'redact-pdf', 'fill-pdf-form'],
    } satisfies ToolMarketingContent,
  } },
});

import { defineTool, type ToolMarketingContent } from '../../types';

export const pdfAnnotatorLimits = { bytes: 10 * 1024 * 1024, pages: 100, objects: 200 };

export default defineTool({
  slug: 'pdf-annotator',
  category: 'pdf',
  workflow: 'custom',
  copy: { en: {
    title: 'Annotate PDF',
    description: 'Highlight PDF text regions, draw freehand strokes, add sticky notes, and place rectangles, ellipses, and arrows in your browser. Download or share the annotated copy.',
    searchTerms: ['annotate pdf', 'highlight pdf', 'draw on pdf', 'pdf markup', 'add sticky note pdf', 'pdf shapes'],
    processingNote: 'This tool processes files on your device.',
    limitations: [
      'One unlocked PDF up to 10 MB and 100 pages, with up to 200 annotations per export.',
      'Annotations are drawn onto the page: highlights, ink, notes, and shapes travel with the exported file and survive flattening.',
      'Notes use a built-in Latin font up to 500 characters. Some characters outside Latin text and common punctuation are unavailable.',
      'The optional flatten pass reuses Flatten tool behaviour for standard form fields; signature, hidden, or appearance-less fields stay interactive.',
    ],
    instructions: ['Choose an unlocked PDF.', 'Pick highlight, draw, note, rectangle, ellipse, or arrow, then work on the page preview.', 'Drag or use the arrow keys to move an annotation, resize with the handle or the plus and minus keys, then save and download the annotated PDF.'],
    marketing: {
      subtitle: 'Mark up a PDF in your browser: highlight key passages, sketch freehand feedback, stick notes to the page, and point with rectangles, ellipses, and arrows — processed on your device with zero uploads.',
      trustBullets: [
        'Browser-local annotation — working files stay off external servers',
        'Click to place, draw freehand with pointer or touch, nudge with arrow keys',
        'Free across Windows, Mac, Linux, iOS, and Android with no account',
      ],
      features: [
        {
          icon: 'pen',
          title: 'Highlights, Ink, Notes & Shapes',
          body: 'Drag-free translucent highlights over key passages, sketch freehand strokes in four colours and three widths, stick a 500-character note anywhere, or point with rectangles, ellipses, and arrows.',
        },
        {
          icon: 'shield',
          title: 'Appearance That Survives Export',
          body: 'Every annotation is drawn onto the page itself, so highlights, ink, notes, and shapes look identical in any reader and stay intact through the optional flatten pass.',
        },
        {
          icon: 'devices',
          title: 'Works on Phones, Tablets & Computers',
          body: 'Place items with a tap or click, draw with a finger or stylus, drag them into position, or operate everything from the keyboard. The preview zooms from 50% to 500% with a fit-width control so small text stays legible.',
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
          icon: 'share',
          title: 'Download or Share the Annotated PDF Privately',
          body: 'Save the annotated PDF straight to your device, or click Share privately to create an expiring link restricted to one verified recipient email address.',
          links: [{ label: 'Shared files', href: '/shared-files/' }],
        },
      ],
      howToHeading: 'How to Annotate a PDF Online for Free',
      howToSteps: [
        'Choose or drag an unlocked PDF (up to 10 MB and 100 pages) into the drop zone.',
        'Pick highlight, draw, note, rectangle, ellipse, or arrow, then work on the page preview.',
        'Drag annotations to move them, pull the resize handle or use the arrow and plus/minus keys, and type your note wording.',
        'Select Save PDF, then download your annotated copy or send it through a recipient-only private link.',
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
          answer: 'Yes. Choose Draw and sketch directly on the page preview with a finger, stylus, or mouse. Pick from four ink colours and three stroke widths before you start.',
        },
        {
          question: 'Are my files uploaded to Scribbleminds?',
          answer: 'No. Annotation happens completely inside your browser tab, so file contents never travel over the network unless you later opt to use Share privately.',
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

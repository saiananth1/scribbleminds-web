import { defineTool, type ToolMarketingContent } from '../../types';

export default defineTool({
  slug: 'pdf-to-powerpoint',
  category: 'pdf',
  workflow: 'custom',
  copy: { en: {
    title: 'Convert PDF to PowerPoint',
    description: 'Export a PDF to an editable PowerPoint deck through a disclosed server conversion with automatic cleanup.',
    searchTerms: ['pdf to powerpoint', 'pdf to pptx', 'export pdf slides', 'editable presentation'],
    processingNote: 'This tool uploads your file to Scribbleminds for conversion.',
    limitations: [
      'Choose one unlocked PDF up to 10 MB. Scanned pages need searchable text first — try Make searchable (OCR).',
      'Uploads are kept temporarily only while the job runs and are deleted automatically afterwards.',
      'Conversion runs on the server after you choose Upload and convert. Nothing leaves your device before that.',
      'Editable export rebuilds slide structure, so complex layouts, charts, and fonts may differ from the PDF.',
      'The converter is not configured on this server yet, so new jobs end with an honest unavailable message and no file.',
    ],
    instructions: ['Choose an unlocked PDF.', 'Review the upload and temporary-retention notice.', 'Select Upload and convert, then download the PowerPoint file.'],
    marketing: {
      subtitle: 'Turn a PDF back into an editable PowerPoint deck through an explicit, disclosed server conversion — free for guests, with automatic file cleanup.',
      trustBullets: [
        'Explicit upload step — selecting a file never sends bytes anywhere',
        'Temporary retention only, with automatic cleanup after every job',
        'Honest status: if conversion is unavailable, no fake file is produced',
      ],
      features: [
        {
          icon: 'file-text',
          title: 'Editable PowerPoint Output',
          body: 'Export text and shapes as editable slide elements you can revise in your destination app — not flattened pictures of slides.',
        },
        {
          icon: 'shield',
          title: 'Disclosed Uploads With Cleanup',
          body: 'The page states the upload and temporary retention before you start. Files are deleted automatically after the job finishes, fails, or expires.',
        },
        {
          icon: 'zap',
          title: 'Async Jobs Within Server Limits',
          body: 'Conversions run as accept, enqueue, and poll jobs with validation, per-address and monthly caps, and retryable recovery for interrupted runs.',
        },
        {
          icon: 'devices',
          title: 'Works on Phones and Desktops',
          body: 'Pick a file, review the notice, and poll for the result from any modern browser at any width — the workflow is fully keyboard operable.',
        },
        {
          icon: 'layers',
          title: 'Prepare the PDF First',
          body: 'Scanned pages convert best after OCR, and small files convert fastest. Continue to the sibling tools when the source needs work.',
          links: [
            { label: 'Make searchable (OCR)', href: '/pdf-tools/pdf-ocr/' },
            { label: 'Compress PDF', href: '/pdf-tools/compress-pdf/' },
            { label: 'Unlock PDF', href: '/pdf-tools/unlock-pdf/' },
          ],
        },
        {
          icon: 'share',
          title: 'Download or Share Privately',
          body: 'Save the finished PowerPoint file straight to your device, or share an eligible result through a recipient-only private link.',
          links: [{ label: 'Shared files', href: '/shared-files/' }],
        },
      ],
      howToHeading: 'How to Convert a PDF to PowerPoint',
      howToSteps: [
        'Choose or drag an unlocked PDF (up to 10 MB) into the dropzone.',
        'Read the upload and temporary-retention notice.',
        'Select Upload and convert and wait for the job to finish.',
        'Download the editable .pptx file when it is ready.',
      ],
      artworkVariant: 'convert-pdf',
      faqsHeading: 'PDF to PowerPoint FAQs',
      faqs: [
        {
          question: 'Is my PDF uploaded?',
          answer: 'Only after you explicitly select Upload and convert. Selecting or previewing a file never sends bytes to the server.',
        },
        {
          question: 'How long is my file kept?',
          answer: 'Uploads are kept temporarily while the job runs and are deleted automatically when it finishes, fails, or expires — including by a scheduled cleanup.',
        },
        {
          question: 'What if conversion is unavailable?',
          answer: 'The job ends with a clear unavailable message and no file is offered. Your upload is kept temporarily so you can retry it later without uploading again.',
        },
        {
          question: 'Can I retry an interrupted job?',
          answer: 'Yes. Jobs interrupted before finishing (for example by a server restart) keep the upload and offer Retry conversion without uploading again.',
        },
        {
          question: 'Will the deck match the PDF exactly?',
          answer: 'Editable export rebuilds structure, so complex layouts, charts, and fonts may differ. Always proofread the deck before using it.',
        },
        {
          question: 'Is PDF to PowerPoint free?',
          answer: 'Yes, guest conversion is free within per-address and monthly caps that keep the shared service sustainable.',
        },
      ],
      relatedSlugs: ['pdf-to-word', 'pdf-to-excel', 'pdf-ocr', 'compress-pdf'],
    } satisfies ToolMarketingContent,
  } },
});

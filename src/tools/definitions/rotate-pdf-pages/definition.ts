import { defineTool } from '../../types';
import { singlePdfLimits } from '../../pdf/limits';
import { copiesNote, pdfWorkspace, unlockedNote } from '../../pdf/tool-definitions';

const base = pdfWorkspace('rotate', {
  title: 'Rotate PDF Pages',
  description: 'Turn individual PDF pages or a group of pages in 90-degree steps.',
  searchTerms: ['rotate pdf', 'turn pdf upside down', 'change pdf page orientation'],
  limitations: [singlePdfLimits, unlockedNote, copiesNote, 'The output PDF can be up to 80 MB.'],
  instructions: ['Choose a PDF.', 'Select the pages to turn and rotate them left or right. Check the preview.', 'Save the rotations and download the PDF.'],
});

export default defineTool({
  ...base,
  copy: {
    en: {
      ...base.copy.en,
      marketing: {
        subtitle: 'Fix sideways or upside-down PDF pages individually or all at once in 90-degree steps with an instant visual preview—free for guests directly in your browser without installing software.',
        trustBullets: [
          'Browser-local rotation—zero bytes leave your device',
          'Turn individual pages or batches in 90° increments with live preview',
          'Works across Windows, Mac, Linux, iOS, and Android browsers',
        ],
        features: [
          {
            icon: 'rotate',
            title: 'Turn Selected Pages Left or Right',
            body: 'Pick one upside-down page, several landscape tables, or Select all, then click Rotate left (-90°) or Rotate right (+90°) repeatedly until every page sits upright.',
          },
          {
            icon: 'shield',
            title: 'Private Rotation Inside Your Browser',
            body: 'Page thumbnails and permanent PDF rotation updates happen locally in browser memory using PDF.js and pdf-lib—no external upload is required to fix orientation.',
          },
          {
            icon: 'devices',
            title: 'Fix Orientation on Any Device',
            body: 'Works across Windows, macOS, Linux, iOS, and Android in modern browsers, making it effortless to straighten scanned handouts from a phone or laptop.',
          },
          {
            icon: 'layers',
            title: 'Clear Limits & Complementary PDF Tools',
            body: 'Supports unlocked PDFs up to 20 MB and 100 pages with saved files up to 80 MB. Need to trim margins, reorder pages, or merge scans after rotating?',
            links: [
              { label: 'Crop PDF Pages', href: '/pdf-tools/crop-pdf-pages/' },
              { label: 'Reorder PDF Pages', href: '/pdf-tools/organize-pdf/' },
              { label: 'Delete PDF Pages', href: '/pdf-tools/delete-pdf-pages/' },
              { label: 'Merge PDFs', href: '/pdf-tools/merge-pdf/' },
            ],
          },
          {
            icon: 'sliders',
            title: 'Live Rotation Preview & Accessible Controls',
            body: 'Watch the preview canvas update immediately as you rotate, inspect fine print with 50%–500% zoom, and track cumulative angle badges (+90°, +180°, +270°) beside each page.',
          },
          {
            icon: 'share',
            title: 'Permanent Save & Optional Private Sharing',
            body: 'Download your straightened PDF right away, or click Share privately on eligible files up to 10 MB to send an expiring link restricted to one verified email.',
            links: [{ label: 'Shared files', href: '/shared-files/' }],
          },
        ],
        howToHeading: 'How to Rotate PDF Pages for Free',
        howToSteps: [
          'Choose or drag an unlocked PDF (up to 20 MB and 100 pages) into the blue dropzone.',
          'Select the pages that need turning—or click Select all to rotate the entire document together.',
          'Click Rotate left or Rotate right in 90-degree increments and inspect the updated orientation in the live preview.',
          'Click Save rotations, then download your rotated PDF or share it privately.',
        ],
        artworkVariant: 'pdf-pages',
        faqsHeading: 'Rotate PDF Pages FAQs',
        faqs: [
          {
            question: 'Are page rotations saved permanently in the downloaded PDF?',
            answer: 'Yes. Clicking Save rotations writes the updated page rotation angles directly into the PDF file so every PDF reader displays the pages right-side up.',
          },
          {
            question: 'Can I rotate only one page instead of the whole document?',
            answer: 'Yes. Check only the page or pages that are sideways or upside down, leave the rest unchecked, and click Rotate left or Rotate right. Each row displays its added rotation badge.',
          },
          {
            question: 'How do I rotate a page 180 degrees?',
            answer: 'Select the upside-down page and click Rotate right (or Rotate left) twice. The live preview updates after every click so you can confirm it sits upright before saving.',
          },
          {
            question: 'Does rotating a PDF upload it to a server?',
            answer: 'No. Page previews and rotation updates run completely on your device inside your browser tab, with zero file uploads during editing.',
          },
          {
            question: 'Does rotating pages change text quality or image resolution?',
            answer: 'No. Rotation updates the PDF page orientation metadata rather than re-encoding text or rasterizing embedded graphics, keeping original sharpness intact.',
          },
          {
            question: 'What if my rotated PDF has forms or digital signatures?',
            answer: 'Modifying a PDF writes a fresh copy up to 80 MB where document extras like bookmark outlines, fillable form fields, and cryptographic signatures are not guaranteed to transfer. Encrypted documents must also go through Unlock PDF first.',
          },
        ],
        relatedSlugs: ['crop-pdf-pages', 'organize-pdf', 'delete-pdf-pages', 'extract-pdf-pages', 'merge-pdf', 'pdf-viewer'],
      },
    },
  },
});

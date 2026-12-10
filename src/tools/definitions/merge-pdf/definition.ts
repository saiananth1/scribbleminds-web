import { defineTool } from '../../types';
import { mergeLimits } from '../../pdf/limits';
import { copiesNote, pdfWorkspace, unlockedNote } from '../../pdf/tool-definitions';

const base = pdfWorkspace('merge', {
  title: 'Merge PDFs',
  description: 'Combine several PDF files into one document in the order you choose.',
  searchTerms: ['combine pdf', 'join pdf files', 'concatenate documents'],
  limitations: [mergeLimits, unlockedNote, copiesNote, 'The merged PDF can be up to 80 MB.',
    'PDF files only — Word, Excel, PowerPoint, and image files are not accepted here. Convert them to PDF first with Images to PDF.'],
  instructions: ['Choose the PDFs to combine.', 'Move the files into the order you want.', 'Merge the files and download the PDF.'],
});

export default defineTool({
  ...base,
  copy: {
    en: {
      ...base.copy.en,
      marketing: {
        subtitle: 'Combine multiple PDF files into one tidy document in whatever order you choose—completely free for guests right in your browser with no desktop software to install.',
        trustBullets: [
          '100% browser-local merging—your PDFs stay on your device',
          'Combine 2 to 12 PDFs up to 50 MB and 100 pages total',
          'Works smoothly on Windows, Mac, Linux, iOS, and Android',
        ],
        features: [
          {
            icon: 'layers',
            title: 'Join Multiple PDFs Into One Sequence',
            body: 'Add between 2 and 12 unlocked PDFs to the workspace, arrange the exact document order, and export a single combined merged.pdf in seconds.',
          },
          {
            icon: 'shield',
            title: 'Private Merging Without Server Uploads',
            body: 'Merging runs entirely inside your own browser memory using local pdf-lib assembly. Confidential contracts, receipts, and application packets never leave your device.',
          },
          {
            icon: 'devices',
            title: 'Combine Files on Any Operating System',
            body: 'Merge PDFs straight from Chrome, Safari, Firefox, or Edge across desktops, laptops, tablets, and phones—no sign-up, plugin, or installer needed.',
          },
          {
            icon: 'file-text',
            title: 'Upfront Size Caps & Page Companion Tools',
            body: 'Supports individual files up to 20 MB, 50 MB total across inputs, 100 combined pages, and saved outputs up to 80 MB. Need to trim or rearrange individual pages afterward?',
            links: [
              { label: 'Reorder PDF Pages', href: '/pdf-tools/organize-pdf/' },
              { label: 'Split PDF', href: '/pdf-tools/split-pdf/' },
              { label: 'Delete PDF Pages', href: '/pdf-tools/delete-pdf-pages/' },
              { label: 'Compress PDF', href: '/pdf-tools/compress-pdf/' },
            ],
          },
          {
            icon: 'sliders',
            title: 'Keyboard & Drag-and-Drop File Ordering',
            body: 'Reorder queued PDFs effortlessly by dragging rows or pressing accessible Move up and Move down buttons, inspect each file size, or remove an entry before exporting.',
          },
          {
            icon: 'share',
            title: 'Instant Download or Recipient-Only Sharing',
            body: 'Save merged.pdf straight to your downloads folder, or click Share privately on eligible results up to 10 MB to create a verified, expiring link for one recipient email address.',
            links: [{ label: 'Shared files', href: '/shared-files/' }],
          },
        ],
        howToHeading: 'How to Merge PDFs for Free',
        howToSteps: [
          'Drag two or more unlocked PDFs onto the blue upload area, or click Choose PDFs to select up to 12 files.',
          'Check the File order list and use drag-and-drop or the Move up and Move down buttons to set the sequence.',
          'Click Merge PDFs to assemble every document locally in browser memory.',
          'Click Download PDF to save merged.pdf, or choose Share privately on eligible files up to 10 MB.',
        ],
        artworkVariant: 'pdf-pages',
        faqsHeading: 'Merge PDFs FAQs',
        faqs: [
          {
            question: 'How many PDFs can I combine at once?',
            answer: 'You can join anywhere from 2 to 12 PDF documents per run, provided each individual file stays at or below 20 MB, all selected inputs together stay within 50 MB, and the total page count does not exceed 100 pages.',
          },
          {
            question: 'Are my PDFs uploaded to a server when I merge them?',
            answer: 'No. File bytes stay on your device while pdf-lib copies pages into a single PDF inside your browser tab. An upload only happens if you later choose Share privately for a finished result.',
          },
          {
            question: 'Can I rearrange individual pages instead of whole files?',
            answer: 'This workspace sequences whole documents in the order you pick. After downloading your combined PDF, you can open it in Reorder PDF Pages to move individual pages around or Delete PDF Pages to drop extras.',
          },
          {
            question: 'Why did my PDF fail to merge?',
            answer: 'Most merge errors come from password-locked files or hitting the 100-page or 50 MB combined input ceiling. Run encrypted files through Unlock PDF first, or combine a large batch in two smaller passes.',
          },
          {
            question: 'Do bookmarks, form fields, or digital signatures stay intact?',
            answer: 'Because merging copies page contents into a fresh output document, interactive form controls, outline bookmarks, and cryptographic signatures from source files are not guaranteed to transfer.',
          },
          {
            question: 'Is Merge PDFs free without creating an account?',
            answer: 'Yes. Guests can merge PDFs for free with zero account setup or desktop installation. Signing in is optional and only needed when creating or opening private recipient-only shares.',
          },
        ],
        relatedSlugs: ['split-pdf', 'organize-pdf', 'extract-pdf-pages', 'delete-pdf-pages', 'compress-pdf', 'pdf-converter'],
      },
    },
  },
});

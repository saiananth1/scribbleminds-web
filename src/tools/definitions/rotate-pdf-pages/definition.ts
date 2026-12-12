import { defineTool } from '../../types';
import { singlePdfLimits } from '../../pdf/limits';
import { copiesNote, pdfWorkspace, unlockedNote } from '../../pdf/tool-definitions';

const base = pdfWorkspace('rotate', {
  title: 'Rotate PDF Pages',
  description: 'Turn checked PDF pages left or right in 90-degree steps and save the new orientation in the downloaded file.',
  searchTerms: ['rotate pdf pages', 'rotate one pdf page', 'fix sideways scanned pdf', 'change pdf page orientation'],
  limitations: [
    singlePdfLimits,
    unlockedNote,
    'No pages are checked when the file opens, on the public page or in the app. Check a page — or use Select all — before Rotate left or Rotate right will turn it.',
    'Each turn is added to the rotation already stored on that page, in 90° steps. A page tilted by a few degrees cannot be straightened here.',
    copiesNote,
    'The output PDF can be up to 80 MB.',
  ],
  instructions: [
    'Choose a PDF. No pages are checked at first.',
    'Check the pages to turn, then use Rotate left or Rotate right and check the preview.',
    'Select Save rotations and download the rotated PDF.',
  ],
});

export default defineTool({
  ...base,
  copy: {
    en: {
      ...base.copy.en,
      seo: {
        title: 'Rotate PDF Pages — Permanently Turn One or More Pages',
        description: 'Turn selected PDF pages 90° at a time and save the new orientation in the file. Fix one sideways scan, leave the rest alone, and download — on your device.',
        heading: 'Rotate PDF Pages',
      },
      marketing: {
        subtitle: 'Fix a sideways or upside-down page without turning the rest. Only checked pages turn — nothing is selected when the file opens.',
        trustBullets: [
          'One unlocked PDF, up to 20 MB and 100 pages',
          'Only checked pages turn, in 90° steps',
          'Save the rotation in the file, on your device',
        ],
        example: {
          title: 'Turn two pages, leave one alone',
          input: 'synthetic-scan.pdf — 3 pages\nPage 1 upright, stored rotation 0° — leave unchecked\nPage 2 sideways, stored rotation 0° — check it, Rotate right once (+90°)\nPage 3 upside down, stored rotation 90° — check it, Rotate right twice (+180°)',
          output: 'synthetic-scan-rotated.pdf — 3 pages\nPage 1 stored rotation 0° (unchanged)\nPage 2 stored rotation 90°\nPage 3 stored rotation 270° ((90 + 180) mod 360)',
          note: 'Your turn is added to the rotation already stored on the page. The badge on each row (+90°, +180°, +270°) shows the turn you added, and the preview renders the stored rotation plus your turn.',
        },
        comparison: {
          title: 'Permanent rotation or a temporary view?',
          columns: ['Result', 'Rotate PDF Pages here', 'Rotate view in a reader'],
          rows: [
            ['What changes', 'Writes a new rotation into the page and saves a new file.', 'Only changes how the page is drawn on your screen right now.'],
            ['After closing and reopening', 'The page stays turned, in every reader.', 'Usually back as it was.'],
            ['For the person you send it to', 'They see the corrected orientation.', 'They see the original sideways page.'],
            ['Use it when', 'A scan or page must arrive upright.', 'You only need to read it yourself for a moment.'],
          ],
        },
        features: [
          {
            icon: 'rotate',
            title: 'Check pages first — nothing starts selected',
            body: 'When a PDF opens, every page checkbox is unchecked on both the public page and the app workspace, and Rotate left and Rotate right stay disabled until at least one page is checked. Check one sideways page, several pages, or Select all for the whole file; the status line reports how many of the total pages are selected, and unchecked pages keep the orientation they arrived with.',
          },
          {
            icon: 'sliders',
            title: 'Turns add to the stored rotation, 90° at a time',
            body: 'Each click adds 90° clockwise (Rotate right) or subtracts it (Rotate left), wrapping at 360°, so an upside-down page needs two clicks in the same direction. The preview and thumbnails combine the rotation already stored in the file with your added turn, and a badge shows the turn you added (+90°, +180°, or +270°). Four clicks in the same direction return your added turn to 0°, so there is nothing new to save for that page.',
          },
          {
            icon: 'shield',
            title: 'The saved file changes direction, not content',
            body: 'Saving writes the new rotation into each changed page instead of re-rendering its text or images, so selectable text stays selectable. Only 90° steps are possible: a scan tilted by a few degrees stays tilted, and a wide page whose text already reads upright will have sideways text if you rotate it. Previewing, rotating, and downloading run on your device; creating a private share of the finished PDF (up to 10 MB) is the separate step that uploads it.',
            links: [
              { label: 'Unlock PDF', href: '/pdf-tools/unlock-pdf/' },
              { label: 'Crop PDF Pages', href: '/pdf-tools/crop-pdf-pages/' },
              { label: 'Reorder PDF Pages', href: '/pdf-tools/organize-pdf/' },
            ],
          },
        ],
        howToHeading: 'Rotate one page, or every page',
        howToSteps: [
          'Choose one unlocked PDF up to 20 MB and 100 pages. Every page starts unchecked — check only the pages that need turning, or select Select all.',
          'Select Rotate right or Rotate left once per quarter turn and check the preview after each click. Two clicks in the same direction turn a page 180°.',
          'Select Save rotations, then Download PDF. Reopen the downloaded file to confirm the pages stayed turned before you send it on.',
        ],
        artworkVariant: 'pdf-pages',
        faqsHeading: 'Rotate PDF Pages',
        faqs: [
          {
            question: 'Why did my rotation disappear when I reopened the PDF?',
            answer: 'You probably used your reader’s Rotate view, which only turns the page on your screen and is not saved in the file. This tool writes the new rotation into the pages and downloads a new file, so the turn is still there when anyone reopens it.',
          },
          {
            question: 'Can I rotate only one page of a landscape scan?',
            answer: 'Yes. Check only that page — pages start unchecked — then click Rotate right or Rotate left until the preview reads upright. Unchecked pages keep their stored rotation, including a wide page that was already correct.',
          },
          {
            question: 'How do I fix an upside-down page, or turn a page 180°?',
            answer: 'Check the page and click Rotate right (or Rotate left) twice. Each click is a quarter turn, the badge shows +180°, and the preview updates so you can confirm it is upright before saving.',
          },
          {
            question: 'Will this reset a rotation the file already has?',
            answer: 'No. Your turn is added to the rotation stored on the page, wrapping at 360°. A page stored at 90° that you turn 180° more ends at 270°, and the row badge shows only the turn you added.',
          },
          {
            question: 'Can it straighten a scan that is tilted by a few degrees, or resize a landscape page to portrait?',
            answer: 'No. Pages turn only in 90° steps, so a slightly skewed scan stays skewed — rescan it or deskew the image instead. Rotation also keeps the page size and turns the content with it: if a wide page’s text already reads left to right, rotating it makes the text sideways.',
          },
          {
            question: 'What limits apply, and is my PDF uploaded?',
            answer: 'Choose one unlocked PDF up to 20 MB and 100 pages; the output can be up to 80 MB. Password-protected files need Unlock PDF first, and bookmarks, form fields, and signatures may not carry over. Opening, previewing, rotating, and downloading run on your device — only creating a private share of the result (up to 10 MB) uploads the finished file.',
          },
        ],
        relatedSlugs: ['crop-pdf-pages', 'organize-pdf', 'delete-pdf-pages', 'extract-pdf-pages', 'merge-pdf', 'pdf-viewer'],
      },
    },
  },
});

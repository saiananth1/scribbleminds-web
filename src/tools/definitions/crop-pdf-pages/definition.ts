import { defineTool } from '../../types';
import { singlePdfLimits } from '../../pdf/limits';
import { copiesNote, pdfWorkspace, unlockedNote } from '../../pdf/tool-definitions';

const base = pdfWorkspace('crop', {
  title: 'Crop PDF Pages',
  description: 'Trim margins on selected PDF pages. The saved file keeps content outside the visible area.',
  searchTerms: ['crop pdf', 'crop pdf pages', 'trim pdf margins', 'change pdf crop box'],
  limitations: [singlePdfLimits, unlockedNote, 'The same percentages apply to every checked page. Unchecked pages keep their original size, and different amounts per page need separate runs.', 'The saved PDF keeps text and images outside the CropBox. Use Redact PDF to remove sensitive content.', copiesNote, 'The output PDF can be up to 80 MB.'],
  instructions: ['Choose a PDF and select the pages to crop.', 'Enter the percentage to trim from each edge and inspect the crop guide.', 'Crop the selected pages and download the PDF.'],
});

export default defineTool({
  ...base,
  copy: {
    en: {
      ...base.copy.en,
      seo: {
        title: 'Crop PDF Pages — Trim Margins on Selected Pages',
        description: 'Trim the top, bottom, or sides of selected PDF pages by percentage. See the new page area before exporting. The saved PDF keeps the hidden content.',
        heading: 'Crop PDF Pages',
      },
      marketing: {
        subtitle: 'Trim scan borders or page margins. The same percentages apply to every checked page.',
        trustBullets: [
          'One unlocked PDF, up to 20 MB and 100 pages',
          'Same percentage trim on every checked page',
          'Crop and download on your device',
        ],
        example: {
          title: 'Trim the top off one page only',
          input: 'synthetic.pdf — 2 pages, each 240 × 360 pt\nPage 1 checked · Top 20% · other edges 0%',
          output: 'synthetic-cropped.pdf\nPage 1 visible area: 240 × 288 pt (top fifth hidden)\nPage 2 visible area: 240 × 360 pt (unchanged)',
          note: 'The hidden top strip is still in the file. Resetting page 1’s CropBox to its full 240 × 360 pt MediaBox makes the hidden text visible again.',
        },
        comparison: {
          title: 'Crop or redact?',
          columns: ['Result', 'Crop PDF Pages', 'Redact PDF'],
          rows: [
            ['Visible page', 'Shrinks to the area inside the new CropBox.', 'Contains only the visible, redacted page images.'],
            ['Content outside or marked', 'Stays in the file and can return if the box is reset.', 'Marked areas are removed from the exported images.'],
            ['Use it when', 'Margins or scan borders need trimming.', 'Names, numbers, or other private content must be removed.'],
          ],
        },
        features: [
          {
            icon: 'crop',
            title: 'Percentages first, with a live guide',
            body: 'Type decimal percentages for top, right, bottom, and left, or drag the dashed box and its handles — pointer drags land on the nearest 0.1%. Arrow keys adjust a focused handle by 1% (Shift for 5%). The guide appears on a checked page with a margin above 0%, and preview zoom runs from 50% to 500%.',
          },
          {
            icon: 'layers',
            title: 'One trim for every checked page',
            body: 'The same percentages apply to each checked page, including rotated pages, where top and left follow the page as displayed. Unchecked pages keep their original size. For a different trim, crop one subset, download it, then run the tool again — further percentages apply to the smaller visible area.',
          },
          {
            icon: 'sliders',
            title: 'Margin rules before you run',
            body: 'Each margin is 0% to 95%, and top plus bottom or left plus right must stay at 95% or less, leaving at least 5% of the height and width. At least one margin must be above 0% and one page checked. A file over 20 MB, over 100 pages, or password-protected needs a smaller or unlocked copy first.',
            links: [{ label: 'Unlock PDF', href: '/pdf-tools/unlock-pdf/' }],
          },
        ],
        howToHeading: 'Trim margins on selected pages',
        howToSteps: [
          'Choose one unlocked PDF up to 20 MB and 100 pages, then check the pages you want to trim. Use Select all when every page needs the same trim.',
          'Preview a checked page and enter top, right, bottom, and left percentages, or drag the dashed guide. Opposite margins must total 95% or less.',
          'Select Crop selected pages and download the result. Open it and confirm the visible area before you share it.',
        ],
        artworkVariant: 'pdf-pages',
        faqsHeading: 'Crop PDF Pages',
        faqs: [
          {
            question: 'How are the percentages calculated?',
            answer: 'Each percentage trims from the displayed width or height of every checked page. Top and bottom must total 95% or less, as must left and right, so at least 5% of the width and height remains. Decimals such as 12.5% are accepted.',
          },
          {
            question: 'Why doesn’t the dashed crop guide appear after I type a margin?',
            answer: 'The guide appears only when the page you are viewing is checked, the margins are valid (each 0–95%, opposite sides totalling at most 95%), and at least one margin is above 0%. On this page pages start unchecked — tick the viewed page’s checkbox or click Select all. The hint under the preview names the missing condition: “Check this page to preview its crop guide.”, “Enter margins from 0 to 95%. Leave at least 5% of the width and height.”, or “Enter a margin above 0% to preview.”',
          },
          {
            question: 'Does cropping delete what is outside the frame?',
            answer: 'Cropping sets a smaller CropBox. Text and images outside it remain in the file and can reappear when the box is reset. Use Redact PDF when content must be removed, and Delete PDF Pages when whole pages should be dropped instead.',
          },
          {
            question: 'Can I crop one page differently from the others?',
            answer: 'Each run uses the same percentages on every checked page. For different amounts, run the tool separately on each subset.',
          },
          {
            question: 'Will cropping make the file much smaller?',
            answer: 'File size usually changes little because the hidden content remains in the PDF. Use Compress PDF if you need a smaller file.',
          },
          {
            question: 'What happens to a rotated page?',
            answer: 'Margins follow the page as displayed: top, right, bottom, and left mean the edges you see in the preview, and the page keeps its rotation in the output.',
          },
          {
            question: 'What file limits apply, and is my PDF uploaded?',
            answer: 'Choose one unlocked PDF up to 20 MB and 100 pages; the output can be up to 80 MB. Password-protected files need Unlock PDF first, and bookmarks, form fields, and signatures may not carry over. Previewing, cropping, and downloading run on your device. Creating a private share for a result up to 10 MB is the separate step that uploads the finished PDF.',
          },
        ],
        relatedSlugs: ['rotate-pdf-pages', 'organize-pdf', 'extract-pdf-pages', 'delete-pdf-pages', 'redact-pdf', 'compress-pdf'],
      },
    },
  },
});

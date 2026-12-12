import type { ToolCategory } from '../tools/types';

export interface GuideArticle {
  slug: string;
  eyebrow: string;
  title: string;
  summary: string;
  readTime: string;
  coverVariant: 'blue-grid' | 'pink-blue' | 'cyan-wave' | 'navy-doc' | 'tint-frame' | 'steps-block';
  relatedTools: readonly { label: string; href: string }[];
  sections: readonly {
    heading: string;
    paragraphs: readonly string[];
    bullets?: readonly string[];
  }[];
}

export const guideArticles: readonly GuideArticle[] = [
  {
    slug: 'compress-pdf-for-portal-limits',
    eyebrow: 'PDF PREPARATION',
    title: 'How to Shrink a PDF Under Portal Upload Limits',
    summary: 'Applications and visa or tax portals often cap PDF uploads at 1 MB, 2 MB, or 5 MB. Learn the right order of steps so text stays sharp.',
    readTime: '3 min read',
    coverVariant: 'blue-grid',
    relatedTools: [
      { label: 'Compress PDF', href: '/pdf-tools/compress-pdf/' },
      { label: 'Delete PDF Pages', href: '/pdf-tools/delete-pdf-pages/' },
      { label: 'PDF to JPG', href: '/pdf-tools/pdf-to-jpg/' },
      { label: 'Split PDF', href: '/pdf-tools/split-pdf/' },
    ],
    sections: [
      {
        heading: '1. Remove unnecessary pages before compressing',
        paragraphs: [
          'The fastest way to cut a PDF file size without hurting text legibility is to drop cover sheets, blank pages, or appendix sections that the portal did not ask for.',
        ],
        bullets: [
          'Use Delete PDF Pages to remove unneeded pages while preserving every remaining vector font and link.',
          'Use Split PDF or Extract PDF Pages when a portal asks for separate uploads per section.',
        ],
      },
      {
        heading: '2. Run structural PDF optimization first',
        paragraphs: [
          'Structural optimization removes unreferenced objects, enables object streams, and recompresses internal streams without rasterizing sharp text into blurry pixels.',
          'Run Compress PDF directly in your browser—your document stays on your device, and you can verify the exact output byte count right before downloading.',
        ],
      },
      {
        heading: '3. Watch out for photo-heavy scans',
        paragraphs: [
          'If your PDF consists mainly of full-page phone photos or flatbed scans, structural optimization alone may reduce size only modestly. In that case, re-scan or convert oversized photos at a sensible width before assembling them with Images to PDF.',
        ],
      },
    ],
  },
  {
    slug: 'heic-vs-jpg-vs-png-when-to-convert',
    eyebrow: 'IMAGE FORMATS',
    title: 'HEIC, PNG, WebP, or JPG: Which Format Should You Submit?',
    summary: 'Many websites reject iPhone HEIC or modern WebP uploads. Pick the right format for forms, screenshots, transparency, and photography.',
    readTime: '4 min read',
    coverVariant: 'pink-blue',
    relatedTools: [
      { label: 'HEIC to JPG', href: '/image-tools/heic-to-jpg/' },
      { label: 'PNG to JPG', href: '/image-tools/png-to-jpg/' },
      { label: 'WebP to PNG', href: '/image-tools/webp-to-png/' },
      { label: 'Compress Image', href: '/image-tools/compress-image/' },
    ],
    sections: [
      {
        heading: 'When to convert to JPG',
        paragraphs: [
          'JPG is still the most widely accepted photo format for government portals, job boards, and legacy CMS forms. Choose JPG for camera photos and ID pictures where small file size matters.',
          'Remember that JPG does not support transparency: transparent regions in PNG, WebP, or SVG files are filled with a solid white background during conversion.',
        ],
      },
      {
        heading: 'When PNG or WebP is better',
        paragraphs: [
          'Use PNG when you need crisp edges around UI text, diagrams, or logos, or when you must preserve an alpha transparency channel after removing a background.',
          'WebP and AVIF deliver smaller web payloads with transparency, though older upload forms often expect JPG or PNG.',
        ],
      },
    ],
  },
  {
    slug: 'combine-scans-and-photos-into-one-pdf',
    eyebrow: 'MOBILE & SCANNING',
    title: 'How to Turn Phone Photos and Scans Into One Clean PDF',
    summary: 'Assemble multi-page receipts, contracts, and handwritten notes into a properly ordered, correctly oriented PDF right from your phone or laptop.',
    readTime: '3 min read',
    coverVariant: 'cyan-wave',
    relatedTools: [
      { label: 'Scan to PDF', href: '/pdf-tools/scan-to-pdf/' },
      { label: 'Images to PDF', href: '/pdf-tools/images-to-pdf/' },
      { label: 'Rotate PDF Pages', href: '/pdf-tools/rotate-pdf-pages/' },
      { label: 'Organize PDF', href: '/pdf-tools/organize-pdf/' },
    ],
    sections: [
      {
        heading: 'Capture or select pages in order',
        paragraphs: [
          'With Scan to PDF, mobile browsers can open your rear camera directly to capture pages one by one, or mix fresh camera captures with existing JPEG and PNG photos.',
          'Before creating the PDF, rotate any sideways page and reorder thumbnails so page 1 appears first.',
        ],
      },
      {
        heading: 'Choose the right paper size setting',
        paragraphs: [
          'Choose A4 or US Letter when you intend to print or submit standard office paperwork. Choose Fit each image when combining receipts, screenshots, or mixed-aspect graphics without adding white margins.',
        ],
      },
    ],
  },
  {
    slug: 'resize-and-compress-images-to-exact-kb',
    eyebrow: 'PORTAL REQUIREMENTS',
    title: 'Meeting Exact Pixel Dimensions and KB Upload Ceilings',
    summary: 'Application forms frequently enforce both a maximum width/height and a strict byte limit. Here is how to hit both without guesswork.',
    readTime: '3 min read',
    coverVariant: 'tint-frame',
    relatedTools: [
      { label: 'Compress Image', href: '/image-tools/compress-image/' },
      { label: 'Resize Image', href: '/image-tools/resize-image/' },
      { label: 'Bulk Resize Images', href: '/image-tools/bulk-resize-images/' },
      { label: 'Crop Image', href: '/image-tools/crop-image/' },
    ],
    sections: [
      {
        heading: 'Step 1: Crop and resize first',
        paragraphs: [
          'A 4000 × 3000 px phone photo carries 12 million pixels. If a portal only needs 1200 px wide or a specific portrait ratio, crop with Crop Image and resize with Resize Image (or Bulk Resize Images for a batch of up to 10 photos) before compressing.',
        ],
      },
      {
        heading: 'Step 2: Compress to an exact byte ceiling',
        paragraphs: [
          'Use Compress Image and enter the exact byte limit (for example, 250000 bytes for ~250 KB). Enable Allow smaller dimensions if reducing quality alone cannot satisfy a tight byte ceiling.',
        ],
      },
    ],
  },
  {
    slug: 'protect-and-share-sensitive-pdfs-privately',
    eyebrow: 'PRIVACY & SHARING',
    title: 'Locking, Signing, and Sharing Sensitive PDFs Safely',
    summary: 'Understand when files stay strictly on your device and how recipient-only sharing restricts downloads to one verified email address.',
    readTime: '4 min read',
    coverVariant: 'navy-doc',
    relatedTools: [
      { label: 'Protect PDF', href: '/pdf-tools/protect-pdf/' },
      { label: 'Sign PDF', href: '/pdf-tools/sign-pdf/' },
      { label: 'Unlock PDF', href: '/pdf-tools/unlock-pdf/' },
      { label: 'Watermark PDF', href: '/pdf-tools/watermark-pdf/' },
    ],
    sections: [
      {
        heading: 'Local-first processing before anything leaves your browser',
        paragraphs: [
          'Every PDF and image tool on Scribbleminds runs directly in your browser using WebAssembly and local Web APIs. Adding a watermark, password-protecting with AES-256 via Protect PDF, or adding your personal signature with Sign PDF never uploads the file to a server during processing.',
        ],
      },
      {
        heading: 'Explicit recipient-only sharing after download',
        paragraphs: [
          'When you deliberately click Share privately on a finished result (or upload a file in Shared files), you enter the single recipient email address and pick an expiration window (24 hours up to 3 months).',
          'Forwarding the URL alone does not grant access: the recipient must sign in with that exact verified email, and you can revoke access immediately at any time.',
        ],
      },
    ],
  },
  {
    slug: 'convert-text-csv-and-html-to-pdf',
    eyebrow: 'DOCUMENT CONVERSIONS',
    title: 'Turning Plain Text, CSV Spreadsheets, and Saved HTML Into PDFs',
    summary: 'Create clean, searchable US Letter PDFs from UTF-8 text logs, CSV tables, and saved HTML documents directly inside your browser.',
    readTime: '3 min read',
    coverVariant: 'steps-block',
    relatedTools: [
      { label: 'PDF Converter', href: '/pdf-tools/pdf-converter/' },
      { label: 'TXT to PDF', href: '/pdf-tools/txt-to-pdf/' },
      { label: 'CSV to PDF', href: '/pdf-tools/csv-to-pdf/' },
      { label: 'HTML to PDF', href: '/pdf-tools/html-to-pdf/' },
    ],
    sections: [
      {
        heading: 'Searchable output with honest formatting notes',
        paragraphs: [
          'TXT to PDF wraps long lines cleanly and expands tabs into spaces on US Letter portrait pages. CSV to PDF parses quoted cells and draws bordered table rows (up to 12 columns and 200 rows).',
          'HTML to PDF extracts the document title and readable text while dropping external scripts, remote images, and CSS styling—making it safe and fast for archiving local HTML pages without network requests.',
        ],
      },
    ],
  },
];

export function getGuidesForTool(slug: string, category: ToolCategory): readonly GuideArticle[] {
  const direct = guideArticles.filter((g) => g.relatedTools.some((t) => t.href.includes(`/${slug}/`)));
  const rest = guideArticles.filter((g) => !direct.includes(g));
  if (category === 'image') {
    const imgPreferred = rest.sort((a, b) => Number(b.eyebrow.includes('IMAGE') || b.eyebrow.includes('PORTAL')) - Number(a.eyebrow.includes('IMAGE') || a.eyebrow.includes('PORTAL')));
    return [...direct, ...imgPreferred].slice(0, 6);
  }
  return [...direct, ...rest].slice(0, 6);
}

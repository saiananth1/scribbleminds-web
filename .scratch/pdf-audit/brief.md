# One-tool PDF audit brief

Repo: `/Users/sai/Documents/Scribbleminds` (Astro 7 + Playwright). Do not modify tracked source files.

Tool under audit: `<SLUG>` (category `pdf`).
Routes: landing `/pdf-tools/<SLUG>/`, app `/app/<SLUG>/`.

Shared corpus: `/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files`
It contains: simple-3p.pdf, mixed-sizes.pdf, rotated.pdf, images.pdf, tables.pdf,
acroform.pdf, attachment.pdf, scanned.pdf, one-page.pdf, twelve-pages.pdf,
sixty-pages.pdf, blank-mixed.pdf, corrupt.pdf, zero-byte.pdf, not-a-pdf.pdf,
protected.pdf (password-protected), quoted-multiline.csv, semicolon.csv, bom.csv,
wide-200.csv, unicode.csv, ragged.csv, empty.csv, rich.html, unicode.txt, complex.md.
Generate extra fixtures (e.g. a password-known encrypted PDF via the protect-pdf
tool, or a page with a non-zero CropBox) only when the tool needs them.

## How to run
- A shared test server is already running at `http://127.0.0.1:4361`.
  Use `E2E_BASE_URL=http://127.0.0.1:4361 npx playwright test <spec> --project=desktop-chromium`
  for existing specs, or write your own throwaway script under
  `.scratch/pdf-audit/<SLUG>/` using the repo's `playwright` package:
  `import { chromium } from 'playwright'` and `page.goto('http://127.0.0.1:4361/app/<SLUG>/')`.
- Desktop viewport 1440x1000 and mobile 390x844.

## What to test
1. `/app/<SLUG>/` with every corpus file the tool accepts. Try at least:
   simple-3p, mixed-sizes, rotated, images, tables, acroform, attachment, scanned,
   twelve-pages, corrupt, zero-byte, protected. Include multi-feature PDFs
   (images + tables together) rather than one-dimensional ones.
2. Every visible control at least once, including invalid input: empty required
   fields, out-of-range numbers, page ranges like `1-999`, `5-2`, `0`, `abc`,
   duplicates, very long text, unicode text.
3. Capture `pageerror`, console errors, and failed network requests.
4. When a download is produced, save it and verify it: re-open with pdf-lib or
   pdfjs, check page count, text, and that settings were actually applied.
5. Layout: no horizontal overflow, clipped text, overlapping controls, or
   unreachable buttons at 1440px and 390px.

## Report format
Reply with ONLY reproducible, user-facing bugs. For each: title, severity
(blocker/major/minor), exact steps, fixture used, expected vs actual, console
error text, screenshot path under `.scratch/pdf-audit/<SLUG>/`. Do not speculate
about causes in other tools. If everything passes, reply `PASS <SLUG>` plus one
line listing what you covered.

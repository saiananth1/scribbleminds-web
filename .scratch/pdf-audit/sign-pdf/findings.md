# sign-pdf audit findings

## Bug: signature date stamp uses the UTC date, not the signer's local date

- Severity: minor (wrong day on the stamped/exported signature near midnight; can matter on contracts)
- Fixture: `one-page.pdf` (any accepted PDF)
- Route: `/app/sign-pdf/` (same code on `/pdf-tools/sign-pdf/`)
- Repro script: `timezone-probe.mjs`

### Steps
1. Open the tool with the browser timezone set to `America/Los_Angeles` and the clock set to 2026-01-15 23:30 PST (UTC-8, i.e. 2026-01-16 07:30 UTC).
2. Upload `one-page.pdf`, type `Timezone Tester`, click the page, then click **Add signature to page**.
3. Read the preview label, then click **Sign PDF** and download the result.

### Expected
The stamp reads `Signed by Timezone Tester on 2026-01-15` (the signer's local calendar date).

### Actual
Both the preview and the exported PDF read `Signed by Timezone Tester on 2026-01-16` (the UTC date).
`src/tools/pdf/sign-layout.ts` builds the label from `new Date().toISOString().slice(0, 10)`.

### Console error
None.

### Evidence
- Screenshot: `shots/date-stamp-timezone-preview.png`
- Signed output: `downloads/timezone--one-page-signed.pdf`
- Result JSON: `timezone-results.json`

## Coverage (everything else passed)

- Corpus: simple-3p, mixed-sizes (portrait/A4/tall/landscape), rotated (90/180/270), images, tables, acroform, attachment, scanned, one-page, twelve-pages, sixty-pages, blank-mixed all opened, signed and exported; page count kept; signature text on the page/position clicked; download re-opened in the tool.
- Rejected with clear messages: corrupt, zero-byte, not-a-pdf, encrypted/protected; oversize (>10 MB) and 101-page files rejected before parsing.
- Typed signature, all 3 styles, all 3 colours (checked in the exported content stream/font resources), size 50/150%, date-line on/off, drawn signature (draw/clear/export as image), empty name, unicode-rejected name, accented Latin name, 80-character name.
- Multiple signatures, remove one, drag/keyboard move, page selection, zoom in/out/fit, upload again, drag-and-drop (PDF and non-PDF), Go to, Export As PNG (ZIP) and JPG, Print, Delete result, Adjust signature, Start over.
- Layout at 1440x1000 (Chromium) and 390x844 (WebKit touch) on both routes: no horizontal overflow, chip stays on the sheet, all visible controls reachable.
- Console errors / pageerrors: none. Only a normal aborted PDF.js worker fetch when navigating between fixtures.

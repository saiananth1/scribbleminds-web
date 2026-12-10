# Competitor workflow audits — 112 tools

One audit per published Scribbleminds tool (27 PDF + 85 image = 112). Each audit
compares the current Scribbleminds tool page against its competitor — Smallpdf
for PDF tools, CloudConvert for image tools — by actually uploading a sample
file, walking every control, clicking Download, and recording what happens.

Audits are evidence for later implementation. They describe workflow structure
and short UI labels only; competitor marketing copy, artwork, and assets must
not be copied into Scribbleminds. Implementation copy stays original.

## How to use these audits

1. Open `docs/research/workflow-audits/<slug>.md` for the tool you are building.
2. Follow **Intern implementation spec** in that file — it is written to be
   implemented without re-reading the competitor site.
3. Cross-check screenshots referenced in the audit (saved under
   `.scratch/workflow-audits/<slug>/` during the audit; not published).
4. If a claim in the audit says "blocked" (login wall, paywall, missing
   equivalent), treat that step as unverified, not as a requirement.

## Audit template (every file follows this structure)

- Title, slug, category, Scribbleminds public route, Scribbleminds `/app/` route,
  competitor name + URL actually used, fixture file used, access state
  (guest/logged-in/paywalled), date of audit.
- **Competitor workflow, step by step** — landing/upload screen, configure
  screen, processing state, result screen, download behaviour (filename,
  format, size prompts, ZIP vs single, Share/Print/Continue actions),
  reset/add-more/start-over behaviour, error and limit behaviour.
- **Control inventory** — every visible control: label, type, default,
  options, what happens when used, validation.
- **Our current workflow** — same steps on Scribbleminds today.
- **Gap analysis** — P0 (missing/broken), P1 (usability), P2 (polish).
- **Intern implementation spec** — exact screens/states to build or change,
  original wording suggestions, responsive + keyboard/accessibility notes,
  edge cases.
- **Acceptance checklist** — testable done criteria.
- **Evidence and blockers** — screenshot paths, download observations, anything
  that could not be verified and why.

## Tool index (112)

### PDF tools — competitor: Smallpdf (27)

- Viewing and page tools: `pdf-viewer`, `merge-pdf`, `organize-pdf`,
  `split-pdf`, `extract-pdf-pages`, `delete-pdf-pages`, `rotate-pdf-pages`,
  `crop-pdf-pages`
- Stamps, forms, redaction, signing: `number-pdf-pages`, `watermark-pdf`,
  `fill-pdf-form`, `flatten-pdf`, `redact-pdf`, `sign-pdf`
- Protection and compression: `compress-pdf`, `protect-pdf`, `unlock-pdf`
- Scan, OCR, and exports: `scan-to-pdf`, `images-to-pdf`, `pdf-to-jpg`,
  `pdf-to-png`, `extract-pdf-images`, `pdf-ocr`
- Document conversion: `pdf-converter`, `txt-to-pdf`, `csv-to-pdf`,
  `html-to-pdf`

### Image editing tools — competitor: CloudConvert (11)

`compress-image`, `resize-image`, `bulk-resize-images`, `crop-image`,
`rotate-image`, `flip-image`, `photo-editor`, `watermark-image`, `blur-faces`,
`remove-image-background`, `upscale-image`

### Image conversion pairs — competitor: CloudConvert (74)

Slug pattern is `<source>-to-<output>`; outputs are JPG, PNG, WebP, AVIF, GIF,
TIFF unless noted.

- JPG → AVIF, GIF, PNG, TIFF, WebP (5)
- PNG → AVIF, GIF, JPG, TIFF, WebP (5)
- WebP → AVIF, GIF, JPG, PNG, TIFF (5)
- AVIF → GIF, JPG, PNG, TIFF, WebP (5)
- GIF → AVIF, JPG, PNG, TIFF, WebP (5)
- TIFF → AVIF, GIF, JPG, PNG, WebP (5)
- HEIC → AVIF, GIF, JPG, PNG, TIFF, WebP (6)
- SVG → AVIF, GIF, JPG, PNG, TIFF, WebP (6)
- PSD → AVIF, GIF, JPG, PNG, TIFF, WebP (6)
- DNG → AVIF, GIF, JPG, PNG, TIFF, WebP (6)
- CR2 → JPG, PNG (2)
- BMP → AVIF, GIF, JPG, PNG, TIFF, WebP (6)
- ICO → AVIF, GIF, JPG, PNG, TIFF, WebP (6)
- TGA → AVIF, GIF, JPG, PNG, TIFF, WebP (6)

## Audit rules for agents

- Use only your assigned tool. Do not edit source code; write only your audit
  Markdown file and your screenshots folder.
- Upload a real sample file to both sites (existing repo fixtures preferred;
  generate a tiny harmless sample when a fixture for the format is missing).
- Click through every control you can reach, including Download, and record
  the resulting filename/format and any prompts. Note paywalls, login walls,
  and disabled features honestly — never invent behaviour you did not observe.
- Do not use or record any credentials. If a site requires login and no active
  session exists, audit the guest flow and mark authenticated steps blocked.
- Keep competitor text paraphrased; short control labels are fine.
- End your report with: file written, screenshots taken, competitor download
  observed (yes/no), and blockers.

# 08. PDF text editing, additions, image and shape insertion

Status: resolved
Blocked-by: none

Implemented (2026-12-11, `edit-pdf` custom tool on public + app routes): add text boxes (built-in Latin fonts, 8–72 pt), white cover boxes, PNG/JPEG images (≤5 MB), rectangles (outline/filled), and horizontal/vertical lines on any page of an unlocked PDF (≤10 MB, ≤100 pages, ≤100 items). Click/keyboard placement, drag plus arrow-key moves, handle and plus/minus resizing, live overlay preview, pdf-lib export (`-edited.pdf`). Original text is overlaid, never reflowed or deleted; covers hide visually without deleting (disclosed in UI, limitations, and FAQs — permanent removal stays with Redact PDF). `tests/edit-pdf.spec.ts` (6 tests × desktop Chromium + mobile WebKit) independently verifies exported text (pdf.js), fill/stroke paint operators, image XObjects, page counts, keyboard-only flow, 320 px reflow, invalid-input guidance, and zero non-GET network requests. `npm run check`, `npm run build`, and the surrounding PDF/image suites pass (one unrelated CR2 mobile flake, green on re-run).

Build on existing studio/preview foundations: edit existing text where the font/model safely allows (state limits honestly), add new text boxes, insert images and basic shapes (line/rect) with click/keyboard placement, move/resize, preview before download, export survives in independent reader. Where true in-place text editing is not safely possible for a font, fall back to covering + retyping with clear disclosure and tests proving exported appearance. Audits: edit-pdf, pdf-viewer. Parent: 05.

Spec: [V1 spec](../spec.md) / [processing feasibility notes](../../../docs/research/tool-processing-feasibility.md).

## Acceptance

- Guest flow on public + app routes, desktop + mobile emulation; independent artifact verification.
- Invalid/failure/retry, keyboard, 320px, and network-boundary checks pass.
- `npm run check` + `npm run build` + relevant Playwright suites pass.

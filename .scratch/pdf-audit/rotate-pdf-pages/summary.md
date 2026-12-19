# rotate-pdf-pages audit summary

Routes: `/pdf-tools/rotate-pdf-pages/` and `/app/rotate-pdf-pages/`
Server: http://127.0.0.1:4361 (shared checkout)
Viewports: desktop 1440x1000, mobile 390x844

## Verdict

No reproducible user-facing bug found. Core flow, controls, corpus handling,
downloads and layout all behaved as documented.

## Coverage

- Corpus (`.scratch/pdf-edge-corpus/files`): 12 accepted PDFs (acroform,
  attachment, blank-mixed, images, mixed-sizes, one-page, rotated, scanned,
  simple-3p, sixty-pages, tables, twelve-pages); 4 rejected inputs (corrupt,
  not-a-pdf, protected, zero-byte) each show a clear `role=alert` message and
  the tool recovers afterwards. Generated extras: 101 pages rejected, >20 MB
  rejected, exactly 100 pages accepted and saved.
- Rotations: selected-page subset, all pages, Rotate left and Rotate right,
  4x right returns to 0 (verified in output when mixed with a real turn),
  rotated.pdf stored 90/180/270 combined correctly (90+90=180, 270+90=0,
  0-90=270), page sizes unchanged.
- Downloads: every accepted corpus file saved and re-opened with pdf-lib;
  per-page `/Rotate` matched the stored angle plus the added turn for every
  page. Filename `<stem>-rotated.pdf`. Save twice accumulates correctly.
- Controls: Choose PDF picker, drag-drop (single, two-file, non-PDF), Select
  all, Clear page selection, per-page checkbox, Preview button, preview zoom
  50-500% and Fit, Close preview, Save rotations, Download PDF, Export As
  (JPG ZIP for multi-page), Print, Delete result, Upload again, app Reset,
  keyboard-only run (Space/Enter).
- Console/network: no console errors, pageerrors or failed requests in any run
  (only PDF.js "Indexing all PDF objects" warnings for the corrupt fixture).
- Layout: no horizontal overflow at 1440x1000 or 390x844 on either route,
  including long filenames and after saving results.

## Notes (not reported as bugs)

- Saving after a net 4x (0°) turn shows "Select one or more pages and choose
  Rotate left or Rotate right." The tool FAQ documents that there is nothing
  new to save in that state, and a further turn saves normally.
- A failed re-upload of an unreadable/encrypted PDF clears the previously
  loaded document (a zero-byte pick keeps it). Error is shown clearly.
- Pending turns survive unchecking a page / Clear page selection and are
  applied on save; this matches the repo's existing test expectations.

Raw logs: `log.json`, `log2.json`, `run.out`, `run2.out`.
Scripts: `audit.mjs`, `audit2.mjs`, `probe-longname.mjs`, `probe-after-4x.mjs`.

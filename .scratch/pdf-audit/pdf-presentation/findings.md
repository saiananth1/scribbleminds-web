# pdf-presentation audit findings

Routes: `/app/pdf-presentation/` and `/pdf-tools/pdf-presentation/` (same studio component).
Corpus: `.scratch/pdf-edge-corpus/files`. Viewports: 1440x1000 and 390x844.
Server: http://127.0.0.1:4361. No console errors, pageerrors or failed requests were observed anywhere.

## BUG-1: Arrow, Space, Home and End do nothing right after entering fullscreen

- **Severity:** major
- **Routes:** both (verified on `/app/pdf-presentation/` and `/pdf-tools/pdf-presentation/`)
- **Fixture:** `twelve-pages.pdf`
- **Steps:**
  1. Open `/app/pdf-presentation/` and choose `twelve-pages.pdf`.
  2. Select **Present Fullscreen** (fullscreen does start).
  3. Press ArrowRight, ArrowDown, Space, PageDown, Home or End.
- **Expected:** the stage moves between slides, as the tool's own hint says ("In fullscreen, arrow keys or Space scroll, Home and End jump").
- **Actual:** nothing moves; `stage.scrollTop` stays `0` for every key. At the moment of the click the button is focused, but the `fullscreenchange` transition resets focus to `BODY`, and the keydown listener is bound to the tool root (`#studio-pdf-presentation`), so it never receives the events. Keys start working only after the user clicks the slide area (stage gets focus): ArrowRight 900, Space 1800, ArrowLeft 900, Home 0, End 11680.
- **Console error:** none.
- **Screenshot:** `fullscreen.png`
- **Evidence:** `nav.mjs` / `nav-results.json`, `debug-keys.mjs`, `keys.mjs`, `focus-debug.mjs`, `click-stage.mjs`.

## BUG-2: Slide counter always shows the total; it never follows the current slide

- **Severity:** minor
- **Routes:** both
- **Fixture:** `twelve-pages.pdf`
- **Steps:** load the PDF, then browse with the page scroll, or enter fullscreen and jump with End / step with arrows (after focusing the stage).
- **Expected:** the counter reflects the current slide (the landing copy says "a live counter", "The counter always shows the current slide" and "track progress in the slide counter"; the how-to illustration shows "Slide 1 / 2").
- **Actual:** the counter text never changes from `12 slides`; it is written once when the file loads. It also sits outside the fullscreen element, so it is not visible at all while presenting.
- **Console error:** none.
- **Screenshot:** `sweep-twelve-pages.png`, `fullscreen.png`
- **Evidence:** `nav-results.json` (counter `12 slides` at start, after scrolling, after End/Home).

## BUG-3: A failed PDF leaves the previous deck's filename and counter over an empty stage

- **Severity:** minor
- **Routes:** both
- **Fixtures:** `simple-3p.pdf` then `corrupt.pdf` (also reproduced with a 501-page PDF, `over-limit-501.pdf`)
- **Steps:**
  1. Load `simple-3p.pdf` and wait for the 3 slides.
  2. Choose `corrupt.pdf` (or a PDF with more than 500 pages).
- **Expected:** either the previous deck stays usable, or the workspace resets to the empty state; a counter must not claim slides that are not there.
- **Actual:** the stage is emptied (0 figures, 0 canvases), but the toolbar still shows `simple-3p.pdf` and the counter still says `3 slides` (after the 501-page file: counter `12 slides`, 0 figures). The workspace stays open and the error appears only as a status line.
- **Console error:** none.
- **Screenshot:** `error-after-success.png`, `over-limit.png`
- **Evidence:** `extra.mjs` / `extra-results.json`, `final.mjs` / `final-results.json`.

## BUG-4: Landing page tells users to use Previous/Next buttons that do not exist

- **Severity:** minor
- **Route:** `/pdf-tools/pdf-presentation/`
- **Fixture:** any PDF
- **Steps:** open the landing page and read how-to step 2 ("move ... with the Right and Left arrow keys or the Previous and Next buttons"), the FAQ "What if fullscreen will not start? ... use the Previous and Next buttons instead", or the how-to illustration (it shows Previous / Next / Present Fullscreen and "Slide 1 / 2"). Then load a PDF in the tool.
- **Expected:** Previous and Next controls exist, including as the documented fallback when fullscreen is refused.
- **Actual:** the only controls are **Present Fullscreen** and **Upload again**; there is no Previous/Next anywhere, so the documented fallback path has no controls.
- **Console error:** none.
- **Screenshot:** `landing-prev-next-copy.png`

## BUG-5: Single-page PDFs are announced as "1 slides"

- **Severity:** minor
- **Routes:** both
- **Fixtures:** `one-page.pdf`, `acroform.pdf`, `attachment.pdf`, `scanned.pdf`
- **Steps:** load `one-page.pdf`.
- **Expected:** "Presenting one-page.pdf (1 slide)."
- **Actual:** "Presenting one-page.pdf (1 slides)." while the counter correctly says `1 slide`.
- **Console error:** none.
- **Screenshot:** `sweep-one-page.png`

## Coverage (no other reproducible bugs)

- Corpus on the app route: simple-3p (3), mixed-sizes (5), rotated (4), images (2), tables (2), acroform (1), attachment (1), scanned (1), one-page (1), twelve-pages (12), sixty-pages (60, virtualized to 30 rendered), blank-mixed (4) - all pages rendered with no console/page errors or failed requests; corrupt, zero-byte, not-a-pdf and protected show clear errors and no workspace; a 501-page PDF is rejected with the 500-page limit message.
- Fullscreen request, Escape exit, Home/End/arrows/Space/PageUp/PageDown (after focusing the stage), counter, and the absence of any zoom control were checked; no zoom UI exists on either route.
- Layout at 1440x1000 and 390x844: no horizontal overflow and no clipped/overlapping controls; on mobile the Present Fullscreen button is only reachable after scrolling the whole deck (5,386 px for 12 slides).
- No downloads are produced by this tool.

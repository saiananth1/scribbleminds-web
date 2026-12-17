# Tool page UI — pattern reference (based on Compress PDF)

This documents the visual identity every tool page follows. Sections may use
different elements per tool (different overviews, figures, cards, FAQs), but
the anatomy, container rules, rhythm, and component language stay identical so
all 600+ tool pages feel like one product.

Reference implementation: `src/tools/definitions/compress-pdf/landing.astro`
Shared styles: `src/styles/tool-marketing.css`
Workspace shell: `src/components/BrowserWorkflow.astro`, `src/styles/tool-workspace.css`

## 1. Page anatomy (top to bottom)

1. **Utility header** — `ToolGlyph` + `h1` tool title. No breadcrumb row.
2. **Workspace (the tool itself)** — upload state first; after a file is
   chosen the screen becomes a two-pane workspace:
   - **Left: preview.** Edge-to-edge `PreviewToolbar` (zoom controls left,
     filename centred with ellipsis + full-name tooltip, **Upload again** on
     the right). PDF/image preview below; results render **inside the right
     panel**, never at the bottom of the page.
   - **Right: panel.** Action heading, options, live estimate/status line,
     primary run button, inline errors, then the result card (Done state,
     Download split-button, Export/Print/Delete icons, "Or continue in"
     follow-ups). After a run, scroll the result into view so completion is
     unmissable, especially on mobile.
3. **Landing (marketing) stack** — one continuous single-column flow at full
   container width. Order:
   1. Overview (what the levels/modes mean)
   2. How-to (steps + screenshot)
   3. One practical example or explanation when useful
   4. Related tools (up to 5 cards)
   5. Optional feature cards for distinct benefits
   6. Optional FAQ for questions the steps do not answer
   7. Guides
4. **No "Back to tool" links, no sign-in/share UI.** The site is non-login;
   use the actual result action, such as Copy output or Download.

## 2. Container & flow rules

- Everything lives inside the standard `.container` (max 76rem); landing
  sections **respect the container width completely** — no narrow centred
  reading columns, no full-bleed bands.
- One continuous vertical flow. No two-column page splits (no
  heading-left/content-right layouts). Multi-column is allowed **only inside**
  a section for card grids, which collapse to one column on phones.
- Section rhythm comes from the shared `--section-space` gap; alternating
  tinted bands (`--canvas-softer`) may separate sections, always within the
  container and use the shared card radius.

## 3. Landing section patterns (swap content, keep the pattern)

Use Compress PDF as the visual reference. Start with the user's task and
keep each fact in one place. Avoid padding short tools to a minimum word
count. The catalog check flags pages above 900 visible words. It counts the
workspace, instructions, examples and open answers, excluding site navigation,
the footer and closed FAQ answers.

- **Overview** — a left-aligned heading and one short sentence. Add three
  cards when they help compare choices or clarify input, settings and output.
- **How-to** — tinted band; two columns on tablet/desktop: left column holds
  the `h2` + numbered steps, right column holds the screenshot. Columns are
  **vertically centred** against each other; stacked on phones. Screenshots
  sit in a **Mac window frame** (traffic lights, 12px radius, hairline border
  + bevel highlight, soft or no shadow) with no caption and no baked-in image
  borders — crop assets clean.
- **Explainer** — start with a short example or a decision that changes the
  result. Add a second section when there is a separate question to answer.
  Keep essential caveats visible, including uploads, irreversible changes
  and loss of text, transparency or animation.
- **Related tools** — use up to three relevant cards in the shared layout.
  A custom page such as Compress PDF may use up to five.
- **Features** — use only cards that add new information. Omit generic
  device, registration and workspace claims. Hide an empty section.
- **FAQ** — bordered cards with 12px gaps, not ruled lines. Each question row
  has a circular **+/− toggle**; the open card gets a primary border, tinted
  background, and a filled toggle. Hover washes the row.
- **Guides** — two cover cards (existing pattern, unchanged).

## 4. Component language

- **Corners:** use the shared tokens in `src/styles/global.css`. Standard buttons,
  fields and menu items use `--radius-control` (8px). Cards, settings groups,
  search bars and large hero buttons use `--radius-card` (12px). Hero banners
  use `--radius-hero` (16px) with a 10px inset frame. Keep joined edges flush,
  document and image canvases square, and circular badges and segmented
  controls in their existing shapes.
- **Colour:** ink headings (`--deep-blue`), body text (`--text`), primary
  (`--primary`) reserved for actions, active states, toggles and accents.
  Tinted bands use `--canvas-softer`; the screenshot panel previously used
  `#e4edff`-style fills — retired in favour of the Mac frame.
- **Type:** clamp-based fluid `h2` (`1.5–2rem`); ledes capped for readability
  but left-aligned to the container; step numbers/badges use tabular numerals.
- **States:** hover washes on cards/rows, primary borders on open/selected
  states, inline validation errors, `aria-live` status lines, visible focus
  rings. Touch targets ≥ 44px.

## 5. Assets

- Landing screenshots are fresh captures of the **current** workspace UI
  (toolbar, options, estimate, run button), cropped clean with no baked-in
  borders. Desktop asset 1500×840, mobile crop 486×305 — keep these exact
  ratios; layout tests assert them.
- Prefer inline SVG illustration components (`LevelArt`, `HowToIllustration`,
  `ToolGlyph`) over raster art.

## 6. When adding or editing a tool page

1. Follow the Compress PDF section order. Write two to four short steps
   using the actual controls. Skip optional sections that repeat the steps.
2. Keep all widths container-bound, all flows single-column, all prose
   expanded (no collapsibles except FAQ `<details>` items, first one open).
3. Strip any sign-in / share / private-link copy and UI; results end at
   the action supported by the tool.
4. Update `tests/compress-pdf-landing.spec.ts`-style layout assertions for the
   new section ids, then run the landing spec on desktop + mobile and
   `npm run check`.

For a full audit against a local production build, set `E2E_BASE_URL` to its
local URL and run `node scripts/check-tool-landings.mjs`. Set
`REPORT_WORD_COUNTS=1` to enable scripts and print the desktop counts by route.

## 7. Content that helps people finish a task

Choose sections based on what a visitor is trying to do. Keep the tool
and its short instructions at the top.

| Section | What belongs in it | Example |
| --- | --- | --- |
| Worked example | A realistic input, the chosen setting and the actual result | Resize the same photo using Fit and Exact to see how the shape changes |
| Choose a setting | The situation, the right option and the expected trade-off | Pick comma or tab based on how the destination will import the CSV |
| Read the result | What a value means and how to use it | Compare the two character counts before pasting text into a form |
| Fix a problem | A symptom people can recognise, its cause and a specific fix | Set CSV ID columns to text when a spreadsheet drops leading zeros |
| Next step | A direct link to the tool that completes a related task | Check uneven CSV row widths using CSV Validator |

Use [ToolGuideOptions.astro](../src/components/ToolGuideOptions.astro)
for small groups of decisions, common problems or next steps. Keep the
worked example in regular page content so it is available on first load.
Use an FAQ for questions the page has yet to answer.

For SEO, give each tool a clear search purpose. CSV Formatter cleans up the
layout of delimited text, CSV Cleaner can remove duplicates, and CSV
Validator checks the row structure. Write headings in the language people
use for those tasks. Verify examples against the tool, match page titles
and descriptions to the content, and link to related tasks using descriptive
link text. Google has no preferred word count. [People-first content](https://developers.google.com/search/docs/fundamentals/creating-helpful-content)
and [internal links](https://developers.google.com/search/docs/crawling-indexing/links-crawlable)
are better guides for what to publish.

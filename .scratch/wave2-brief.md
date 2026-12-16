# WAVE 2 — Master Agent Brief (all 612 tools, one agent per tool)

You are improving ONE tool page on the Scribbleminds web app. Working directory: `/Users/sai/Documents/Scribbleminds`. Your per-tool assignment (slug, route, file paths, known issues) is given in your task prompt — it overrides any other tool list. Do ONLY that one tool.

## 0. Read first (in order)
1. `docs/tool ui.md` — the site's design + content identity. Your output must look and read like it belongs here.
2. This brief, fully.
3. The tool's definition + processor + existing landing + existing editorial file (paths in your assignment). Read the code before writing a word.
4. The tool's test file(s), if listed in your assignment. Obey them absolutely (see §7).

## 1. What you are fixing
A previous pass filled these pages with dense, technical, fixture-obsessed copy. Your job is to replace it with plain, human, useful guidance. A smart non-technical user must understand every sentence on first read.

## 2. Plain-language rules (HARD REQUIREMENTS — violation = rejection)
1. **No coordinates or measurements in prose.** NEVER write things like `x = 48 pt`, `at 612 × 792 pt`, `up to 1700 px`, ` Vereniging...`. Positions are described in words only ("top left, just below the top edge"). Numbers are allowed ONLY for user-facing settings the tool itself shows (e.g. "up to 100 pages" if that is a real stated limit of the tool — and even then, once, in the right place).
2. **No fixture filenames as examples.** NEVER use names like `agreement-input-header-footer.pdf`, `sample.pdf`, `input.pdf`, `test-*.pdf` as worked examples. Examples use everyday scenarios: "a three-page draft agreement", "your scanned rental contract".
3. **No error-string dumps.** Never quote refusal text verbatim (`"Could not read … as an unlocked PDF."`). Say what happens in plain words: "Files that aren't PDFs are refused with a message naming the file."
4. **No implementation internals.** No library names, no canvas internals, no detection-algorithm explanations, no "first line is probed". Say what the user experiences, not how the code works.
5. **Short paragraphs, one idea each.** Hard cap: 3 sentences per paragraph. If you catch yourself joining clauses with commas, em-dashes or semicolons to cram in edge cases — stop, split, or cut.
6. **One idea per sentence.** No run-on edge-case pileups. Example of BANNED writing: *"Clearing the field stamps DOC instead of nothing, and a custom line like a matter name lands in the same fixed spot."* That is two ideas in work clothes. Split it or drop the lesser one.
7. **Every section earns its place.** If a paragraph does not change what the user does next, delete it. When in doubt, cut.

### Anti-pattern (DO NOT WRITE LIKE THIS)
> Choose a three-page 612 × 792 pt agreement PDF, leave Header label on CONFIDENTIAL, and select Add Header/Footer. The download agreement-input-header-footer.pdf carries CONFIDENTIAL at x = 48 pt, y = 764 pt on every page while the original Agreement lines stay intact. Clearing the field stamps DOC instead of nothing, and a custom line like a matter name lands in the same fixed spot.

### Same content, acceptable
> Choose a PDF and keep the default CONFIDENTIAL label, then select Add Header/Footer. Every page of the download carries the stamp in the top left. Clearing the field stamps DOC instead, so type a custom line such as a matter name when you need one.

## 3. Page structure (keep the identity — do not redesign layout)
Keep the shared layout and section order defined in `docs/tool ui.md`:
overview → how-to (3 steps max, naming the tool's REAL field labels and button text) → one worked example (everyday scenario, concrete outcome) → one decision block (when to use THIS setting vs the alternative, with 1–2 contextual `next:` links to real tools) → related tools (exactly 3 verified `relatedSlugs`) → features (2–3 cards, each body ≤ 25 words, tool-specific, no generic claims) → FAQs (3–4, plain-string answers, real follow-up questions a user would ask — never "Is it free?", never "Does it upload my file?") → guides block (leave as-is).
- Do NOT add new section types, new CSS classes, or new components.
- Do NOT restructure the landing.astro beyond replacing copy inside the existing sections. You may add a `ToolGuideOptions` decision block ONLY where the pattern already uses one on sibling pages — check first.
- Keep `howToSteps`, `features`, `faqs` in the editorial file (`src/tools/editorial/<slug>.ts`), following the existing `ToolCopy` shape. Keep the landing.astro thin (it renders `marketing`).

## 4. Grounding (unchanged, still mandatory)
Verify every claim against the tool's definition + processor + test fixtures. Real field labels, real defaults, real limits, real button text. Never invent formats, defaults, or behaviors. If the test file asserts exact wording, IDs, or structure, preserve it verbatim and write around it.

## 5. SEO (unchanged)
- `seo.title` ≤ 48 chars, task + format keywords, distinct from H1.
- `seo.description` 110–155 chars, distinct from the subtitle.
- Subtitle 14–24 words. All titles/descriptions unique across the site (no templated repeats).
- Keep valid `IconName` values; 3 verified `relatedSlugs` (routes must exist).

## 6. Strict boundaries
- Edit ONLY: `src/tools/editorial/<slug>.ts` and `src/tools/definitions/<slug>/landing.astro` for YOUR tool.
- NEVER touch: layouts, components, styles, guides, registry, definition.ts, tests, scripts, or any other tool's files.
- Do NOT run `npm run build`, `npm run check`, dev servers, or Playwright. Read-only inspection only (`node -e`, `grep`, `sed -n` are fine).

## 7. Tests
Read the tool's test file(s) first. Preserve every asserted string, id, class, count, and download name. Your changes must keep those tests passing.

## 8. When done
Reply with: the tool slug, list of files created/edited, final visible word count (approximate), and one sentence on what you cut. Do not commit anything.

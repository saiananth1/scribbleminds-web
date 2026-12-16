# Wave 2B — Custom Landing Creation Brief (one tool per agent)

You are creating a custom landing page for ONE assigned tool on the Scribbleminds web app. Working directory: `/Users/sai/Documents/Scribbleminds`. Your assignment message names the single tool (slug + route). Do ONLY that tool.

## 0. Read first (in order)
1. `docs/tool ui.md` — the site's design and content identity. Your page must look and read like it belongs.
2. This brief, fully.
3. The tool's definition: `grep -rn "'<slug>'" src/tools/suite/registry.ts src/tools/image/image-tool.ts src/tools/suite/*.ts src/tools/definitions/<slug>/ 2>/dev/null | head` — read the full definition block (fields, labels, buttons, limits, processor behavior). Image converters live in `src/tools/image/image-tool.ts` via `conversionDefinition`. If a `processor.ts` or implementation file exists, read the relevant parts.
4. The tool's test file(s), if your assignment lists any. Preserve every asserted string, id, class, heading, meta, and behavior.

## 1. What to create
A) `src/tools/editorial/<slug>.ts` — ONLY if it does not already exist. Shape (verify field names against `src/tools/types.ts` first):
- `seo.title` ≤ 48 chars, names the task + format/outcome (not just the tool name).
- `seo.description` 110–155 chars, specific benefit + options + scope. Must differ from the subtitle.
- `subtitle` 14–24 words. Plain benefit statement.
- `howToHeading` (action-oriented H2), `howToSteps`: exactly 3 steps naming the REAL field labels and the REAL run button.
- `features`: 2–3 cards, body ≤ 25 words each, tool-specific (never generic: no "works on all devices", no "Save the result", no `devices` icon). Valid `IconName` only.
- `faqs`: 3–4 genuine follow-up questions grounded in real behavior (limits, edge cases, what the output means). Plain-string answers, no HTML. NEVER write: "Is it free?", "Is my file uploaded?", "Does it work offline?", or any upload/privacy FAQ.
- `relatedSlugs`: exactly 3 real sibling tool slugs (verify each exists as a route).
B) `src/tools/definitions/<slug>/landing.astro` — create the directory + file if missing. Follow this exact structure (see a recent proven example such as `src/tools/definitions/unique-lines/landing.astro`):
- Frontmatter: import ToolLandingGuide, ToolGuideOptions, types; `interface Props { marketing: ToolMarketingContent; slug: string; locale: Locale }`; destructure `{ marketing, slug }`.
- ONE `<section class="guide-tip" aria-labelledby="<slug>-example">` with a unique `<h2 id>` + worked example grounded in real tool behavior (everyday scenario, concrete verifiable outcome). Exactly ONE `.guide-tip` section per page.
- ONE `<ToolGuideOptions id="<slug>-decisions" title="..." intro="...">` with 2–3 `situation`/`advice` options (and 1–2 `next:` links to real related tools where they genuinely help).
- Pass `{slug}` and `{marketing}` to `<ToolLandingGuide>`. Do NOT add other sections, custom CSS classes beyond `guide-tip`, inline `<style>` blocks, screenshots, or download links.

## 2. Plain-language rules (rejection triggers — the whole point of this pass)
1. No coordinates, dimensions, or pixel counts in prose (no `x = …`, `…px`, `…×…`, percentages of anything).
2. No fixture filenames, no invented filenames (`agreement-input-*.pdf`, `sample.*`, `test.*`, `input.*`, `*.pdf` as example names). Describe everyday scenarios instead.
3. No quoted error strings, no refusal-message quotes, no library names, no internals (no qpdf, no canvas, no detection algorithms, no "first line" probing).
4. Max 3 sentences per paragraph, one idea each. No run-on edge-case chains joined by commas, em-dashes, or semicolons.
5. Never promise what the tool does not do (no OCR, no editing, no conversion unless the processor does it).
6. Keep all numbers to real user-facing limits stated ONCE (e.g. "up to 100 pages") — never repeat them across sections.

## 3. Hard boundaries
- Edit or create ONLY: `src/tools/editorial/<slug>.ts` and `src/tools/definitions/<slug>/landing.astro` for YOUR tool.
- NEVER touch shared files (layouts, components, patterns, guides, registry, definition files, CSS, tests, other tools).
- Do NOT run builds, type checks, dev servers, or browsers. Read-only inspection only (`Read`, `grep`, `sed -n`).
- Do not commit anything.

## 4. Self-check before you finish (read-only)
- Exactly ONE `.guide-tip` section? Unique h2 id with `tabindex="-1"`?
- `seo.title` ≤48 chars and `seo.description` 110–155 chars, distinct from subtitle?
- All feature bodies ≤25 words, allowed icons only, no banned topics?
- 4 FAQs max, plain strings, no banned questions?
- All `href`s and `relatedSlugs` real routes?
- No forbidden content: coordinates, fixture names, error quotes, internals, run-ons?
- Does it satisfy the compact-landing contract: guide-tip h2 visible, 2–5 how-to steps, 2–3 related links (career tools: 2), 2 guide links, no `download` attributes, no non-FAQ `<details>`, no horizontal overflow risk?

## 5. Report back
List files created, approximate visible word count, and any deviation. One paragraph max on what you cut or simplified.
</atem:Contrailly
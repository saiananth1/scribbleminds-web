# Wave 3 — Bespoke Pilot (one tool per agent, 3 tools total)

You are redesigning ONE assigned tool's landing page to be fully bespoke. Working directory: `/Users/sai/Documents/Scribbleminds`. Your assignment names the single tool. Do ONLY that tool. The other two pilot pages are being redesigned by other agents — yours must not resemble them. There is no target layout. Invent the composition that fits THIS tool.

## 0. Read first (in order)
1. `docs/tool ui.md` — the visual language (type, color, buttons, density). Speak the language; do not repeat the sentences. Keep every existing design token — no new fonts, no new palette.
2. The tool's definition, processor, and workspace component. Know exactly what the tool does, its real field labels, real buttons, real limits, real outputs.
3. The tool's current `src/tools/editorial/<slug>.ts` and `src/tools/definitions/<slug>/landing.astro`. Keep every fact; you may rewrite any sentence.
4. The tool's spec file(s): `ls tests/*<slug>*.spec.ts`. Read every assertion. These tests will be updated by you to the new layout (see §3).

## 1. Design mandate
- Compose the page for THIS tool's job. A generator page should feel generative (show outputs). A calculator page should feel calculational (show worked arithmetic). A media page should feel tangible (before/after, play, listen). A validator should feel forensic (pass/fail anatomy). A converter should feel comparative (format tradeoffs). Pick the composition the tool earns.
- You may reorder, replace, add, or omit any marketing section. You may introduce new section treatments: comparison tables, output galleries, anatomy breakdowns, code windows, decision flows, stat bands, step flows. Prefer composing from existing components (`ToolLandingGuide`, `ToolGuideOptions`, `Icon`, `ToolGlyph`); add scoped one-off styling only inside your landing file. New *reusable* components are allowed only if a second tool could genuinely reuse them — name it.
- Every section must earn its place from real tool behavior. No decorative sections. No generic claims inherited from nowhere ("works on all devices", "save the result").
- Plain-language rules still hold: no coordinates/dimensions in prose, no fixture filenames, no quoted error strings, no library internals, max 3 sentences per paragraph, state each real limit once, never promise what the tool does not do.

## 2. Hard boundaries
- Edit or create ONLY: `src/tools/editorial/<slug>.ts`, `src/tools/definitions/<slug>/landing.astro`, and `tests/*<slug>*.spec.ts` for YOUR tool.
- NEVER touch shared files (layouts, patterns, registry, definition/processor/workspace files, CSS, other tools) except: you may ADD a new reusable component file under `src/components/` if §1's reuse test is met.
- Do NOT run builds, type checks, dev servers, or browsers. Read-only inspection plus your file writes. Do not commit anything.

## 3. Spec update (mandatory)
- Update your tool's spec file(s) to the new layout: structure assertions change to match your composition; every behavioral assertion (real labels, buttons, outputs, limits, metadata) is preserved and must still pass. If an assertion contradicts real tool behavior you verified in the processor, fix the test and say so explicitly.
- After your edits, the spec must describe the page as built — no aspirational assertions.

## 4. Report back
- Composition chosen and why it fits THIS tool (2–3 sentences).
- Files created/modified, approximate visible word count.
- Every spec assertion changed and why. One paragraph max on what you cut.

# Tool catalog search: keywords, synonyms, and rollout

How category search, homepage search, and `/app/` find tools today, what is missing, and the per-tool work list in **`docs/research/tool-search-keywords-612.csv`**.

## Current behavior

| Surface | Matcher | Indexed fields |
|--------|---------|----------------|
| Category pages (`/pdf-tools/`, …) | `ToolFilter` | Tool card **visible text** + `data-keywords` = `description` + `searchTerms` |
| `/app/` | `ToolFilter` | Same + **category title** + `searchTerms` again in `data-keywords` |
| Homepage | Inline script | `title`, `description`, `searchTerms` (joined), **category title** |

Rules today:

- Query is split on **word tokens** (`[\p{L}\p{N}]+`); every token must appear in the normalized haystack (**AND**, not OR).
- No **synonym expansion**, no **stemming**, no **typo tolerance**.
- `searchTerms` lives on each tool’s `copy.en` in `definition.ts` or `registry.ts`.
- **`makeJellyTool`** auto-fills only **two** terms: slug with spaces + lowercased title (~220 tools).

Gaps:

1. **~87 tools** parse with **zero** explicit `searchTerms` (rely on title/description in the card only).
2. **All 612** are below the **8+ term** target for useful task-style search.
3. **Editorial** copy (FAQs, worked examples) is **not** in the search blob.
4. **Slug tokens** (`merge-pdf` → `merge`, `pdf`) are not systematically added except for jelly defaults.
5. **Same AND logic** punishes natural queries (`merge pdf` works only if both tokens appear somewhere in the blob).

## Target architecture (implement once, use everywhere)

### 1. Shared search blob per tool

Add `src/tools/search/build-tool-search-blob.ts` (name flexible) used by:

- `[category]/index.astro` → `data-keywords` / `data-search-blob`
- `app.astro`
- `index.astro` search JSON

**Inputs to merge (deduped, lowercased, NFKD):**

| Source | Examples |
|--------|----------|
| `slug` | `merge-pdf`, `merge pdf` |
| `copy.en.title`, `action`, `description` | Card copy |
| `copy.en.searchTerms` | Curated phrases (primary editorial surface) |
| **`copy.en.searchAliases`** (new, optional) | Synonyms only for search, not UI |
| Category | `PDF tools`, `pdf` |
| Editorial | FAQ questions, “when to use” phrases (optional pass) |
| Field labels / choice labels | `Compression strength`, `Basic`, `Moderate` (browser tools) |
| **Global synonym map** | `merge` → `combine`, `join`, … |

Keep **SEO `searchTerms`** and **internal `searchAliases`** separate if you want clean metadata; or overload `searchTerms` with synonyms until the field is split.

### 2. Global synonym maps (category + task)

Add `src/tools/search/synonym-maps.ts` with small, reviewed tables:

- **`pdf`**: portable document, acrobat, adobe, page, pages, document, scan, upload limit, …
- **`image`**: photo, picture, pic, resize, shrink, compress, convert, format extensions (`jpg`/`jpeg`, `heic`, `webp`, …)
- **`merge` / `split` / `compress` / `convert` / `sign` / `rotate` / `crop`**: verb families used across tools
- **`developer` / `data` / `text`**: json, csv, excel, regex, encode, decode, …

Apply maps when **building** the blob (expand tokens), not at runtime string replace on every keystroke, so behavior is testable.

### 3. Smarter matching (phase 2)

After blobs are rich:

- Prefer **OR across synonym groups** and **AND across distinct user intent tokens**, or
- Score matches (title hit > term hit > alias hit) and sort results on homepage.

Start with **expanded blob + AND**; it fixes most “synonym” misses with less risk.

### 4. Tests

- `tests/tool-search-keywords.spec.ts`: matrix `[query, expectedSlug]` for P0 tools and one tool per category.
- CI gate: `node scripts/audit-tool-search-keywords.mjs` → fail if P0 tool `SearchTermCount` &lt; 8 after rollout.

## Per-tool work (the CSV)

Regenerate anytime:

```bash
node scripts/audit-tool-search-keywords.mjs
```

Output: **`docs/research/tool-search-keywords-612.csv`** (612 rows).

| Column | Meaning |
|--------|---------|
| **Slug / Title / Category / Workflow** | Catalog identity |
| **SearchTermCount** | Explicit `searchTerms` today |
| **Priority** | `P0_flagship`, `P1_thin`, `P2_expand`, `P3_polish` |
| **HasEditorial** | `src/tools/editorial/<slug>.ts` exists → mine for phrases |
| **CurrentSearchTerms** | What is in code now |
| **ProposedTermSeeds** | Auto-suggested seeds (not final copy) |
| **SynonymBuckets** | Which global maps apply |
| **RecommendedActions** | Checklist for that tool |

### RecommendedActions legend

| Action | What to do |
|--------|------------|
| `ADD_SEARCH_TERMS_FROM_SCRATCH` | Add 8–15 phrases in `searchTerms` (and aliases when field exists) |
| `EXPAND_SEARCH_TERMS_TO_8_PLUS` | Keep existing terms; add task + synonym phrases |
| `REPLACE_AUTO_JELLY_TERMS_WITH_RESEARCHED_SET` | Jelly tool: replace 2 auto terms with a real list in registry or extract to `definition.ts` |
| `ADD_DIRECTION_AND_FORMAT_ALIASES` | For `*-to-*`: both directions, extensions (`xlsx`, `docx`, `pptx`, `heic`, …) |
| `MAP_PDF_TASK_SYNONYMS` / `MAP_IMAGE_TASK_SYNONYMS` | Apply category map + tool-specific verbs |
| `MINE_EDITORIAL_AND_FAQS_FOR_PHRASES` | Pull user questions from editorial FAQs into `searchTerms` |
| `ADD_VERB_PHRASES_USERS_TYPE` | “how do I …”, “reduce file size”, “combine files”, etc. |
| `WIRE_INTO_SHARED_SEARCH_BLOB` | Ensure new builder feeds category + app + home |
| `INCLUDE_ACTION_AND_LIMITS_LABELS` | Add button label + limit strings for browser/custom tools |

### Priority waves (suggested)

1. **P0 (8 tools)** — compress/merge/split/converter, compress-image, resize-image, json-formatter, word-count: **manual** synonym sets + tests first.
2. **P1 (~307)** — zero or jelly-only terms: batch by category (PDF → image → data → …).
3. **P2** — has some terms but &lt; 8: expand from CSV seeds + editorial.
4. **P3** — polish aliases and cross-language tokens if needed later.

## What “good” looks like per tool

Aim for **8–15 search lines** per tool, mixing:

1. **Official name** — `Compress PDF`
2. **Slug-style** — `compress pdf`, `compress-pdf`
3. **Task verbs** — `shrink pdf`, `reduce pdf size`, `optimize pdf`
4. **Synonyms** — `combine pdfs`, `join pdf files` (merge)
5. **Format / product words** — `xlsx`, `powerpoint`, `iphone heic`
6. **Failure / intent** — `pdf too large upload`, `password protected pdf` (point to unlock)
7. **Not** duplicate full meta descriptions (low signal for token AND)

**Do not** stuff unrelated competitor brand names unless product explicitly wants navigational queries.

## Homepage + category consistency

After the shared blob exists:

1. Replace ad-hoc `data-keywords` construction in `[category]/index.astro` and `app.astro`.
2. Replace `searchIndex` mapping in `index.astro` with the same builder.
3. Optionally expose suggested queries in empty state (“Try: merge pdf, shrink pdf”).

## Related files

| File | Role |
|------|------|
| `src/components/ToolFilter.astro` | Client filter |
| `src/tools/types.ts` | `searchTerms` on `ToolCopy` |
| `src/tools/suite/registry.ts` | Workbench + jelly definitions |
| `src/tools/definitions/*/definition.ts` | Browser/custom tools |
| `scripts/audit-tool-search-keywords.mjs` | CSV audit |
| `docs/research/tool-search-keywords-612.csv` | Per-tool checklist |

## Next implementation PR (suggested scope)

1. Add `buildToolSearchBlob(tool, locale)` + PDF/image global maps.
2. Wire category + app pages to the blob.
3. Fill **P0** `searchTerms` manually; add Playwright search tests.
4. Run audit script; track `underMin` count down batch by batch.

No commit is required for the audit CSV until you want it in git; regenerate after each wave.
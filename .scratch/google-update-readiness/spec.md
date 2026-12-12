# Google Update Readiness and Content Quality

Status: ready-for-agent

## Problem Statement

As a site publishing 600 tool pages, we are exposed to the exact patterns Google's recent spam and core updates penalise: hundreds of pages sharing one generated marketing skeleton (scaled content abuse risk), a homepage that renders the entire catalog (performance and crawl waste), and thin or duplicated guidance that core updates re-rank downward. We also have no documented routine for identifying whether a traffic movement came from a core update, a spam update, a manual action, or our own deploy — so we either over-react or miss real violations. We need to document Google's update landscape once, adopt explicit content principles derived from it, de-templatise tool pages so each earns its indexing, restructure the homepage around featured tools and fast search, and operate a monthly monitoring routine tied to the official dashboard.

## Solution

Publish a living Google-updates document covering update types, the confirmed 2022–2026 rollout history, every spam policy, demotion mechanics, and a per-rollout log with our observations. Adopt written content principles (real function on every indexed page, tool-specific facts from actual limits/fields/examples, varied page structures, honest capability copy, noindex for app/share surfaces, performance budgets) and reference them from the main docs. Then improve the site in layers: de-templatise page content systematically (varied compositions per family, tool-specific facts injected from each tool's real configuration, bespoke content for high-traffic tools), restructure the homepage to featured tools plus a fast indexed search, add a duplication guard to the test suite so templated regressions fail CI, and run a monthly Search Console routine after every confirmed rollout.

## User Stories

1. As a site owner, I want one living document of Google core/spam/Search updates with dates and durations, so that the team can tell what actually shipped.
2. As a site owner, I want each update classified (core, spam, manual action, Discover, other), so that traffic changes get the right response.
3. As an editor, I want the spam policies explained in plain language with examples, so that reviewers can spot violations before publishing.
4. As an editor, I want a monthly monitoring routine (dashboard check, 7-day wait after rollout, week-over-week Search Console comparison), so that reactions are evidence-based instead of panicked.
5. As an editor, I want a rollout log recording our observation and action per update, so that uneventful updates also become evidence.
6. As a visitor on the homepage, I want a search-first hero with popular tool shortcuts, so that I can start a job in seconds without scrolling a catalog.
7. As a visitor, I want a curated featured-tools set on the homepage instead of all 600 tools, so that the page loads fast and choices are legible.
8. As a visitor, I want category counts and a clear PDF/Image-first hierarchy, so that I can pick the right section immediately.
9. As a visitor, I want search to show suggestions as I type with icons and a highlighted top result, so that I do not need the exact tool name.
10. As a visitor, I want search to work the same from the homepage field and the header quick-search shortcut, so that there is one mental model.
11. As a visitor without JavaScript, I want category navigation and search guidance still usable, so that the landing page is not a dead end.
12. As a visitor on a slow phone, I want the homepage to render quickly with lazy below-fold media and no layout shift, so that I can start before the page finishes loading.
13. As a tool user, I want each tool page's guidance to reflect that tool's real formats, limits, defaults, and edge cases, so that I can trust it before uploading.
14. As a tool user, I want a concrete worked example per tool page (sample input kind, expected output kind, size/page consequence), so that I know what success looks like.
15. As a tool user, I want different page compositions across tools (some comparison tables, some before/after, some checklists, some gallery-led), so that pages feel written for their job rather than stamped out.
16. As a tool user, I want FAQs that answer that tool's real failure modes (unsupported variants, transparency/animation consequences, caps), not generic filler, so that recovery is obvious.
17. As a search visitor landing deep on a tool page, I want eligibility-critical facts (free, browser-local, no sign-up, output limits) visible without scrolling, so that I can decide immediately.
18. As an applicant, I want portal-relevant guidance (target sizes, accepted formats) woven into the tools I actually need, so that the page solves my submission problem.
19. As a site editor, I want a duplication guard in tests that fails when feature headings or FAQ answers repeat across too many pages, so templated regressions are caught in CI.
20. As a site editor, I want a guard that every indexed page contains at least one tool-specific fact no other page shares, so scaled-content patterns cannot creep back.
21. As a site editor, I want app and shared-file pages verifiably excluded from indexing, so private/task surfaces never dilute the public catalog.
22. As a site editor, I want internal links from guides and category pages only to working public tools, so link equity flows to real destinations.
23. As a site editor, I want canonicals, titles, descriptions, and structured data unique per indexed tool, so search results describe the right job.
24. As an accessibility user, I want search results announced politely with counts, focus returned sensibly after filtering, and menus keyboard-operable, so that discovery works without a pointer.
25. As a mobile user, I want featured tools, categories, and search usable one-handed at 320px with 44px targets, so that the homepage works on small phones.
26. As an operator, I want the monthly routine written as a checklist with owners and timing relative to rollout completion, so that it actually happens.
27. As an operator, I want a documented response playbook distinguishing core (wait + improve), spam (audit policies + fix), manual action (fix + reconsideration), and non-Google causes (deploy/outage/tracking), so that the first reaction is diagnosis, not edits.
28. As an operator, I want post-launch Search Console baselines by page type recorded, so that future comparisons segment PDF/image/workbench/guides correctly.
29. As a future editor, I want the principles linked from the main project docs and design system, so new pages are reviewed against them at creation time.
30. As a reviewer, I want every de-templated page to keep honest capability copy (unsupported formats named, limits stated, no fake settings), so that quality work never reintroduces misleading functionality.
31. As a site owner, I want performance budgets for the homepage (HTML size, eager media count, interaction readiness) enforced in tests, so catalog growth cannot silently slow the front door.

## Implementation Decisions

### Documentation first

- Create a living Google-updates research document: update taxonomy, confirmed rollout history table (2022–2026 from the official dashboard), each spam policy in plain language, demotion/manual-action mechanics, a monthly response routine, a Scribbleminds risk assessment, and an append-only rollout log.
- Add a short principles section to the project README and a paragraph to the design system overview stating that indexed pages must earn indexing through real function plus tool-specific content; link the living document from both, and from the processing-feasibility research note where catalog scope is discussed.
- Treat the living document as the single source for update facts; other docs link to it instead of restating policy details that will drift.

### Content principles (binding for new/changed pages)

- Every indexable page runs a real tool and states its real inputs, outputs, defaults, limits, and failure modes before the user runs anything.
- Marketing/guidance copy is built from the tool's own configuration and verified behaviour (fields, formats, caps, examples), never from generic filler about browsers or privacy alone.
- Page composition varies by tool family and job: feature counts, section order, table/checklist/gallery/sample elements, how-to step counts, and FAQ sets differ measurably between tools.
- Explain unsupported variants, missing providers, and lossy output on the page. Keep provider-dependent tools available for direct visits while excluding them from indexing until a provider is configured.
- App pages and private sharing surfaces stay noindex and out of public navigation; public catalog pages are the only indexable tool surfaces.
- Use tool-specific titles, H1s, and descriptions. Keep FAQ markup tied to visible answers, and use `WebApplication` for available tools. Google's FAQ rich result ended in 2026. Software-app rich results require reviews or ratings that actually exist. See the [Search appearance guidance](../../docs/research/google-updates.md#search-appearance-and-tool-pages).
- Performance is a content decision: indexable landing surfaces stay small (featured subsets, lazy below-fold media, reserved icon space); full-catalog browsing lives on category and app pages.

### De-templatisation layers

- Layer 1 (systemic, all pages): replace the single shared marketing fallback with family-based composition variants (different section sets/orders per category and job type), tool-specific facts injected from each tool's definition (formats, limits, defaults, fields), 3- or 5-step how-tos where natural, and FAQ sets drawn from each tool's real failure modes.
- Layer 2 (related-tools truthfulness): related-tool rails derive from actual workflows (same input/output family, next-step pairs) rather than fixed category lists, and never link dead or merely same-template pages.
- Layer 3 (bespoke, high-traffic first): hand-written features, examples, before/after or sample-output media, and FAQs for the most-used tools, prioritised by search demand and audit evidence; conversion-pair families keep their existing per-pair specificity and gain structural variety.
- Layer 4 (guardrails): a build/test-time duplication audit over prerendered pages that fails when (a) any feature heading or FAQ answer repeats beyond a small threshold, (b) a page lacks a tool-specific fact, or (c) homepage HTML/eager-media budgets are exceeded. Thresholds are tuned to today's bespoke pages so the guard is green at introduction, then tightened.

### Homepage restructure

- Hero becomes search-first: benefit headline, one-line privacy/scope proof, the catalog search field with popular-tool suggestion chips, and one primary CTA into the app workspace. Trust strip states the verifiable facts (tool count by headline families, browser-local processing, free for guests, no sign-up) with no inflated claims.
- Homepage body shows featured tools (curated, server-rendered, small set) and category directories grouped as PDF/Image first, remaining categories second, each with live tool counts. The full 600-tool grid leaves the homepage entirely.
- Search becomes a single system shared with the header quick-search: debounced client-side suggestions over a compact index (title, synonyms, category), keyboard navigation with Enter opening the top match, polite result-count announcements, and helpful no-results suggestions. Results render a capped count instead of filtering hundreds of DOM cards.
- No-JS experience: categories and featured tools render server-side above any script-dependent enhancement; search form degrades to category navigation guidance rather than a hidden dead control.
- Below-fold sections follow the directory pattern: featured tools, grouped categories, guides strip linking working tools, FAQ (free? uploads? phones?), and a closing CTA band — all square, 44px targets, existing tokens.

### Measurement and monthly routine

- Record Search Console baselines by page type at launch; after each confirmed rollout, wait for completion + 7 days, compare week-over-week per segment, check the Manual Actions report, classify (core/spam/manual/non-Google), and append the outcome to the living document's rollout log.
- Playbook rules are binding: no knee-jerk edits to ranking pages during rollout; fix site-wide patterns only; manual actions get fix + reconsideration; spam-policy fixes expect recovery at a future update, not instantly.
- Re-audit duplication metrics monthly (guard output) and after any bulk catalog change; new tools must pass the guard before publishing.

## Testing Decisions

- Good tests assert externally visible outcomes on rendered pages and downloaded artifacts, not internal composition code. The duplication guard asserts over built HTML (headings/FAQ text/fact uniqueness/budgets), which is the same seam search engines see.
- One primary seam: the public website as a guest — homepage, category, guide, and tool pages in desktop Chromium and mobile WebKit — following existing catalog/UI/SEO Playwright suites as prior art. The duplication audit runs over the production build output in the same spirit as the existing route/metadata catalog check.
- Homepage tests: featured-only rendering (tool-card count bounded), search suggestions appear while typing, Enter opens the top match, no-results shows suggestions, header quick-search and homepage search agree, keyboard flow with announced counts, 320px reflow, and HTML/eager-image budgets enforced.
- De-templatisation tests: sampled pages across families assert distinct compositions (section sets differ), tool-specific facts present (real limit/format/example strings from definitions), FAQ uniqueness thresholds, related links resolve to working public tools, and app/share surfaces remain noindex and unlinked from public navigation.
- Regression suites for tool workflows keep passing unchanged (content work must not alter processing behaviour), plus the private-sharing suite for index-boundary checks.
- Prior art: existing catalog route/metadata check over the production build (all public + app routes), UI layout suite (search/filter, 320px, dropdowns), guide-link assertions, and artifact-verifying tool suites. Extend those rather than introducing a parallel harness.

## Out of Scope

- Chasing specific rankings, buying links, or any tactic aimed at manipulating results rather than helping users.
- Rewriting tool engines or adding new tools (this spec is content, structure, performance, and process; new capability work ships under its own specs).
- Localisation launches beyond keeping strings locale-ready as today.
- Ads, subscriptions, or conversion-rate experimentation beyond the homepage CTA clarity described here.
- Guaranteeing recovery timelines after past violations; the routine documents evidence and waits for re-evaluation.
- Scraping SERPs or competitor pages at scale for monitoring (use Search Console and the official dashboard).

## Further Notes

- Evidence base: 112 competitor workflow audits (Smallpdf/CloudConvert patterns), the production catalog duplication measurement (about 490 of 600 pages sharing identical feature headings before this spec), and Google's published core/spam documentation and status dashboard history.
- The homepage payment/traffic goal is served indirectly: a fast, credible front door plus de-templated tool pages improve both user task completion and search eligibility; revenue mechanisms themselves remain deferred per the V1 spec.
- Suggested ticket split when broken down: (1) living Google-updates document + principles links, (2) homepage featured/search restructure, (3) systemic de-templatisation layers 1–2, (4) bespoke batch for high-traffic tools, (5) duplication/perf guardrails + monthly routine checklist. (1) and the guardrails design can start immediately and independently of (2)–(4).
- Physical-device and Search Console observations require production access and real time; until then the routine records "no production data yet" honestly instead of inventing baselines.

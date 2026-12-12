# Google Search updates: types, history, penalties, and our response routine

Living document. Update it after every confirmed rollout on the
[Google Search Status Dashboard](https://status.search.google.com/products/rGHU1u87FJnkP6W2GwMi/history).
Companion spec: [Google update readiness improvements](../../.scratch/google-update-readiness/spec.md).
Sources are Google's own Search Central documentation unless noted.

## How to read Google's announcements

- The **Search Status Dashboard** is the only authoritative list of confirmed
  ranking incidents. Each entry has a start date, duration, and status
  (rollout, ongoing, completed). Third-party "update tracker" sites often
  invent names/dates — always confirm against the dashboard.
- Google announces core updates in advance or at rollout start; spam updates
  are usually announced as they begin. Rollout durations vary from under a day
  (spam) to 2–6 weeks (core).
- Always wait until a rollout **finishes**, then wait **one more week** before
  analysing Search Console week-over-week. Reacting mid-rollout causes most
  false alarms.

## Update types

### Core updates

Broad changes to ranking systems, several times a year. They do not target
specific sites or pages; they re-assess relative helpfulness across the whole
web. A ranking drop during a core update is **not a penalty** — other pages
simply became stronger answers. Recovery is not a fix-and-appeal process:
improve content genuinely and wait for the systems to re-evaluate, often at
the next core update (months), though smaller unannounced core tweaks happen
continuously. [How core updates work](https://developers.google.com/search/docs/ranking/core-updates).

### Spam updates

Improvements to systems that enforce the [spam policies](https://developers.google.com/search/docs/essentials/spam-policies).
They target abusive techniques, usually complete in hours to a few days, and
can demote or remove violating pages. Fixing the violation plus a future
spam/core re-evaluation restores rankings; there is no reconsideration form
for algorithmic actions.

### Manual actions (separate from updates)

A human reviewer finds a policy violation. Google notifies Search Console
(Manual Actions report + message centre). The only recovery is: fix it,
document the fix, submit a reconsideration request. Manual actions are
distinct from algorithmic demotions, which come silently with updates.

### Other targeted system updates

- **Discover updates** — changes to how Google surfaces content in Discover.
- **Link spam updates** — SpamBrain link-quality improvements (Dec 2022 was
  the last separately-named one; link spam is now mostly handled inside spam
  updates).
- **Helpful content system** — since March 2024 this is part of core ranking,
  no longer a separate update; its signals reward people-first content and
  the absence of content made primarily for search engines.
- **Reviews / product reviews systems** — folded into core; review pages must
  reflect genuine first-hand evaluation.

## Confirmed rollout history (dashboard)

| Period | Core updates | Spam updates | Other |
| --- | --- | --- | --- |
| 2022 | Mar, May, Jul (rollout), Sep, Dec (broad) | Oct | Aug + Dec helpful content; Sep product reviews; Dec link spam; Feb page experience (desktop) |
| 2023 | Mar, Aug, Oct, Nov | Oct | Sep helpful; Nov reviews; ongoing ranking issue Aug |
| 2024 | Mar (45 days), Aug, Nov, Dec | Mar, Jun, Dec | **March 2024: new spam policies** (scaled content, site reputation, expired domain) |
| 2025 | Mar, Jun, Dec | Aug (26 days — longest spam rollout) | — |
| 2026 | Mar, May, Nov, Dec (announced 24 Nov) | Mar, Jun, Aug, Sep, **Dec (8 Dec, ~1 day)** | Feb Discover update |

Cadence note: by 2026 Google ships a spam or core update roughly every
4–8 weeks. Budget for near-monthly movement as normal, not as emergencies.

## Spam policies — what gets sites demoted or removed

Detection is automated (SpamBrain and related systems) plus human review.
Consequences range from page demotion/deindexing to domain-wide manual
actions. The policies most relevant to a tool catalog are first.

### Scaled content abuse (highest relevance to Scribbleminds)

Generating many pages **primarily to manipulate rankings rather than help
users**, typically large amounts of unoriginal content with little value,
however created (AI, automation, scraping, stitching). Examples Google gives:
AI-generated pages with no added value, scraped/transformed content published
at scale, content stitched from other pages, many pages that "make little or
no sense to a reader but contain search keywords." Remedy Google suggests:
exclude such content from Search. **Our defence: every indexed page must run
a real tool and carry tool-specific, human-verifiable content (actual
formats, limits, examples, errors) with varied structure — see the readiness
spec.**

### Doorway abuse

Multiple similar pages/sites created to capture specific/similar queries and
funnel users to one destination, or pages closer to results than a clear
browseable hierarchy. Distinct, functional conversion-pair tools are not
doorways; near-duplicate pages that only reword the same funnel are.

### Misleading functionality

Claiming a feature (converter, timer, generator) the page intentionally does
not deliver, or leading users to deceptive ads instead. Honest capability
copy — including naming unsupported inputs and unconfigured providers — is
the defence.

### Site reputation abuse

Third-party content hosted mainly to exploit the host domain's authority
(rights signals earned by first-party content). Examples: unrelated
sponsored/affiliate sections inserted into an established site. EEA handling
changed in 2026 (pages may be categorised separately rather than manually
actioned for EEA users). Our user-shared file pages are recipient-locked and
noindex, so they are not a reputation-abuse surface; keep them that way.

### Expired domain abuse

Buying expired domains with residual authority and repurposing them for
unrelated low-value content. Not applicable unless acquiring domains.

### Link spam

Buying/selling links to pass ranking credit, excessive link exchanges,
automated link creation, advertorials with paid dofollow links, low-quality
directory/bookmark links, widely distributed footer/widget links, forum
signature links, and low-value content created mainly to manufacture links.
Paid/sponsored links must carry `rel="sponsored"`/`nofollow`.

### Cloaking, hidden text/links, keyword stuffing

Showing search engines different content than users; hiding text/links for
engines only (white-on-white, off-screen, zero-size); repeating keywords
unnaturally. Legitimate JS-driven visibility (tabs, accordions, search
filtering, progressive enhancement) is fine — the test is intent to deceive
engines, and content must be accessible to crawlers.

### Scraping

Republishing others' content (even synonymised/translated) without added
value or attribution. Our competitor audits are paraphrased structure
research, never republished copy — keep it that way.

### Sneaky redirects, thin affiliation, UGC spam, hacked content

Deceptive redirect chains; cookie-cutter affiliate pages copied from
merchants; spam posted by users (forums, comments, file hosts); hacked
injections. For us: keep share links authenticated/noindex, moderate any
future user content, keep the app secure.

### Machine-generated traffic, malicious practices, scams

Automated querying/scraping of Google results; malware/unwanted software;
back-button hijacking; impersonation/fraud content. Not applicable if we
stay clean; never scrape SERPs at scale for our own monitoring (use Search
Console instead).

### Legal and personal-information removals

High volumes of valid copyright (DMCA), defamation, counterfeit, or
personal-data removals can demote a whole site. Policy circumvention
(recreating banned content on new subdomains/pages) escalates action.

## Why sites get hurt — distilled

1. **Scale without substance** — hundreds of pages whose only purpose is
   capturing queries (scaled content abuse / doorway patterns). The single
   biggest modern risk for programmatic catalogs.
2. **Deception** — cloaking, hidden text, misleading functionality, sneaky
   redirects. Intent matters; accessibility patterns are safe.
3. **Link manipulation** — bought/paid dofollow links at any scale.
4. **Borrowed authority** — third-party or expired-domain content riding a
   domain's earned reputation.
5. **Quality regression at site level** — during core updates, a site whose
   overall helpfulness signals are weak can lose broadly even without any
   policy violation. Thin, duplicated, or unmaintained sections drag the
   whole domain's presumption ("individual pages match the overall quality
   of other pages on the domain").

## Search appearance and tool pages

- Write a specific title, prominent H1, and useful meta description for the job the page actually performs. Google can generate the title link and snippet from other visible content. [Title links](https://developers.google.com/search/docs/appearance/title-link) · [Snippets](https://developers.google.com/search/docs/appearance/snippet)
- Google ended FAQ rich results on May 7, 2026. Keep FAQs for questions that help someone use the tool, and keep any `FAQPage` markup aligned with the visible answers. [Google Search documentation updates](https://developers.google.com/search/updates) · [Structured data policies](https://developers.google.com/search/docs/appearance/structured-data/sd-policies)
- Use `WebApplication` to describe available tools. Google's software-app rich result requires a genuine review or aggregate rating in addition to the name and price. A page without eligible reviews can describe the app without claiming rich-result eligibility. [Software app structured data](https://developers.google.com/search/docs/appearance/structured-data/software-app)
- Keep sitemap entries limited to canonical public pages. App workspaces, private files, and Office exports that lack provider configuration stay out of the sitemap and carry `noindex`. The sitemap uses the configured production origin. [Build a sitemap](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap)
- Use search results to learn what users ask and where existing answers fall short. Verify facts, examples, limits, and upload behavior against the actual tool. A shared layout can be useful across a family. The concern is large-scale content that adds little value and primarily targets rankings. [People-first content](https://developers.google.com/search/docs/fundamentals/creating-helpful-content) · [Spam policies](https://developers.google.com/search/docs/essentials/spam-policies)

## Our monthly response routine

1. Check the [status dashboard](https://status.search.google.com/products/rGHU1u87FJnkP6W2GwMi/history)
   weekly; log every confirmed rollout below with dates and whether it
   completed.
2. After completion + 7 days, compare Search Console week-over-week,
   segmented by page type (PDF tools, image tools, workbench categories,
   guides) and by Web vs Discover/Images.
3. Check Search Console Manual Actions report after any sharp drop.
4. Classify before reacting: core (wait/improve), spam (audit policies,
   fix violations), manual (fix + reconsideration), or non-Google cause
   (deploy, outage, seasonality, tracking breakage).
5. Never make knee-jerk edits to pages still ranking well; fix site-wide
   patterns (duplication, thin content, link practices) instead.
6. Record what happened in the log below, including "no significant effect"
   outcomes — an uneventful update is still evidence.

## Scribbleminds risk assessment (2026-12)

- **Scaled content exposure: medium, actively being reduced.** ~490 of 600
  pages previously shared one generated marketing skeleton. Mitigations in
  flight: tool-specific facts injected from real limits/fields, varied page
  structures per family, bespoke content for high-traffic tools, and a
  duplication guard in tests (see readiness spec).
- **Doorway exposure: low.** Every indexed page runs a distinct working
  tool; conversion pairs differ in actual codec behaviour.
- **Misleading functionality: low.** Unsupported variants are named as
  unsupported; unconfigured Office export fails honestly; limits are
  published on-page before running.
- **Site reputation / UGC: low.** Shared files are recipient-locked,
  noindex, and out of public navigation.
- **Performance/crawl:** homepage must stay featured-only (not 600 cards);
  app pages remain noindex; canonicals use the production origin.

## Rollout log

| Date | Update | Type | Duration | Scribbleminds observation | Action taken |
| --- | --- | --- | --- | --- | --- |
| 2026-12-08 | December 2026 spam update | Spam | ~1 day 4 h | First checked after the 2026-12-12 catalog re-verification; no manual actions known at writing | Baseline recorded; monitor Search Console week-over-week after 7+ days |
| 2026-11-24 | December 2026 core update (announced) | Core | TBC | Pre-announced; rollout timing per dashboard | Monitor; do not react until rollout completes + 7 days |
| 2026-11-10 | November 2026 core update | Core | 13 d 20 h | Predates current catalog; no action recorded | Baseline only |
| 2026-09-24 | September 2026 spam update | Spam | 13 d 16 h | Predates current catalog | Baseline only |
| 2026-08-26 | August 2025 spam update | Spam | 26 d 15 h | Historical reference (longest recent spam rollout) | None |

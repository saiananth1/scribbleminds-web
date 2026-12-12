# Tool-page editorial rollout

The catalog audit found 612 registered tools across 13 categories. The build with no Office provider returned 609 public tool pages eligible for indexing. Each had one H1, a distinct title and description, a canonical URL, and tool markup. All 612 app tool routes carried `noindex`. The count measures technical coverage. Page-specific research and editorial acceptance are tracked below.

The shared fallback previously showed the same private-sharing feature on 490 of 600 prerendered tool pages. It now presents the tool's declared processing behavior, limits, and instructions. Tool-specific FAQs and examples come from editorial entries. Desktop Chromium and mobile WebKit passed the metadata, FAQ parity, and workbench guidance checks.

## Assignment and acceptance

One Gemini 4 Hydrogen agent owns one tool. Start with `ananth.gedela` and use `gls.ananth` after the primary account reports a usage limit. Use independent tool files or `src/tools/editorial/<slug>.ts` for tools defined in shared registries.

- Record the Google queries, observed results, and the pages opened. Keep a short note on what the results leave unanswered. Search observations are time- and locale-dependent.
- Verify formats, defaults, output and error behavior against the real tool. Use a reproducible input and output for the example. State when uploads, authentication, a provider, or guest limits apply.
- Write an original title, meta description, and one clear H1. Choose the page structure to fit the job. Include visible FAQs only when they answer practical questions, and keep the FAQ data aligned with those answers.
- Verify the public and app routes, desktop and narrow-screen flow, and a representative output. Record the checks, evidence, and commit before integrating the tool.
- Keep pages that lack functioning server requirements out of the sitemap. Use the [Google Search guidance](../../docs/research/google-updates.md#search-appearance-and-tool-pages) when evaluating structured data and search eligibility.

## First assignments

| Tool | Agent thread | Status at launch |
| --- | --- | --- |
| Merge PDFs | [Improve Merge PDFs](t3-thread://v2/d5a79ec9-76b4-4b3a-b4e4-c1e71c112b4b/thread:delegated-task:command%3Amcp%3Aecba6d21-0fad-4097-83de-5a8a48edc736%3Adelegate-task%3Aed759aec-7fa3-445d-ba8f-fa2e77808311) | Assigned |
| Compress PDF | [Improve Compress PDF](t3-thread://v2/d5a79ec9-76b4-4b3a-b4e4-c1e71c112b4b/thread:delegated-task:command%3Amcp%3Aecba6d21-0fad-4097-83de-5a8a48edc736%3Adelegate-task%3Aa507c447-a38d-4944-9c85-8e221766c854) | Assigned |
| PNG to JPG | [Improve PNG to JPG](t3-thread://v2/d5a79ec9-76b4-4b3a-b4e4-c1e71c112b4b/thread:delegated-task:command%3Amcp%3Aecba6d21-0fad-4097-83de-5a8a48edc736%3Adelegate-task%3A584a8451-379c-4b1b-94fa-1459d86b4f74) | Assigned |
| Split PDF | [Improve Split PDF](t3-thread://v2/d5a79ec9-76b4-4b3a-b4e4-c1e71c112b4b/thread:delegated-task:command%3Amcp%3Aecba6d21-0fad-4097-83de-5a8a48edc736%3Adelegate-task%3Ae4145e98-379f-4fe0-9c90-c854ea77be1d) | Assigned |
| JSON Formatter | [Improve JSON Formatter](t3-thread://v2/d5a79ec9-76b4-4b3a-b4e4-c1e71c112b4b/thread:delegated-task:command%3Amcp%3Aecba6d21-0fad-4097-83de-5a8a48edc736%3Adelegate-task%3Adeb501ba-a464-4541-a3ee-1a70e2694dae) | Assigned |
| Word Counter | [Improve Word Counter](t3-thread://v2/d5a79ec9-76b4-4b3a-b4e4-c1e71c112b4b/thread:delegated-task:command%3Amcp%3Aecba6d21-0fad-4097-83de-5a8a48edc736%3Adelegate-task%3A7e534078-673a-4024-9cde-1b9111e7f417) | Integrated |
| HEIC to JPG | [Improve HEIC to JPG](t3-thread://v2/d5a79ec9-76b4-4b3a-b4e4-c1e71c112b4b/thread:delegated-task:command%3Amcp%3Aecba6d21-0fad-4097-83de-5a8a48edc736%3Adelegate-task%3Aeba3960e-0b26-45ff-804f-569b567f8021) | Assigned |

### Word Counter

Research compared searches for a word counter, character counts with spaces, and rules for hyphens and emoji. The editorial change explains the actual whitespace and UTF-16 rules using a live example that returns 12 words, 80 characters with whitespace, and 68 without it. The published guidance focuses on the tool's behavior and leaves destination-specific limits to the destination. [WordCounter](https://wordcounter.net/character-count) · [WordCount methodology](https://wordcount.com/methodology) · [Google’s guidance on title links](https://developers.google.com/search/docs/appearance/title-link)

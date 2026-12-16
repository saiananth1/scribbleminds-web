import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';

const rows = readFileSync('docs/research/tool-seo-usefulness-audit-612.csv', 'utf8').trim().split('\n').slice(1).map((l) => {
  const out = []; let cur = '', q = false;
  for (let i = 0; i < l.length; i++) {
    const c = l[i];
    if (c === '"') { if (q && l[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
    else if (c === ',' && !q) { out.push(cur); cur = ''; }
    else cur += c;
  }
  out.push(cur);
  return { slug: out[1], route: out[2], cat: out[3], title: out[0] };
});

// Group compact verified routes by category for valid cross-links & next links
const routesByCat = {};
for (const r of rows) (routesByCat[r.cat] ??= []).push(`${r.slug} -> ${r.route}`);

const batches = JSON.parse(readFileSync('.scratch/wave1-batches.json', 'utf8'));
mkdirSync('.scratch/prompts', { recursive: true });

for (const b of batches) {
  const cats = [...new Set(b.tools.map((t) => t.category))];
  const extraCats = ['Data tools', 'Text tools', 'Image tools', 'PDF tools', 'Utilities & Calculators', 'Developer tools'].filter((c) => !cats.includes(c));
  const validRoutesBlock = [
    ...cats.map((c) => `### Valid routes in ${c}\n` + routesByCat[c].join(' | ')),
    `### Key flagship routes in sibling categories (prefer these over guessing!)\n`
      + ['csv-formatter -> /data-tools/csv-formatter/', 'csv-validator -> /data-tools/csv-validator/', 'csv-cleaner -> /data-tools/csv-cleaner/', 'word-count -> /text-tools/word-count/', 'text-analyzer -> /text-tools/text-analyzer/', 'resize-image -> /image-tools/resize-image/', 'crop-image -> /image-tools/crop-image/', 'compress-image -> /image-tools/compress-image/', 'image-transform -> /image-tools/image-transform/', 'compress-pdf -> /pdf-tools/compress-pdf/', 'edit-pdf -> /pdf-tools/edit-pdf/', 'fill-pdf-form -> /pdf-tools/fill-pdf-form/', 'split-pdf -> /pdf-tools/split-pdf/', 'merge-pdf -> /pdf-tools/merge-pdf/', 'json-formatter -> /developer-tools/json-formatter/', 'bmi-calculator -> /utilities-tools/bmi-calculator/', 'unit-converter -> /utilities-tools/unit-converter/', 'date-difference -> /utilities-tools/date-difference/'].join(' | '),
  ].join('\n\n');

  const toolLines = b.tools.map((t, idx) =>
    `${idx + 1}. slug: \`${t.slug}\` | route: \`${t.route}\` | title: "${t.title}" | workflow: \`${t.workflow}\` | currentWords: ${t.currentWords} | inboundLinks: ${t.inboundLinks}\n`
    + `   - editorial file (${t.editorialExists ? 'UPDATE existing' : 'CREATE new'}): \`${t.editorialPath}\`\n`
    + `   - landing file (${t.landingExists ? 'UPDATE existing' : 'CREATE new'}): \`${t.landingPath}\`\n`
    + `   - definition source: \`${t.defSource}\` | implementation source: \`${t.implSource}\`\n`
    + `   - test files to inspect BEFORE editing: ${t.testFiles.length ? t.testFiles.map((f) => `\`${f}\``).join(', ') : 'none'}\n`
    + `   - audit issues: ${t.issues}`
  ).join('\n');

  const prompt = `You are upgrading the SEO metadata and practical user-helping landing content for Batch ${b.batchId} (${b.name}) — 10 tools in the Scribbleminds web app (/Users/sai/Documents/Scribbleminds).

Read the golden references FIRST before writing anything:
- Pattern guide: \`docs/tool ui.md\` (especially Section 7: Content that helps people finish a task)
- Pilot 1 (Data): \`src/tools/definitions/csv-formatter/landing.astro\` and \`src/tools/editorial/csv-formatter.ts\`
- Pilot 2 (Image): \`src/tools/definitions/resize-image/landing.astro\` and \`src/tools/editorial/resize-image.ts\` (check if exists; also see \`src/tools/editorial/word-count.ts\`)
- Test contract: \`tests/public-guide.ts\`
- Content rules: \`scripts/check-launch-content.mjs\` and \`scripts/check-content-duplication.mjs\`

=====================================================================
YOUR 10 ASSIGNED TOOLS (EDIT ONLY THESE SLUGS' editorial & landing FILES)
=====================================================================
${toolLines}

=====================================================================
STRICT PARALLEL-SAFETY BOUNDARIES
=====================================================================
1. Edit ONLY the \`editorialPath\` and \`landingPath\` files listed for your 10 assigned tools above.
2. NEVER edit shared files (\`src/layouts/*\`, \`src/components/*\`, \`src/tools/landing-pattern.ts\`, \`src/data/guides.ts\`, \`src/tools/suite/registry.ts\`, \`*/definition.ts\`, CSS files, or \`tests/*\`). Another subagent or coordinator owns those.
3. Do NOT run \`npm run build\`, \`npm run check\`, or Playwright servers — multiple subagents share the checkout and running builds/checks concurrently causes locks. Run only read-only checks on your own 20 files at the end.

=====================================================================
MANDATORY WORKFLOW FOR EACH OF YOUR 10 TOOLS
=====================================================================
Step A — Read the truth from code FIRST (never invent controls, formats, defaults, or limits!):
1. Read the tool's definition (\`defSource\`; for \`registry.ts:LINE\`, read ~45 lines around that line). Note exact field labels, options/choices, file types, max file sizes, page limits, and button label.
2. Read the tool's implementation (\`implSource\`, or grep for \`slug === '<slug>'\` inside \`src/tools/suite/*.ts\` when \`implSource\` is \`src/tools/suite/\`). Note exact behavior: edge cases (whitespace, transparency flattening on white, animation drop, rounding, clamping, leading zeros, error messages, truncation limits).
3. If \`testFiles\` are listed for the tool, READ them!
   - If a test explicitly checks \`toHaveTitle(...)\`, \`meta[name="description"]\`, \`h1\`, a specific \`section[aria-labelledby="..."]\`, custom artwork (\`LevelArt\`, \`CountArt\`), or exact wording in \`.guide-tip\` / \`.faq-section\`, PRESERVE those tested titles/metas/IDs/assets/wording cleanly while adding helpful sections!
   - If the test ONLY uses \`expectCompactLanding(page, route)\` or \`expectPublicGuide(page)\` (or there is no dedicated landing test), you may optimize \`seo.title\`, \`seo.description\`, and sections freely while obeying \`expectCompactLanding\`.
   - Keep any tested titles, meta descriptions, \`h1\`, custom SVG/PNG assets (\`LevelArt\`, \`CountArt\`, \`.png\`), or specific \`section[aria-labelledby="..."]\` / class selectors (\`.ie-steps\`, \`#limits-and-output\`, \`#limits-and-errors\`, \`.howto-band\`, \`.tool-cards\`, \`.need-grid\`) intact — ADD new \`<section class="guide-tip">\` / \`<ToolGuideOptions>\` blocks inside \`<ToolLandingGuide>\` rather than deleting tested structure. If an existing \`landing.astro\` passes \`{marketing}\` WITHOUT \`{slug}\` (such as \`compress-pdf\`), keep it without \`{slug}\` so shared blocks do not duplicate.
4. Check \`landingExists\`: if \`landingPath\` already exists, read ALL of it before editing! If \`landing.astro\` only has a single short \`<section class="guide-tip">\` and a local \`howToSteps\` array, you can move \`howToSteps\` into \`editorial/<slug>.ts\` and upgrade \`landing.astro\` to the clean two-section pattern in Step C (unless tests check specific local prose).
5. Career tools constraint (\`/career-tools/\`): \`tests/public-guide.ts\` asserts \`2\` links in \`.landing-related a\` on \`/career-tools/\` (and \`3\` everywhere else), so use ONLY 2 slugs in \`relatedSlugs\` for \`cover-letter-layout\` (\`['resume-layout', 'keyword-match']\`)!

Step B — Create or update \`src/tools/editorial/<slug>.ts\`:
Follow this exact TypeScript structure (verified against \`src/tools/types.ts\`):
\`\`\`ts
import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      // 35–48 chars MAX! SiteLayout appends " | Scribbleminds" (+15 chars -> <=63 chars).
      // Include task/format/outcome keyword (NOT just tool name), UNLESS a test asserts exact title.
      title: 'BMI Calculator — Weight Category & Ranges',
      // 110–155 chars. Specific benefit + options + concrete processing scope.
      // MUST differ cleanly from marketing.subtitle below!
      description: 'Calculate Body Mass Index from kilograms and centimetres, check standard weight categories, and verify metric ranges on your device.',
      // Keep H1 unchanged unless tests do not check it and the current catalog title is ambiguous (e.g. 'YAML' -> 'YAML Formatter').
    },
    marketing: {
      // 14–24 words. Placed directly under H1 (.sub-lead). Different phrasing from seo.description!
      // Also becomes WebApplication.description in JSON-LD.
      subtitle: 'Enter weight in kilograms and height in centimetres to calculate your BMI and see which category band it falls into.',
      howToHeading: 'Calculate and read BMI', // Action-oriented, tool-specific H2
      howToSteps: [
        // 3 short steps (never 1, never >4) naming exact field labels and button text from defSource!
        'Enter your Weight (kg).',
        'Enter your Height (cm).',
        'Select Calculate BMI to read the score and weight category.',
      ],
      features: [
        // 2–3 tool-specific cards ONLY.
        // RULES:
        // 1) NEVER use icon: 'devices' and NEVER use title: 'Save the result' (landingPattern drops them!).
        // 2) body MUST be <= 26 words (landingPattern drops >30 words!).
        // 3) Unique titles & copy per tool (check-content-duplication fails if feature titles repeat >25 pages!).
        // 4) Valid IconName ONLY: 'sliders' | 'file-text' | 'info' | 'zap' | 'eye' | 'shield' | 'compress' | 'convert' | 'scissors' | 'rotate' | 'crop' | 'pen' | 'lock' | 'check' | 'globe' | 'grid' | 'layers' | 'spark' | 'upload' | 'download' | 'search' | 'copy'
        {
          icon: 'sliders',
          title: 'Category bands built in',
          body: 'Maps unrounded BMI against the 18.5, 25, and 30 thresholds and formats the score to two decimal places.',
        },
        {
          icon: 'info',
          title: 'Centimetre input check',
          body: 'Uses centimetres instead of metres so values like 175 stay clear; blank inputs clamp to safe minimums.',
        },
      ],
      faqsHeading: 'BMI Calculator questions',
      faqs: [
        // 2–4 genuinely helpful, TOOL-SPECIFIC Q&As grounded in actual code behavior!
        // NEVER write generic FAQs ("Is it free?", "Are files uploaded?", "Does it work offline/on mobile?").
        // Answer MUST be a plain string (no HTML tags) because ToolLandingGuide wraps it in <p> and puts it into FAQPage JSON-LD!
        {
          question: 'Should I enter height in centimetres or metres?',
          answer: 'Enter height in centimetres, such as 175 rather than 1.75. Entering 1.75 is clamped up to the 50 cm minimum and produces a misleading result.',
        },
        {
          question: 'How are border values like 25.00 classified?',
          answer: 'The category check uses the unrounded BMI value against the 18.5, 25, and 30 boundaries before displaying the score to two decimal places.',
        },
      ],
      // 3 verified tool slugs from the "Valid routes" list below! Prefer orphan siblings when relevant.
      relatedSlugs: ['calorie-calculator', 'age-calculator', 'percentage-calculator'],
    },
  },
};

export default editorial;
\`\`\`
IMPORTANT NOTE ON \`heading\` (\`<h1>\`): Keep \`<h1>\` clean (omit \`seo.heading\` unless updating an un-tested unclear title like \`yaml-formatter\` -> \`seo.heading: 'YAML Formatter'\` or \`zip-browser\` -> \`'ZIP Archive Browser'\`, and check \`tests/*\` first!).

Step C — Create or update \`src/tools/definitions/<slug>/landing.astro\`:
When creating new or replacing a minimal \`guide-tip\`-only \`landing.astro\`, follow this exact pattern:
\`\`\`astro
---
import ToolLandingGuide from '../../../components/ToolLandingGuide.astro';
import ToolGuideOptions from '../../../components/ToolGuideOptions.astro';
import type { ToolMarketingContent } from '../../types';
import type { Locale } from '../../../i18n';

interface Props {
  marketing: ToolMarketingContent;
  slug: string;
  locale: Locale;
}

const { marketing, slug } = Astro.props;

const settingChoices = [
  {
    situation: 'Realistic user situation 1 (e.g. option/format/mode)',
    advice: 'Exact verified trade-off and what to pick in this tool.',
  },
  {
    situation: 'Realistic user situation 2 (when to switch setting or prep input)',
    advice: 'Concrete next action grounded in code.',
    next: { label: 'Descriptive action link (e.g. Crop an image to square)', href: '/image-tools/crop-image/' },
  },
  {
    situation: 'Common edge case or follow-up check',
    advice: 'How to verify the result or fix a mismatch before using it.',
  },
];
---

<ToolLandingGuide {slug} {marketing}>
  <section class="guide-tip" aria-labelledby="concrete-example-id">
    <h2 id="concrete-example-id" tabindex="-1">Tool-specific heading (e.g. Example: 70 kg at 175 cm)</h2>
    <p>Show a real, code-verified concrete example (input -> output, real numbers, or <pre><code> block for text/code/data tools) and explain how to read or check the result.</p>
    <p>Note an important verified caveat (e.g. transparent pixels land on white, blank rows drop, precision rounding, upload disclosure, etc.).</p>
  </section>

  <ToolGuideOptions
    id="choose-setting-id"
    title="Tool-specific decision heading (e.g. When to pick Basic vs. Moderate)"
    intro="One crisp sentence framing the choice."
    options={settingChoices}
  />
</ToolLandingGuide>
\`\`\`
Check ALL layout invariants required by \`tests/public-guide.ts\` & \`scripts/check-tool-landings.mjs\`:
1. ALWAYS keep \`<section class="guide-tip" aria-labelledby="...">\` with an \`<h2>\` having \`tabindex="-1"\` (AND unique \`id\`, never colliding with \`#tool-overview\`, \`#tool-how-to\`, \`#instructions-title\`, \`#tool-related\`, \`#tool-strengths\`, \`#faq-title\`, \`#tool-guides\`).
2. NEVER strip \`subtitle\` from \`marketing\` unless rendering your own \`<section slot="overview">\` containing \`<p class="sub-lead">{subtitle}</p>\`!
3. Every \`<ToolGuideOptions>\` \`title\` and \`<section class="guide-tip">\` \`<h2>\` MUST be specific to that single tool (guarantees every tool passes \`check-content-duplication.mjs\` uncommon-heading check!).
4. Include at least **1–2 contextual \`next: { label, href }\` workflow links** inside \`<ToolGuideOptions>\` (or inline \`<a href="...">\` in \`.guide-tip\`) using ONLY verified routes from the list below!
5. Target **400–620 total visible words** for standard/complex tools, **320–480 total visible words** for simple calculators/counters — **NEVER exceed 750 visible words** (hard cap is 900).
6. NEVER put \`<details>\` outside FAQs, NEVER put \`as const\` inside Astro template JSX expressions, NEVER use \`download\` attribute on links in the guide.

=====================================================================
FORBIDDEN WORDS & PHRASES (FAILS REPO GUARDRAILS IF PRESENT ANYWHERE!)
=====================================================================
DO NOT use ANY of these anywhere in \`editorial/<slug>.ts\` or \`landing.astro\`:
- \`worked example\`, \`worked-example\` (use descriptive H2s like \`"What changes when..."\`, \`"Example: ..."\`, \`"Before and after..."\`)
- \`sample\`, \`try a sample\`, \`try an example\`, \`load an example\`, \`open an example\`, \`use an example\`, \`/examples/\`, \`trust-list\`, \`data-wb-sample\`, \`tool-example\`
- \`Alex Rivera\`, \`Acme Corp\`, \`api.example.com/v1/items\`, \`my-local-dev-secret\`, \`local-webhook-secret\`
- In \`marketing.subtitle\`: NEVER write \`runs in your browser\`, \`zero uploads\`, \`no sign-up required\`, \`your original stays intact\`, \`no account required\`, \`without registering\`!
- Use ordinary realistic test data instead: e.g., \`Reyes, Amelia\`, \`Lisbon\`, \`hello@example.org\`, \`192.0.2.10\`, \`00123\`, \`1200 × 800\`, \`70 kg\`.

${validRoutesBlock}

=====================================================================
SELF-VERIFICATION BEFORE REPORTING BACK
=====================================================================
Before returning your final summary, run ONE fast read-only grep/node check ONLY on your 20 edited files confirming:
1. All 10 \`editorial/<slug>.ts\` and 10 \`landing.astro\` files exist cleanly with valid syntax.
2. Zero forbidden strings (\`/worked[- ]example|sample|Alex Rivera|Acme Corp|runs in your browser|zero uploads|no sign-up/i\`) appear in your files.
3. All \`seo.title\` values (if set) are \`<= 48\` chars (unless a test explicitly asserts a longer exact title), \`seo.description\` is \`110–155\` chars (unless test-asserted), \`features\` bodies are \`<= 28\` words without \`icon: 'devices'\` or \`'Save the result'\`, and all \`href\` / \`relatedSlugs\` exist in the verified routes list above.

Return a concise summary listing each of the 10 tools, what concrete example/decision/FAQ content you added (grounded in source), any preserved test constraints, and confirm your self-check passed.`;

  writeFileSync(`.scratch/prompts/batch-${String(b.batchId).padStart(2, '0')}.txt`, prompt);
}
console.log('Generated 20 prompts in .scratch/prompts/');

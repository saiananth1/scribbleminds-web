import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const PORT = 4499;
const baseURL = `http://127.0.0.1:${PORT}`;
const editorialDir = 'src/tools/editorial';
const defsDir = 'src/tools/definitions';

const editorialSlugs = new Set(
  existsSync(editorialDir)
    ? (await readdir(editorialDir)).filter((f) => f.endsWith('.ts')).map((f) => f.replace(/\.ts$/, ''))
    : [],
);
const customLandingSlugs = new Set();
for (const entry of await readdir(defsDir, { withFileTypes: true })) {
  if (entry.isDirectory() && existsSync(join(defsDir, entry.name, 'landing.astro'))) {
    customLandingSlugs.add(entry.name);
  }
}

async function waitForServer(url, proc) {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    if (proc.exitCode !== null) throw new Error(`Server exited early with code ${proc.exitCode}`);
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

const server = spawn('node', ['dist/server/entry.mjs'], {
  env: { ...process.env, HOST: '127.0.0.1', PORT: String(PORT), NODE_ENV: 'production' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverErr = '';
server.stderr.on('data', (d) => { serverErr += d.toString(); });

try {
  await waitForServer(`${baseURL}/`, server);
  const indexHtml = await readFile('dist/client/index.html', 'utf8');
  const catalog = JSON.parse(indexHtml.match(/<script[^>]+id="catalog-search-index"[^>]*>(.*?)<\/script>/s)[1]);
  assert.equal(catalog.length, 612, `Expected 612 tools, got ${catalog.length}`);

  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ baseURL, serviceWorkers: 'block' });
    const queue = [...catalog];
    const results = [];

    await Promise.all(
      Array.from({ length: 8 }, async () => {
        const page = await context.newPage();
        await page.setViewportSize({ width: 1280, height: 860 });
        while (queue.length) {
          const item = queue.shift();
          const res = await page.goto(item.href, { waitUntil: 'domcontentloaded' });
          assert.equal(res?.status(), 200, `${item.href} returned ${res?.status()}`);

          const data = await page.evaluate(() => {
            const norm = (s) => (s ?? '').replace(/\s+/g, ' ').trim();
            const countWords = (text) => norm(text).match(/[\p{L}\p{N}]+(?:['’.\-][\p{L}\p{N}]+)*/gu)?.length ?? 0;

            const visibleWordsIn = (root, includeClosedFaq = false) => {
              if (!root) return 0;
              const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
              let words = 0;
              for (let node = walker.nextNode(); node; node = walker.nextNode()) {
                if (!node.data.trim()) continue;
                const el = node.parentElement;
                if (!el) continue;
                if (el.closest('svg,style,script,template,.sr-only,.visually-hidden')) continue;
                if (!includeClosedFaq && el.closest('details:not([open]) .faq-answer')) continue;
                const range = document.createRange();
                range.selectNodeContents(node);
                if (range.getClientRects().length) words += countWords(node.data);
              }
              return words;
            };

            const head = document.head;
            const metaTitle = norm(document.title);
            const metaDesc = norm(head.querySelector('meta[name="description"]')?.getAttribute('content'));
            const robots = norm(head.querySelector('meta[name="robots"]')?.getAttribute('content'));
            const canonical = norm(head.querySelector('link[rel="canonical"]')?.getAttribute('href'));
            const h1 = norm(document.querySelector('.utility-heading h1')?.textContent);
            const utility = document.querySelector('.utility');
            const stack = document.querySelector('.tool-marketing-stack');
            const subLead = norm(stack?.querySelector('.sub-lead')?.textContent);

            const workflowType = document.querySelector('[data-browser-tool]')
              ? 'browser'
              : document.querySelector('[data-wb-hero]')
                ? 'workbench'
                : 'custom';

            // JSON-LD inspection
            let schemaWebApp = false;
            let schemaFaqCount = 0;
            const ldScript = document.querySelector('script[type="application/ld+json"]');
            if (ldScript) {
              try {
                const graph = JSON.parse(ldScript.textContent || '{}')['@graph'] ?? [];
                schemaWebApp = graph.some((n) => n['@type'] === 'WebApplication');
                const faqNode = graph.find((n) => n['@type'] === 'FAQPage');
                schemaFaqCount = faqNode?.mainEntity?.length ?? 0;
              } catch {}
            }

            // Section breakdown
            const overviewEl = stack?.querySelector('.landing-overview')
              ?? [...(stack?.children ?? [])].find((c) => c.tagName === 'SECTION' && !c.classList.contains('tool-guide-content'));
            const howtoRaw = stack?.querySelector('.landing-howto, .howto-band, #tool-how-to');
            const relatedRaw = stack?.querySelector('.landing-related, .tool-cards');
            const featuresRaw = stack?.querySelector('.landing-strengths, .need-grid');
            const faqRaw = stack?.querySelector('.faq-section');
            const guidesRaw = stack?.querySelector('.landing-guides, .guides');
            const controlsRaw = stack?.querySelector('#tool-controls');
            const comparisonEl = stack?.querySelector('.tool-comparison');
            const limitsEl = stack?.querySelector('.tool-limitations');

            const howtoEl = howtoRaw?.closest('section') ?? howtoRaw;
            const relatedEl = relatedRaw?.closest('section') ?? relatedRaw;
            const featuresEl = featuresRaw?.closest('section') ?? featuresRaw;
            const faqEl = faqRaw?.closest('section') ?? faqRaw;
            const guidesEl = guidesRaw?.closest('section') ?? guidesRaw;
            const controlsEl = controlsRaw?.closest('section') ?? controlsRaw;

            const contentContainer = stack?.querySelector('.tool-guide-content') ?? stack;
            const specialSet = new Set([howtoEl, relatedEl, featuresEl, faqEl, guidesEl, controlsEl, comparisonEl, limitsEl].filter(Boolean));
            const bespokeSections = contentContainer
              ? [...contentContainer.children].filter((c) => c.tagName === 'SECTION' && !specialSet.has(c))
              : [];

            const bespokeText = norm(bespokeSections.map((s) => s.textContent).join(' '));
            const bespokeH2s = bespokeSections.map((s) => norm(s.querySelector('h2')?.textContent)).filter(Boolean);
            const allH2s = [...(stack?.querySelectorAll('h2') ?? [])].map((h) => norm(h.textContent)).filter(Boolean);
            const h1Lower = h1.toLowerCase();
            const h1EqualsH2 = allH2s.some((h) => h.toLowerCase() === h1Lower);

            // Overview cards
            const overviewCards = [...(overviewEl?.querySelectorAll('article, .overview-cards > *, .levels > *') ?? [])];
            const overviewTitles = overviewCards.map((c) => norm(c.querySelector('h3, strong')?.textContent));
            const genericOverviewMeta = overviewTitles.length > 0 && overviewTitles.every((t) => ['Files', 'Options', 'Action', 'Output'].includes(t));

            // Steps
            const stepCount = howtoEl?.querySelectorAll('ol li, .howto-steps li').length ?? 0;
            const stepsText = norm(howtoEl?.textContent);

            // Controls trivia
            const controlDds = [...(controlsEl?.querySelectorAll('dd') ?? [])].map((d) => norm(d.textContent));
            const controlTriviaCount = controlDds.filter((t) =>
              /^(Starts at|Minimum value|From \d+ to \d+|On by default\.|Off by default\.)/i.test(t)
            ).length;

            // Features & FAQs
            const featureItems = [...(featuresEl?.querySelectorAll('li') ?? [])];
            const faqItems = [...(faqEl?.querySelectorAll('.faq-item') ?? [])];
            const faqQuestions = faqItems.map((d) => norm(d.querySelector('summary')?.textContent));

            // Usefulness signal detection across body (bespoke + overview + comparison + limits + guides)
            const overviewText = norm(overviewEl?.textContent);
            const overviewH2 = norm(overviewEl?.querySelector('h2')?.textContent);
            const bodyEls = [
              ...bespokeSections,
              ...(comparisonEl ? [comparisonEl] : []),
              ...(limitsEl ? [limitsEl] : []),
              ...(!genericOverviewMeta && overviewEl ? [overviewEl] : []),
            ];
            const bodyAllHtmlText = norm(bodyEls.map((e) => e.textContent).join(' '));
            const allDecisionH2s = [...bespokeH2s, ...(!genericOverviewMeta && overviewH2 ? [overviewH2] : [])];
            const hasGuideOptions = Boolean(stack?.querySelector('.guide-options'));
            const hasComparisonTable = Boolean(comparisonEl?.querySelector('table') || bespokeSections.some((s) => s.querySelector('table')));
            const hasCodeOrExampleTable = bespokeSections.some((s) => Boolean(s.querySelector('pre, code, table')));
            const hasWorkedExample = hasCodeOrExampleTable
              || /\b(for example|worked example|e\.g\.|suppose|take a \d+)\b/i.test(bodyAllHtmlText)
              || /(\d+\s*[×x]\s*\d+[^.]{0,60}\d+\s*[×x]\s*\d+|→)/i.test(bodyAllHtmlText);

            const hasDecisionGuidance = hasGuideOptions
              || hasComparisonTable
              || allDecisionH2s.some((h) => /\b(when|which|choose|compare|mode|setting|option|delimiter|format|level|method|vs\.?)\b/i.test(h))
              || /\b(when to|choose between|best for|trade[- ]?off|versus)\b/i.test(bodyAllHtmlText);

            const hasResultOrCaveat = Boolean(limitsEl)
              || allDecisionH2s.some((h) => /\b(read|result|interpret|check|limit|alpha|transparen|animat|loss|before you|what changes|why|error|fail|fine print)\b/i.test(h))
              || /\b(transparent|animation|rounded|precision|upload|stays on your device|not selectable|cannot|before submitting|pixels|zoom in)\b/i.test(bodyAllHtmlText);

            const hasTroubleshooting = faqQuestions.some((q) => /\b(why|fail|error|wrong|not |miss|single column|stop|blank|blur|large)\b/i.test(q))
              || bespokeH2s.some((h) => /\b(troubleshoot|fix|problem|if |fail|check .* before|avoid)\b/i.test(h))
              || Boolean(stack?.querySelector('.guide-options'));

            // Internal links
            const relatedLinks = [...(relatedEl?.querySelectorAll('a[href]') ?? [])].map((a) => a.getAttribute('href') || '');
            const contextualLinks = bodyEls.flatMap((el) => [...el.querySelectorAll('a[href]')].map((a) => a.getAttribute('href') || ''));
            const guideLinks = [...(guidesEl?.querySelectorAll('a[href]') ?? [])].map((a) => a.getAttribute('href') || '');
            const realGuideLinks = guideLinks.filter((h) => h.startsWith('/guides/'));
            const guideLoopLinks = guideLinks.filter((h) => h.includes('#'));

            // Fingerprint of non-boilerplate body prose for similarity detection
            const customProseWords = bespokeSections.reduce((n, el) => n + visibleWordsIn(el, false), 0);

            return {
              metaTitle,
              metaDesc,
              noindex: /noindex/i.test(robots),
              canonicalPath: canonical ? new URL(canonical, location.origin).pathname : '',
              h1,
              h1EqualsH2,
              subLead,
              workflowType,
              schemaWebApp,
              schemaFaqCount,
              totalVisibleWords: visibleWordsIn(utility, false),
              landingVisibleWords: visibleWordsIn(stack, false),
              landingExpandedWords: visibleWordsIn(stack, true),
              overviewWords: visibleWordsIn(overviewEl, false),
              howtoWords: visibleWordsIn(howtoEl, false),
              bespokeBodyWords: customProseWords,
              controlsWords: visibleWordsIn(controlsEl, false),
              comparisonWords: visibleWordsIn(comparisonEl, false),
              limitsWords: visibleWordsIn(limitsEl, false),
              relatedWords: visibleWordsIn(relatedEl, false),
              featuresWords: visibleWordsIn(featuresEl, false),
              visibleFaqWords: visibleWordsIn(faqEl, false),
              guidesWords: visibleWordsIn(guidesEl, false),
              allH2s,
              bespokeH2s,
              overviewCardCount: overviewCards.length,
              genericOverviewMeta,
              stepCount,
              controlCount: controlDds.length,
              controlTriviaCount,
              featureCount: featureItems.length,
              faqCount: faqItems.length,
              hasGuideOptions,
              hasComparisonTable,
              hasWorkedExample,
              hasDecisionGuidance,
              hasResultOrCaveat,
              hasTroubleshooting,
              relatedLinks,
              contextualLinks,
              realGuideLinks,
              guideLoopLinks,
              bodyFingerprintText: norm([bodyAllHtmlText, ...bespokeH2s, stepsText].join(' ')),
            };
          });

          results.push({
            ...item,
            hasCustomLanding: customLandingSlugs.has(item.slug),
            hasEditorial: editorialSlugs.has(item.slug),
            ...data,
          });
        }
      }),
    );

    // Build inbound link graph across all 612 pages (related + contextual links)
    const inboundCounts = new Map(results.map((r) => [r.href, 0]));
    const contextualInboundCounts = new Map(results.map((r) => [r.href, 0]));
    for (const r of results) {
      const seenRel = new Set();
      for (const href of r.relatedLinks) {
        const clean = href.split('#')[0];
        if (!seenRel.has(clean) && inboundCounts.has(clean)) {
          seenRel.add(clean);
          inboundCounts.set(clean, inboundCounts.get(clean) + 1);
        }
      }
      const seenCtx = new Set();
      for (const href of r.contextualLinks) {
        const clean = href.split('#')[0];
        if (!seenCtx.has(clean) && inboundCounts.has(clean)) {
          seenCtx.add(clean);
          inboundCounts.set(clean, inboundCounts.get(clean) + 1);
          contextualInboundCounts.set(clean, contextualInboundCounts.get(clean) + 1);
        }
      }
    }

    // Duplicate metadata & similarity analysis
    const titleCounts = new Map();
    const descCounts = new Map();
    for (const r of results) {
      const t = r.metaTitle.toLowerCase();
      const d = r.metaDesc.toLowerCase();
      titleCounts.set(t, (titleCounts.get(t) ?? 0) + 1);
      descCounts.set(d, (descCounts.get(d) ?? 0) + 1);
    }

    // Tokenize meta description & body without format/unit/slug words to spot structural clones
    const stripToolTerms = (text, item) => {
      const slugWords = item.slug.split('-').filter((w) => w.length > 2);
      const titleWords = item.title.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2);
      let s = text.toLowerCase();
      for (const w of new Set([...slugWords, ...titleWords])) {
        s = s.replaceAll(w, ' ');
      }
      return s.replace(/\s+/g, ' ').trim();
    };
    const metaSkeletonCounts = new Map();
    const bodySkeletonCounts = new Map();
    for (const r of results) {
      r.metaSkeleton = stripToolTerms(r.metaDesc, r);
      metaSkeletonCounts.set(r.metaSkeleton, (metaSkeletonCounts.get(r.metaSkeleton) ?? 0) + 1);
      r.bodySkeleton = stripToolTerms(r.bodyFingerprintText, r).slice(0, 260);
      if (r.bodySkeleton.length > 40) {
        bodySkeletonCounts.set(r.bodySkeleton, (bodySkeletonCounts.get(r.bodySkeleton) ?? 0) + 1);
      }
    }

    // Grade & tag each page deterministically
    const enriched = results.map((r) => {
      const baseTitle = r.metaTitle.replace(/\s*\|\s*Scribbleminds$/, '');
      const metaDescEqLead = r.metaDesc.toLowerCase() === r.subLead.toLowerCase();
      const inboundTotal = inboundCounts.get(r.href) ?? 0;
      const inboundContextual = contextualInboundCounts.get(r.href) ?? 0;
      const metaSkeletonDupes = metaSkeletonCounts.get(r.metaSkeleton) ?? 1;
      const bodySkeletonDupes = r.bodySkeleton.length > 40 ? (bodySkeletonCounts.get(r.bodySkeleton) ?? 1) : 0;

      const flags = [];
      if (r.noindex) flags.push('NOINDEX');
      if (r.canonicalPath !== r.href) flags.push('CANONICAL_MISMATCH');
      if (r.totalVisibleWords < 220) flags.push('VERY_THIN_<220W');
      else if (r.totalVisibleWords < 320) flags.push('THIN_<320W');
      if (r.metaTitle.length < 30) flags.push('META_TITLE_SHORT');
      if (r.metaTitle.length > 65) flags.push('META_TITLE_LONG');
      if (baseTitle === r.h1) flags.push('TITLE_EQUALS_H1');
      if (r.h1EqualsH2) flags.push('H1_EQUALS_H2');
      if ((titleCounts.get(r.metaTitle.toLowerCase()) ?? 1) > 1) flags.push('DUP_META_TITLE');
      if ((descCounts.get(r.metaDesc.toLowerCase()) ?? 1) > 1) flags.push('DUP_META_DESC');
      if (r.metaDesc.length < 90) flags.push('META_DESC_SHORT');
      if (r.metaDesc.length > 165) flags.push('META_DESC_LONG');
      if (metaDescEqLead) flags.push('META_DESC_EQUALS_SUBTITLE');
      if (metaSkeletonDupes >= 4) flags.push(`META_TEMPLATE_CLUSTER(${metaSkeletonDupes})`);
      if (bodySkeletonDupes >= 4) flags.push(`BODY_TEMPLATE_CLUSTER(${bodySkeletonDupes})`);
      if (r.faqCount === 0) flags.push('NO_FAQS');
      if (!r.hasWorkedExample) flags.push('NO_WORKED_EXAMPLE');
      if (!r.hasDecisionGuidance) flags.push('NO_DECISION_GUIDANCE');
      if (!r.hasResultOrCaveat) flags.push('NO_CAVEATS_OR_READ_GUIDE');
      if (r.contextualLinks.length === 0) flags.push('NO_CONTEXTUAL_LINKS');
      if (r.realGuideLinks.length === 0 && r.guideLoopLinks.length > 0) flags.push('GUIDE_SLOT_SELF_LOOPS');
      if (r.controlCount > 0 && r.controlTriviaCount === r.controlCount) flags.push('CONTROL_TRIVIA_ONLY');
      if (r.genericOverviewMeta) flags.push('GENERIC_OVERVIEW_CARDS');
      if (r.featureCount === 0) flags.push('ZERO_FEATURES');
      if (inboundTotal === 0) flags.push('ORPHAN_0_INBOUND');

      // Usefulness score (0–6 concrete helpful-content pillars present)
      let usefulnessPillars = 0;
      if (r.hasWorkedExample) usefulnessPillars += 1;
      if (r.hasDecisionGuidance) usefulnessPillars += 1;
      if (r.hasResultOrCaveat) usefulnessPillars += 1;
      if (r.faqCount > 0) usefulnessPillars += 1;
      if (r.contextualLinks.length > 0) usefulnessPillars += 1;
      if (r.bespokeBodyWords >= 120 || r.overviewWords >= 60) usefulnessPillars += 1;

      const tier = r.noindex
        ? 'Noindex (Provider-gated)'
        : usefulnessPillars >= 5 && r.totalVisibleWords >= 380
          ? 'Strong (Pilot-grade)'
          : usefulnessPillars >= 3 && r.totalVisibleWords >= 280
            ? 'Adequate (Needs polish)'
            : 'Thin / Under-served';

      const recommendedSlots = [];
      if (!r.hasWorkedExample) recommendedSlots.push('Worked example');
      if (!r.hasDecisionGuidance) recommendedSlots.push('Choose a setting / mode table');
      if (!r.hasResultOrCaveat) recommendedSlots.push('Read the result / caveats');
      if (!r.hasTroubleshooting || r.faqCount === 0) recommendedSlots.push('Fix a problem / FAQs');
      if (r.contextualLinks.length === 0) recommendedSlots.push('Next-step links');
      if (r.realGuideLinks.length === 0) recommendedSlots.push('Category editorial guide');

      return {
        ...r,
        baseTitle,
        metaDescEqLead,
        inboundTotal,
        inboundContextual,
        metaSkeletonDupes,
        bodySkeletonDupes,
        usefulnessPillars,
        tier,
        flags,
        recommendedSlots,
      };
    });

    enriched.sort((a, b) => a.totalVisibleWords - b.totalVisibleWords || a.href.localeCompare(b.href));

    const csvEscape = (v) => {
      const s = String(v ?? '');
      return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
    };
    const headers = [
      'Title', 'Slug', 'Route', 'Category', 'Workflow', 'Template', 'EditorialOverride', 'Indexable',
      'UsefulnessTier', 'Pillars_0_to_6', 'TotalVisibleWords', 'LandingVisibleWords', 'LandingExpandedWords',
      'OverviewWords', 'HowToWords', 'BespokeBodyWords', 'ControlsWords', 'ComparisonWords', 'LimitsWords',
      'RelatedWords', 'FeaturesWords', 'VisibleFaqWords', 'GuidesWords',
      'MetaTitleLen', 'MetaDescLen', 'MetaDescEqualsLead', 'H1EqualsTitleBase', 'H1EqualsH2',
      'SchemaWebApp', 'FaqCount', 'HasWorkedExample', 'HasDecisionGuidance', 'HasResultOrCaveat',
      'HasGuideOptions', 'HasComparisonTable', 'GenericOverviewMeta', 'ControlTriviaCount',
      'RelatedLinks', 'ContextualBodyLinks', 'RealGuideLinks', 'GuideLoopLinks',
      'InboundLinksTotal', 'InboundContextualLinks', 'MetaClusterSize', 'BodyClusterSize',
      'Issues', 'RecommendedContentSlots', 'SectionHeadings',
    ];
    const rows = [
      headers.join(','),
      ...enriched.map((r) => [
        r.title, r.slug, r.href, r.category, r.workflowType,
        r.hasCustomLanding ? 'Custom' : 'Default', r.hasEditorial ? 'Yes' : 'No', r.noindex ? 'No' : 'Yes',
        r.tier, r.usefulnessPillars, r.totalVisibleWords, r.landingVisibleWords, r.landingExpandedWords,
        r.overviewWords, r.howtoWords, r.bespokeBodyWords, r.controlsWords, r.comparisonWords, r.limitsWords,
        r.relatedWords, r.featuresWords, r.visibleFaqWords, r.guidesWords,
        r.metaTitle.length, r.metaDesc.length, r.metaDescEqLead ? 'Yes' : 'No',
        r.baseTitle === r.h1 ? 'Yes' : 'No', r.h1EqualsH2 ? 'Yes' : 'No',
        r.schemaWebApp ? 'Yes' : 'No', r.faqCount,
        r.hasWorkedExample ? 'Yes' : 'No', r.hasDecisionGuidance ? 'Yes' : 'No', r.hasResultOrCaveat ? 'Yes' : 'No',
        r.hasGuideOptions ? 'Yes' : 'No', r.hasComparisonTable ? 'Yes' : 'No',
        r.genericOverviewMeta ? 'Yes' : 'No', r.controlTriviaCount,
        r.relatedLinks.length, r.contextualLinks.length, r.realGuideLinks.length, r.guideLoopLinks.length,
        r.inboundTotal, r.inboundContextual, r.metaSkeletonDupes, r.bodySkeletonDupes,
        r.flags.join(' | '), r.recommendedSlots.join(' | '), r.allH2s.join(' | '),
      ].map(csvEscape).join(',')),
    ];

    await mkdir('docs/research', { recursive: true });
    await writeFile('docs/research/tool-seo-usefulness-audit-612.csv', rows.join('\n') + '\n');

    // Compute aggregate statistics to stdout & JSON for report accuracy
    const sum = (arr) => arr.reduce((a, b) => a + b, 0);
    const median = (arr) => {
      const s = [...arr].sort((a, b) => a - b);
      const m = Math.floor(s.length / 2);
      return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
    };
    const countIf = (fn) => enriched.filter(fn).length;

    const byCategory = {};
    for (const r of enriched) {
      const c = (byCategory[r.category] ??= { total: 0, tiers: {}, words: [], faqs0: 0, noEx: 0, noCtx: 0, defaultTpl: 0, noRealGuide: 0 });
      c.total += 1;
      c.tiers[r.tier] = (c.tiers[r.tier] ?? 0) + 1;
      c.words.push(r.totalVisibleWords);
      if (r.faqCount === 0) c.faqs0 += 1;
      if (!r.hasWorkedExample) c.noEx += 1;
      if (r.contextualLinks.length === 0) c.noCtx += 1;
      if (!r.hasCustomLanding) c.defaultTpl += 1;
      if (r.realGuideLinks.length === 0) c.noRealGuide += 1;
    }

    const summary = {
      totalPages: enriched.length,
      avgVisibleWords: Math.round(sum(enriched.map((r) => r.totalVisibleWords)) / enriched.length),
      medianVisibleWords: median(enriched.map((r) => r.totalVisibleWords)),
      minVisibleWords: enriched[0].totalVisibleWords,
      maxVisibleWords: enriched[enriched.length - 1].totalVisibleWords,
      avgLandingWords: Math.round(sum(enriched.map((r) => r.landingVisibleWords)) / enriched.length),
      tiers: {
        strong: countIf((r) => r.tier === 'Strong (Pilot-grade)'),
        adequate: countIf((r) => r.tier === 'Adequate (Needs polish)'),
        thin: countIf((r) => r.tier === 'Thin / Under-served'),
        noindex: countIf((r) => r.tier === 'Noindex (Provider-gated)'),
      },
      customLandingCount: countIf((r) => r.hasCustomLanding),
      defaultTemplateCount: countIf((r) => !r.hasCustomLanding),
      editorialOverrideCount: countIf((r) => r.hasEditorial),
      metrics: {
        under220Words: countIf((r) => r.totalVisibleWords < 220),
        under300Words: countIf((r) => r.totalVisibleWords < 300),
        between300And600: countIf((r) => r.totalVisibleWords >= 300 && r.totalVisibleWords <= 600),
        over600Words: countIf((r) => r.totalVisibleWords > 600),
        over900Words: countIf((r) => r.totalVisibleWords > 900),
        noindexCount: countIf((r) => r.noindex),
        canonicalMismatches: countIf((r) => r.canonicalPath !== r.href),
        zeroFaqs: countIf((r) => r.faqCount === 0),
        zeroFeatures: countIf((r) => r.featureCount === 0),
        noWorkedExample: countIf((r) => !r.hasWorkedExample),
        noDecisionGuidance: countIf((r) => !r.hasDecisionGuidance),
        noResultOrCaveat: countIf((r) => !r.hasResultOrCaveat),
        hasGuideOptions: countIf((r) => r.hasGuideOptions),
        hasComparisonTable: countIf((r) => r.hasComparisonTable),
        noContextualBodyLinks: countIf((r) => r.contextualLinks.length === 0),
        noRealEditorialGuides: countIf((r) => r.realGuideLinks.length === 0),
        selfLoopGuidesCount: countIf((r) => r.guideLoopLinks.length > 0),
        controlTriviaPages: countIf((r) => r.controlTriviaCount > 0),
        genericOverviewCards: countIf((r) => r.genericOverviewMeta),
        metaDescEqualsLead: countIf((r) => r.metaDescEqLead),
        metaDescTooShort: countIf((r) => r.metaDesc.length < 90),
        metaDescTooLong: countIf((r) => r.metaDesc.length > 165),
        metaTitleTooLong: countIf((r) => r.metaTitle.length > 65),
        metaTitleTooShort: countIf((r) => r.metaTitle.length < 30),
        titleEqualsH1: countIf((r) => r.baseTitle === r.h1),
        h1EqualsH2: countIf((r) => r.h1EqualsH2),
        dupMetaTitles: countIf((r) => (titleCounts.get(r.metaTitle.toLowerCase()) ?? 1) > 1),
        dupMetaDescs: countIf((r) => (descCounts.get(r.metaDesc.toLowerCase()) ?? 1) > 1),
        orphanPages: countIf((r) => r.inboundTotal === 0),
        topClustersMeta: [...metaSkeletonCounts.entries()].filter(([, n]) => n >= 4).sort((a, b) => b[1] - a[1]).slice(0, 12),
        topClustersBody: [...bodySkeletonCounts.entries()].filter(([, n]) => n >= 4).sort((a, b) => b[1] - a[1]).slice(0, 12),
      },
      byCategory: Object.fromEntries(
        Object.entries(byCategory).map(([k, v]) => [
          k,
          {
            total: v.total,
            tiers: v.tiers,
            medianWords: median(v.words),
            avgWords: Math.round(sum(v.words) / v.total),
            minWords: Math.min(...v.words),
            maxWords: Math.max(...v.words),
            faqs0: v.faqs0,
            noEx: v.noEx,
            noCtx: v.noCtx,
            defaultTpl: v.defaultTpl,
            noRealGuide: v.noRealGuide,
          },
        ]),
      ),
      pilotsAndRefs: enriched
        .filter((r) => ['compress-pdf', 'csv-formatter', 'resize-image', 'word-count', 'csv-to-json', 'json-formatter', 'bmi-calculator', 'split-pdf', 'dng-to-jpg', 'gitignore-generator'].includes(r.slug))
        .map((r) => ({
          slug: r.slug, tier: r.tier, pillars: r.usefulnessPillars, totalWords: r.totalVisibleWords,
          landingWords: r.landingVisibleWords, faqs: r.faqCount, ctxLinks: r.contextualLinks.length,
          inbound: r.inboundTotal, flags: r.flags,
        })),
      thinnest15: enriched.slice(0, 15).map((r) => ({
        slug: r.slug, category: r.category, totalWords: r.totalVisibleWords, faqs: r.faqCount,
        template: r.hasCustomLanding ? 'Custom' : 'Default', flags: r.flags,
      })),
      strongest15: [...enriched].sort((a, b) => b.usefulnessPillars - a.usefulnessPillars || b.totalVisibleWords - a.totalVisibleWords).slice(0, 15).map((r) => ({
        slug: r.slug, category: r.category, pillars: r.usefulnessPillars, totalWords: r.totalVisibleWords,
        faqs: r.faqCount, ctxLinks: r.contextualLinks.length,
      })),
      orphansList: enriched.filter((r) => r.inboundTotal === 0).map((r) => ({ slug: r.slug, category: r.category, href: r.href })),
    };

    await writeFile('.scratch/audit-seo-summary.json', JSON.stringify(summary, null, 2));
    console.log(JSON.stringify(summary, null, 2));
  } finally {
    await browser.close();
  }
} finally {
  server.kill('SIGTERM');
  if (serverErr.trim()) console.error('Server stderr:', serverErr);
}

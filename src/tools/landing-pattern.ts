import { getGuidesForTool } from '../data/guides';
import { listTools, toolPath } from './catalog';
import type { ToolDefinition, ToolFeatureBlock, ToolMarketingContent } from './types';

const tools = listTools();
const bySlug = new Map(tools.map(tool => [tool.slug, tool]));
const words = (slug: string) => slug.split('-').filter(word => word.length > 1);
const join = (labels: string[]) => new Intl.ListFormat('en').format(labels);

function suggestions(tool: ToolDefinition, preferred: readonly string[]) {
  const terms = new Set(words(tool.slug));
  const keyTerms = new Set(words(tool.slug).filter(word => !['to', 'image', 'pdf', 'generator', 'calculator'].includes(word)));
  const ranked = tools.filter(other => other !== tool && other.category === tool.category)
    .map(other => ({ other, score: words(other.slug).reduce((sum, word) =>
      sum + (keyTerms.has(word) ? 4 : terms.has(word) ? 1 : 0), 0) + (other.workflow === tool.workflow ? 1 : 0) }))
    .sort((a, b) => b.score - a.score);
  const slugs = new Set([...preferred, ...ranked.map(({other}) => other.slug)]);
  return [...slugs].map(slug => bySlug.get(slug))
    .filter((item): item is ToolDefinition => !!item && item !== tool).slice(0, 3)
    .map(item => ({ slug: item.slug, title: item.copy.en.title, href: toolPath(item), body: item.copy.en.description.replace(/^.{1,48} — /, '') }));
}

function fieldLabels(tool: ToolDefinition) {
  if (tool.workflow === 'custom') return [];
  const fields = tool.copy.en.fields ?? {};
  return Object.values(fields).map(field => field.label).filter(Boolean);
}

// Offer a question only when there is a specific answer beyond the steps.
export function landingFaqs(tool: ToolDefinition, marketing: ToolMarketingContent) {
  if (marketing.faqs.length) return marketing.faqs;
  if (tool.slug === 'audio-pitch') return [
    {
      question: "Why does the end go silent when I raise the pitch?",
      answer: "Higher shifts consume the source faster while the render keeps the input length. At +2 semitones (about 1.12×), a 4.00-second clip ends its audio near 3.56 seconds and the rest renders silent. The file duration does not change.",
    },
    {
      question: "Why is the ending missing when I lower the pitch?",
      answer: "Lower shifts play the source slower, but the render still keeps the input length, so only the opening fits. At −12 semitones (half speed), a 4.00-second clip keeps about the first 2.00 seconds of audio. The file duration does not change.",
    },
    {
      question: "Which files and values work?",
      answer: "Choose MP3, WAV, OGG, M4A, FLAC, or WebM up to 50 MB that this browser can decode. Unsupported audio reports “Could not decode audio in this browser.” Semitones clamp to −24…+24 at 100 cents each, and everything runs locally in your browser.",
    },
  ];
  if (tool.slug === 'csv-formatter') return [{
    question: 'Why did my CSV come out as a single column?',
    answer: 'Check the first line. Remove any blank line above the header and make sure the header uses the same separator as the data. The Delimiter setting only changes the output.',
  }];
  return [];
}

export function landingPattern(slug: string, marketing: ToolMarketingContent) {
  const tool = bySlug.get(slug);
  if (!tool) throw new Error(`Missing landing tool: ${slug}`);
  const copy = tool.copy.en;
  const labels = fieldLabels(tool);
  const related = suggestions(tool, marketing.relatedSlugs ?? []);
  const guides = ['pdf', 'image'].includes(tool.category)
    ? getGuidesForTool(slug, tool.category).slice(0, 2).map(article => ({
      href: `/guides/${article.slug}/`, title: article.title, art: article.relatedTools[0].href.split('/')[2],
    }))
    : related.slice(0, 2).map(item => ({
      href: item.href + (item.slug === 'compress-pdf' ? '#compress-steps' : '#tool-how-to'),
      title: `How to use ${item.title}`, art: item.slug,
    }));
  const action = 'action' in copy ? copy.action : copy.title;
  const files = 'files' in copy ? Object.values(copy.files).map(file => file.formats).join(' · ') : '';
  const steps = marketing.howToSteps.map(step => step.replace(/`([^`]+)`/g, '$1'));
  if (/provide your input|appears instantly|adjust any .* options shown/i.test(steps.join(' '))) {
    if (labels.length) {
      const field = tool.workflow === 'workbench' ? tool.fields[0] : undefined;
      const first = field?.kind === 'file' ? (field.multiple ? 'Choose your files.' : 'Choose a file.')
        : field?.kind === 'textarea' ? `Paste your text into ${labels[0]}.`
        : `Start with ${labels[0]}.`;
      steps.splice(0, steps.length, first,
        ...(labels.length > 1 ? [`Adjust ${join(labels.slice(1, 3))}.`] : []),
        `Select ${action}, then check the result.`);
    } else {
      steps.splice(0, steps.length,
        files ? `Choose ${files}.` : 'Add your input in the workspace.',
        `Select ${action}.`,
        'Check and copy or download the result.');
    }
  }
  // For simple tools, the steps already identify the input and action.
  const overview: ToolFeatureBlock[] = files && 'download' in copy ? [
    { icon: 'upload', title: 'Files', body: files },
    { icon: 'sliders', title: labels.length ? 'Options' : 'Action', body: labels.length ? join(labels.slice(0, 3)) : action },
    { icon: 'eye', title: 'Output', body: copy.download },
  ] : [];
  // Show short, practical cards only. Long feature descriptions repeat the guide.
  const features = marketing.features.filter(feature =>
    feature.icon !== 'devices' && feature.title !== 'Save the result'
    && feature.body.trim().split(/\s+/).length <= 30
  );
  return { title: copy.title, description: copy.description, overview, steps, related, guides, features: features.slice(0, 3) };
}

// Describe only settings exposed by this tool. Never include sample credentials or user values.
export function controlGuide(slug: string) {
  const tool = bySlug.get(slug)!;
  if (tool.workflow !== 'workbench') return [];
  return tool.fields.flatMap(field => {
    const copy = tool.copy.en.fields?.[field.id];
    const label = copy?.label || field.id;
    const info = () => {
      if (copy?.hint) return copy.hint;
      switch (field.kind) {
        case 'select': case 'radio':
          return join(field.values.map(value => copy?.choices?.[value] ?? value).slice(0, 6));
        case 'number':
          if (field.min !== undefined && field.max !== undefined) return `From ${field.min} to ${field.max}.`;
          if (field.min !== undefined) return `Minimum value ${field.min}.`;
          return field.initial !== undefined ? `Starts at ${field.initial}.` : undefined;
        case 'checkbox': return field.initial ? 'On by default.' : 'Off by default.';
        case 'file': return field.accept?.filter(value => value.startsWith('.')).join(', ');
        default: return undefined;
      }
    };
    const detail = info();
    return detail ? [{ label, detail }] : [];
  }).slice(0, 6);
}

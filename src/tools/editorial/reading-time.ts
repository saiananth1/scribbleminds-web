import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Reading & Speaking Time Estimator — Custom WPM',
      description: 'Estimate article reading time or talk speaking duration using an adjustable 60–500 WPM speed with minute-and-second totals.',
    },
    marketing: {
      subtitle: 'Turn a draft word count into an estimated read or speech length so you can pace articles and talks.',
      howToHeading: 'Estimate reading or speaking duration',
      howToSteps: [
        'Paste your draft into Article or script and select Estimate Time.',
        'Adjust Reading speed (WPM) between 60 and 500 for silent reading or spoken pacing.',
        'Compare the rounded summary above the table with the exact Estimated Duration row.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Adjustable 60 to 500 WPM pace',
          body: 'Starts at 220 WPM for silent reading and lowers smoothly into the 120–150 WPM range for spoken scripts.',
        },
        {
          icon: 'info',
          title: 'Exact seconds alongside rounded headline',
          body: 'Shows exact minutes and seconds inside Estimated Duration while rounding up to whole minutes in the summary above.',
        },
      ],
      faqsHeading: 'Reading & Speaking Time Estimator questions',
      faqs: [
        {
          question: 'Why is there only one WPM box for both reading and speaking time?',
          answer: 'The tool calculates duration from one configurable Reading speed (WPM) field. Keep the 220 WPM default for silent reading, or lower Reading speed (WPM) to around 120–150 WPM when timing a presentation, podcast, or voiceover script.',
        },
        {
          question: 'Why did the summary say ~3 min read while Estimated Duration says 2m 30s?',
          answer: 'The summary line above the table always rounds up to the next whole minute and has a minimum display of ~1 min read (even on 0 words), while the Estimated Duration row converts total words divided by WPM into minutes and seconds.',
        },
        {
          question: 'What happens if I clear Reading speed (WPM) or enter a number below 60?',
          answer: 'Values below 60 are clamped up to 60 WPM, and clearing the field or leaving 0 falls back to the 220 WPM default so division never fails.',
        },
        {
          question: 'Do headings, speaker cues, or HTML tags affect the time estimate?',
          answer: 'Yes. Word count splits trimmed text on whitespace, so Markdown symbols, bracketed stage cues, or HTML markup count toward Words unless removed beforehand.',
        },
      ],
      relatedSlugs: ['text-analyzer', 'word-count', 'sentence-counter'],
    },
  },
};

export default editorial;

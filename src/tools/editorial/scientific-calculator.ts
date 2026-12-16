import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Scientific Calculator — Trig, Logs & Powers',
      description: 'Type expressions with trig, logs, powers, roots and constants to get the exact result plus rounded and formatted rows, computed instantly in your browser.',
    },
    marketing: {
      subtitle: 'Type any expression with trig, logs, powers and roots into one box and read the exact result with rounded copies below.',
      howToHeading: 'Evaluate an expression',
      howToSteps: [
        'Type an expression such as sqrt(144)+sin(pi/2) into Input text, using pi and e where a constant belongs.',
        'Combine powers with ^, remainders with %, and single-value functions such as log, ln, sqrt, abs and exp.',
        'Select Scientific Calculator, then read the Result row with its Rounded (4dp) and Formatted copies.',
      ],
      features: [
        {
          icon: 'zap',
          title: 'Radians-first trig with inverse pairs',
          body: 'sin, cos and tan take radian input, with asin, acos and atan returning radian results for classroom-style checks.',
        },
        {
          icon: 'sliders',
          title: 'Log pairs, powers and roots in one line',
          body: 'log gives base ten, ln gives the natural log, and ^ handles powers while sqrt and abs tidy roots and signs.',
        },
        {
          icon: 'check',
          title: 'Exact result plus two readable copies',
          body: 'Each run returns the full Result alongside Rounded (4dp) and Formatted rows, ready to paste into notes.',
        },
      ],
      faqsHeading: 'Scientific Calculator questions',
      faqs: [
        {
          question: 'Do sin and cos use degrees or radians?',
          answer: 'Radians. The tool passes values straight to radian-based functions, so convert degrees first by multiplying by pi and dividing by 180 before wrapping the value.',
        },
        {
          question: 'What is the difference between log and ln?',
          answer: 'log returns the base-ten logarithm and ln returns the natural logarithm with base e. Pick log for order-of-magnitude work and ln for growth and decay formulas.',
        },
        {
          question: 'Why does my expression fail instead of showing a result?',
          answer: 'An empty box has nothing to evaluate, so type a full expression first. Division that never resolves, such as dividing by zero, has no finite answer and the tool asks for a correction instead of guessing.',
        },
        {
          question: 'Which symbols can I type for powers and constants?',
          answer: 'Use ^ for powers, % for remainders, and the names pi and e for their constants. Familiar multiplication and division signs typed from word processors are converted automatically.',
        },
      ],
      relatedSlugs: ['percentage-calculator', 'factorial-calculator', 'quadratic-solver'],
    },
  },
};

export default editorial;

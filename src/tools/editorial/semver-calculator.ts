import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'SemVer Bump, Compare and Range Checker',
      description:
        'Split a version into its parts, preview the next major, minor, or patch release, compare two releases, and test a simple range in one pass.',
    },
    marketing: {
      subtitle:
        'Type a version to see each part, preview the next bump, compare it with another release, and check whether it satisfies a range.',
      howToHeading: 'Bump, compare, and check a version',
      howToSteps: [
        'Type the current release into Input text, using three numbers with any prerelease or build tag attached.',
        'Pick a level in Bump, add a second release to Compare with version when ordering matters, and keep or edit Range (e.g. >=1.0.0) when a cutoff applies.',
        'Select SemVer Calculator and read the Next line, the ordering verdict, and the range answer.',
      ],
      features: [
        {
          icon: 'check',
          title: 'Next bump spelled out',
          body: 'Shows the version each level produces, resetting lower numbers, so a bug fix and a breaking change never share a number.',
        },
        {
          icon: 'sliders',
          title: 'Ordering plus range verdict',
          body: 'Reports whether the typed release is older, equal, or newer than the comparison, then answers the range check with a plain yes or no.',
        },
        {
          icon: 'file-text',
          title: 'Parts, tags, and build shown',
          body: 'Splits the typed release into its three numbers plus any prerelease and build tags, so each segment is visible before release notes go out.',
        },
      ],
      faqsHeading: 'SemVer Calculator questions',
      faqs: [
        {
          question: 'What does the Next line tell me?',
          answer:
            'It names the version a bump would produce from the typed release. A major bump raises the first number and resets the rest, a minor bump raises the middle number and resets the last, and a patch bump raises only the last number.',
        },
        {
          question: 'How are two releases ordered?',
          answer:
            'The tool compares the three numbers from left to right, so a higher left number always wins. A release carrying a prerelease tag ranks below the same numbers without one.',
        },
        {
          question: 'What kind of range can I test?',
          answer:
            'A single comparison against one version, such as requiring at least a cutoff release. Rules that join two cutoffs into one expression are not evaluated.',
        },
        {
          question: 'What counts as a valid version?',
          answer:
            'Three numbers separated by dots, with an optional leading v and optional tags after a hyphen or plus sign. Anything else is rejected until it is retyped in that shape.',
        },
      ],
      relatedSlugs: ['semver-parser', 'github-url-parser', 'git-branch-name'],
    },
  },
};

export default editorial;

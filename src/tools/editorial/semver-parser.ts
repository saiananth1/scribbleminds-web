import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Parse SemVer Strings Into Version Parts',
      description: 'Paste a semantic version to split major, minor, patch, prerelease and build parts, then preview the next patch, minor and major bumps before release.',
    },
    marketing: {
      subtitle: 'Paste a version string and see each segment explained, plus the exact next patch, minor, and major numbers.',
      howToHeading: 'Parse a version string',
      howToSteps: [
        'Paste the version into SemVer string, keeping any leading v your tag uses.',
        'Select Parse SemVer to split the string into numbered segments and named labels.',
        'Read the component table and copy the next patch, minor, or major value for the release.',
      ],
      features: [
        {
          icon: 'eye',
          title: 'Prerelease and build, separated',
          body: 'The part after the dash and the part after the plus sign appear on separate rows, so test labels stay apart from the core numbers.',
        },
        {
          icon: 'arrow',
          title: 'Next three bumps previewed',
          body: 'Each run lists the following patch, minor, and major numbers, ready to paste into release notes.',
        },
        {
          icon: 'check',
          title: 'Leading v accepted',
          body: 'Tags copied with a leading v parse the same way, and the summary always shows the normalized form.',
        },
      ],
      faqsHeading: 'SemVer Parser questions',
      faqs: [
        {
          question: 'What do the Next Patch, Next Minor, and Next Major rows mean?',
          answer: 'Each row previews one bump from the parsed numbers. Patch moves the last number up by one. Minor and major move their own number up and reset everything after it.',
        },
        {
          question: 'What is the difference between the prerelease row and the build row?',
          answer: 'The prerelease row shows the tag after the dash, which marks test versions. The build row shows the note after the plus sign, which marks build details.',
        },
        {
          question: 'Why does a short number like 2.4 fail to parse?',
          answer: 'The tool needs all three numeric parts before it can split anything. Add the missing part so the string reads as major, minor, then patch.',
        },
        {
          question: 'Does a prerelease tag change the bump previews?',
          answer: 'No. The previews come only from the three numbers. Dropping the tag later leaves the same next values.',
        },
      ],
      relatedSlugs: ['json-formatter', 'regex-tester', 'timestamp-converter'],
    },
  },
};

export default editorial;

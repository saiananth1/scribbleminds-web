import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Duplicate File Finder — SHA-256 Content Match',
      description: 'Compare multiple files by full SHA-256 content hash to spot byte-identical copies under different names and calculate reclaimable disk space.',
    },
    marketing: {
      subtitle: 'Hash every selected file with SHA-256 to surface byte-identical copies—even under different names—and measure reclaimable space.',
      howToHeading: 'Find duplicate files by SHA-256',
      howToSteps: [
        'Select Choose files or drop two or more files to compare.',
        'Select Duplicate File Finder to compute SHA-256 digests.',
        'Check the reclaimable space total and duplicate groups, or confirm all files are unique.',
      ],
      features: [
        {
          icon: 'check',
          title: 'Strict byte-for-byte SHA-256 check',
          body: 'Compares full-file cryptographic digests instead of filenames or sizes, catching renamed duplicates while ignoring same-name edited files.',
        },
        {
          icon: 'info',
          title: 'Reclaimable space summary',
          body: 'Calculates total bytes saved by keeping one copy per matching group and reports short 12-character hashes beside filenames.',
        },
        {
          icon: 'shield',
          title: 'Read-only safety guarantee',
          body: 'Lists matching filenames without modifying or deleting anything, leaving every cleanup decision in your hands.',
        },
      ],
      faqsHeading: 'Duplicate File Finder questions',
      faqs: [
        {
          question: 'Will files with the same name but different edits be flagged?',
          answer: 'No. Matching depends strictly on full-file SHA-256 hashes. Two files named report.pdf with even one changed byte produce different hashes and stay listed as unique.',
        },
        {
          question: 'Why do two empty files show as duplicates with 0 B reclaimable?',
          answer: 'Every 0-byte file shares the SHA-256 digest of empty data, so two blank files form a duplicate group of 2 copies with 0 B reclaimable space.',
        },
        {
          question: 'Does this tool delete duplicate files for me?',
          answer: 'No. Browser file pickers grant read-only access to chosen files. Use the Copies and Files columns to locate extra copies on your disk and remove them yourself.',
        },
      ],
      relatedSlugs: ['file-compare', 'file-size-analyzer', 'folder-inspector'],
    },
  },
};

export default editorial;

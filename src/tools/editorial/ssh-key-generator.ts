import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'SSH Key Generator — ECDSA Pair for GitHub',
      description: 'Create an ECDSA P-256 SSH key pair with your own comment, ready for ~/.ssh and GitHub, plus the private JWK for import.',
    },
    marketing: {
      subtitle: 'Add a key comment, generate an ECDSA pair, and copy the OpenSSH public line into your server or GitHub settings.',
      howToHeading: 'Generate an SSH key pair',
      howToSteps: [
        'Replace Key comment with a label such as laptop-main; spaces convert to hyphens.',
        'Select SSH Key Generator to create a fresh ECDSA P-256 pair.',
        'Copy the ecdsa-sha2-nistp256 public line and save the private JWK in a password manager.',
      ],
      features: [
        {
          icon: 'copy',
          title: 'Paste-ready OpenSSH line',
          body: 'The public key prints as one ecdsa-sha2-nistp256 line with your comment, matching the format authorized_keys expects.',
        },
        {
          icon: 'lock',
          title: 'Comment spaces become hyphens',
          body: 'Runs of whitespace in Key comment collapse to single hyphens, so laptop main arrives as laptop-main in the key line.',
        },
      ],
      faqsHeading: 'SSH Key Generator questions',
      faqs: [
        {
          question: 'Is this an ed25519 key?',
          answer: 'No. This tool generates an ECDSA P-256 key whose public line starts with ecdsa-sha2-nistp256. Most servers and GitHub accept it wherever SSH keys are configured.',
        },
        {
          question: 'Where do I put the public line?',
          answer: 'Append it to ~/.ssh/authorized_keys on a server or paste it into the SSH keys settings of your Git host, keeping one line per key.',
        },
        {
          question: 'What do I do with the private JWK?',
          answer: 'Store the private JWK block in a password manager and keep it secret. The workspace holds nothing after you leave, so an unsaved key cannot be recovered.',
        },
      ],
      relatedSlugs: ['rsa-key-generator', 'key-pair-generator', 'secret-generator'],
    },
  },
};

export default editorial;

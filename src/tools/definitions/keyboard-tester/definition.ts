import { defineTool } from '../../types';

export default defineTool({
  slug: 'keyboard-tester',
  category: 'developer',
  workflow: 'custom',
  copy: {
    en: {
      title: 'Keyboard Inspector',
      description: 'Check the key name, physical code and active modifiers for a keyboard shortcut.',
      searchTerms: ['keyboard tester', 'keyboard inspector'],
      processingNote: 'Use test keys only. Recent keystrokes are visible in the history.',
      limitations: [],
      instructions: [
        'Focus the keyboard test area and press a key or combination.',
        'Compare the key value with the physical code. Check Modifiers for Shift, Ctrl, Alt or Meta.',
        'Select Clear History to remove the list of previous keys.',
      ],
    },
  },
});

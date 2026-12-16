import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Wi-Fi QR Code — Share Network Access',
      description: 'Create a scannable Wi-Fi login with SSID, WPA/WEP/open security, and hidden-network flag, then download SVG and payload text.',
    },
    marketing: {
      subtitle: 'Enter the network name, password, and security type to build a join-by-scan code guests can use without typing credentials.',
      howToHeading: 'Share Wi-Fi with a scan',
      howToSteps: [
        'Enter the network name in Wi-Fi network name (SSID).',
        'Set Password and Security type (WPA, WEP, or nopass), plus Hidden network for non-broadcast names.',
        'Select Wi-Fi QR Code, then download wifi-qr.svg or wifi-qr.txt.',
      ],
      features: [
        {
          icon: 'globe',
          title: 'Guests join without typing',
          body: 'Encodes SSID, security type, password, and the hidden flag in one WIFI: payload that camera apps join directly.',
        },
        {
          icon: 'lock',
          title: 'Special characters stay intact',
          body: 'Backslashes, semicolons, commas, colons, quotes, and backticks in names and passwords are escaped before encoding.',
        },
        {
          icon: 'check',
          title: 'Open networks omit the password',
          body: 'Choosing nopass drops the P field, so open networks produce a clean payload with no empty password segment.',
        },
      ],
      faqsHeading: 'Wi-Fi QR Code questions',
      faqs: [
        {
          question: 'What if I leave the network name blank?',
          answer: 'The tool stops with a message asking for the Wi-Fi network name (SSID). A password can stay empty for open or test networks, but the SSID itself is always required.',
        },
        {
          question: 'Should I include the password for an open network?',
          answer: 'No. Set Security type to nopass, which omits the P segment entirely. Leaving WPA selected with an empty Password field encodes an empty password instead of an open network.',
        },
        {
          question: 'Why does the payload text show backslashes I did not type?',
          answer: 'Characters such as semicolons, commas, colons, quotes, and backticks are backslash-escaped so scanners split the WIFI: fields correctly. Scanners strip the escapes when joining; the .txt download shows the raw escaped string.',
        },
      ],
      relatedSlugs: ['qr-generator', 'vcard-qr', 'qr-scanner'],
    },
  },
};

export default editorial;

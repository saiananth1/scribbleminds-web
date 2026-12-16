import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Wi-Fi QR Code — Guest Join SVG & Network String',
      description: 'Build a scannable WPA, WEP, or open Wi-Fi QR code SVG with hidden-network flag and special-character escaping for easy guest access.',
    },
    marketing: {
      subtitle: 'Enter your network SSID, password, and security type to create a printable SVG card guests scan to join.',
      howToHeading: 'Create a scannable Wi-Fi QR code',
      howToSteps: [
        'Enter the exact Wi-Fi network name (SSID) and select Wi-Fi QR Code to open all options.',
        'Type Password, pick WPA, WEP, or nopass under Security type, and check Hidden network if needed.',
        'Download wifi-qr.svg to print or open wifi-qr.txt to check the escaped WIFI string.',
      ],
      features: [
        {
          icon: 'lock',
          title: 'WPA, WEP, and open networks',
          body: 'Supports WPA/WPA2/WPA3 under WPA, legacy WEP, and open nopass networks that omit the password segment automatically.',
        },
        {
          icon: 'shield',
          title: 'Automatic delimiter escaping',
          body: 'Backslash-escapes semicolons, colons, commas, quotes, backticks, and backslashes in your SSID or password so phones parse credentials cleanly.',
        },
        {
          icon: 'eye',
          title: 'Hidden SSID flag toggle',
          body: 'Sets H:true or H:false inside the payload so scanning devices know whether to probe for an unbroadcast network.',
        },
      ],
      faqsHeading: 'Wi-Fi QR Code questions',
      faqs: [
        {
          question: 'Which Security type should I select for WPA2 or WPA3?',
          answer: 'Choose WPA. Standard mobile Wi-Fi QR payloads use T:WPA for WPA, WPA2, and WPA3-Personal networks. Only select WEP for legacy routers or nopass for open networks without a password.',
        },
        {
          question: 'Why are backslashes added inside wifi-qr.txt?',
          answer: 'The Wi-Fi QR syntax treats semicolons, colons, commas, quotes, backticks, and backslashes as delimiters, so the generator escapes them with a backslash to preserve your real network name and password.',
        },
        {
          question: 'Are spaces preserved in a Wi-Fi password?',
          answer: 'Yes. Leading and trailing spaces are trimmed from the SSID, but Password preserves every character and space as typed unless Security type is set to nopass.',
        },
      ],
      relatedSlugs: ['qr-generator', 'vcard-qr', 'qr-scanner'],
    },
  },
};

export default editorial;

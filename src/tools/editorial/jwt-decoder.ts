import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'JWT Decoder — Read Header, Claims & Expiry',
      description: 'Paste a JSON Web Token to decode its header and payload claims, check the expiry date, and confirm whether a signature segment is present.',
    },
    marketing: {
      subtitle: 'Paste a token into the field below to read its header claims, payload data, and expiry timestamp in plain JSON.',
      howToHeading: 'Decode a JWT and check expiry',
      howToSteps: [
        'Paste the token into JWT token (header.payload.signature).',
        'Select Decode JWT to parse the first two segments as JSON.',
        'Read the alg and exp summary line, then the header, payload, and signaturePresent output.',
      ],
      features: [
        {
          icon: 'eye',
          title: 'Expiry date in plain ISO form',
          body: 'A numeric exp claim converts to an ISO 8601 UTC date with an EXPIRED flag once it passes; text or missing exp shows None.',
        },
        {
          icon: 'info',
          title: 'Missing algorithm stays visible',
          body: 'When the header has no alg field the summary reports unknown instead of failing, so partial tokens still decode.',
        },
        {
          icon: 'shield',
          title: 'Signature presence without verification',
          body: 'The third segment is never decoded or checked. The output reports signaturePresent true or false only.',
        },
      ],
      faqsHeading: 'JWT Decoder questions',
      faqs: [
        {
          question: 'Does decoding verify the signature?',
          answer: 'No. The tool decodes the first two segments and reports whether a third segment exists. A token with an invented signature decodes the same way, so verify signatures with the signing key in your own service.',
        },
        {
          question: 'What if my token has only two segments?',
          answer: 'It still decodes. A token with header and payload but no signature part returns signaturePresent false alongside the same alg and exp summary line.',
        },
        {
          question: 'Why does exp show None when my token carries an expiry?',
          answer: 'Only a numeric exp claim converts to a date. A quoted string such as "4102444800" is not treated as a timestamp and shows None instead.',
        },
        {
          question: 'What causes the two refusal messages?',
          answer: 'A single segment without a dot is refused with the header.payload.signature hint. Segments that are not valid JSON produce the could-not-decode message instead.',
        },
      ],
      relatedSlugs: ['jwt-generator', 'base64-codec', 'json-formatter'],
    },
  },
};

export default editorial;

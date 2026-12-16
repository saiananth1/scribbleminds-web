import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'JWT Decoder — Header, Claims & Expiry Check',
      description: 'Decode JWT Base64URL headers and UTF-8 JSON claims, convert numeric exp timestamps to UTC, and check signature presence without a signing key.',
    },
    marketing: {
      subtitle: 'Paste a compact JSON Web Token to inspect its decoded header, payload claims, expiration status, and whether a signature segment exists.',
      howToHeading: 'Decode and inspect a JWT',
      howToSteps: [
        'Paste a compact token into JWT token (header.payload.signature).',
        'Select Decode JWT or pause for the live JSON output to update.',
        'Check alg and exp in the summary line, then copy the JSON with Copy output.',
      ],
      features: [
        {
          icon: 'eye',
          title: 'Automatic UTC expiry check',
          body: 'Converts numeric exp claims from Unix seconds to ISO 8601 UTC timestamps and flags past deadlines with (EXPIRED).',
        },
        {
          icon: 'info',
          title: 'Header and claim inspection only',
          body: 'Parses the first two dot-separated Base64URL segments as UTF-8 JSON and reports signaturePresent without requiring a signing secret.',
        },
        {
          icon: 'check',
          title: 'Whitespace and segment handling',
          body: 'Trims leading or trailing whitespace automatically and decodes two-part unsigned tokens while flagging signaturePresent as false.',
        },
      ],
      faqsHeading: 'JWT Decoder questions',
      faqs: [
        {
          question: 'Does decoding a JWT verify its signature?',
          answer: 'No. JWT Decoder has no secret or public key field and never validates the cryptographic signature. It only reports signaturePresent as true or false based on whether a non-empty third segment exists.',
        },
        {
          question: 'Why does exp show None when my token has an expiration date?',
          answer: 'Only a numeric exp claim in Unix seconds is converted to an ISO 8601 UTC timestamp. A quoted string value, millisecond string, or missing exp field displays None, while iat and nbf remain raw numbers inside payload.',
        },
        {
          question: 'Can I decode a JWT with a missing signature or extra segments?',
          answer: 'Yes. Any input with at least two dot-separated segments attempts Base64URL and JSON parsing on the first two segments. Two segments or a trailing empty segment sets signaturePresent to false, and extra segments are ignored.',
        },
        {
          question: 'Why do I see Could not decode JWT header/payload JSON?',
          answer: 'Either the first or second segment contains invalid Base64URL characters, or the decoded UTF-8 bytes are not valid JSON. Check that you pasted the full token without line breaks inside a segment.',
        },
      ],
      relatedSlugs: ['jwt-generator', 'base64-codec', 'json-formatter'],
    },
  },
};

export default editorial;

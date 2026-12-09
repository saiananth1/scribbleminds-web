# 04. Verified email accounts and private PDF and image sharing

Status: resolved
Blocked-by: [01](01-site-foundation-and-png-to-jpg.md)

Implement verified email accounts, explicit hosted sharing for original PDFs and images and eligible tool results, and sender management in **Shared files**. See the [V1 spec](../spec.md), [design system](../../../DESIGN.md), and [processing feasibility notes](../../../docs/research/tool-processing-feasibility.md).

## End-to-end acceptance

- A signed-in sender can choose an original PDF or image or an eligible conversion result, enter one recipient email, and choose 24, 48, or 72 hours, 7, 14, or 30 days, or 3 months. File bytes upload only after the sender takes the disclosed hosting action. The sender sees the exact expiry and can copy the link.
- An active link shows the filename, preview, and download only to the signed-in account with the matching verified email. Logged-out, unverified, wrong-account, forwarded-link, direct download, and raw storage requests cannot bypass authorization. Unavailable link states give neutral feedback. Share URLs stay off public navigation and out of search.
- Only the sender can list or revoke their shares. **Shared files** shows filename, recipient, expiry, and status, and revocation denies subsequent retrieval immediately. Controlled-time tests cover every preset, expiry boundaries, and month transitions. Expired access is denied even while automatic, retry-safe deletion is pending, and a storage check confirms the expired object was deleted.

## Verification

- On Node.js 24.23, `npm run check` and `npm run build` passed. Playwright passed 12 private-sharing tests and 10 guest workflow tests, with two desktop-only tests skipped on mobile.
- Live Hostinger and Resend email verification are pending. Production setup requires a canonical HTTPS origin, a persistent private data directory, a stable sharing secret, a Resend API key and sender, and a Hostinger cron job for expired-file cleanup. See the [deployment instructions](../../../README.md).

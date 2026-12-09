const expiryFormat = new Intl.DateTimeFormat('en', {
  dateStyle: 'medium', timeStyle: 'long', timeZone: 'UTC',
});

export function formatExpiry(expiry: string | number) { return expiryFormat.format(new Date(expiry)); }

// The service worker caches icon URLs indefinitely. Update the revision when art changes.
export const toolIconPath = (slug: string) => `/icons/tools/${slug}.svg?v=2`;

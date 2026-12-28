import { createHash } from 'node:crypto';

export const APPROVAL_WINDOW_MS = 5 * 60 * 1000;

// Expiry is derived when reading. No background job is required.
export function displayApproval<T extends { status: string; expiresAt: Date | null }>(item: T) {
  if (item.status === 'pending' && (!item.expiresAt || item.expiresAt.getTime() <= Date.now())) {
    return { ...item, status: 'expired' };
  }
  return item;
}

// Keep only known public labels. Never copy arbitrary keys, nested data or free text.
export function argumentPreview(args: Record<string, unknown>): string {
  const preview: Record<string, string> = {};
  if (args.service === 'checkout' || args.service === 'catalog') preview.service = args.service;
  if (args.branch === 'main' || args.branch === 'feature') preview.branch = args.branch;
  if (args.repository === 'sandbox') preview.repository = args.repository;
  if (Object.keys(preview).length < Object.keys(args).length) preview.other = '[redacted]';
  return JSON.stringify(preview);
}

// The two approvable tools have flat, string-valued arguments. Sort the field
// names so clients can send them in either order. Never authorize on a preview.
export function requestHash(tool: string, args: Record<string, unknown>): string {
  const fields = Object.keys(args).sort().map(key => [key, args[key]]);
  return createHash('sha256').update(JSON.stringify([tool, fields])).digest('hex');
}

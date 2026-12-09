import { randomBytes } from 'node:crypto';
import { expiryPresets, shareFormatLabel, shareFormats, shareMaxBytes, shareMaxMiB, type ExpiryPreset, type ShareMime } from '../contracts';
import { equalDigest, keyedDigest, normalizeEmail } from './auth';
import { database, now, sharingOrigin } from './config';
import { transaction } from './database.mjs';
import { InputError } from './http';

export const shareIdPattern = /^[A-Za-z0-9_-]{32}$/;
const shareTokenPattern = /^([A-Za-z0-9_-]{32})\.([A-Za-z0-9_-]{43})$/;
const maxSenderBytes = 100 * 1024 * 1024;
const maxStoredBytes = 512 * 1024 * 1024;
const hour = 60 * 60 * 1000;
const day = 24 * hour;

interface Share {
  id: string;
  sender: string;
  recipient: string;
  filename: string;
  mime: ShareMime;
  size: number;
  expires_at: number;
  revoked_at: number | null;
}

export function expiryAt(preset: ExpiryPreset, time: number) {
  if (preset !== '3m') {
    const amount = Number(preset.slice(0, -1));
    return time + amount * (preset.endsWith('h') ? hour : day);
  }
  const expires = new Date(time);
  const dayOfMonth = expires.getUTCDate();
  expires.setUTCDate(1);
  expires.setUTCMonth(expires.getUTCMonth() + 3);
  const lastOfMonth = new Date(expires);
  lastOfMonth.setUTCMonth(lastOfMonth.getUTCMonth() + 1, 0);
  expires.setUTCDate(Math.min(dayOfMonth, lastOfMonth.getUTCDate()));
  return expires.getTime();
}

export function statusOf(share: Pick<Share, 'expires_at' | 'revoked_at'>, time: number) {
  if (share.revoked_at !== null) return 'Revoked';
  return share.expires_at <= time ? 'Expired' : 'Active';
}

export function shareUrl(id: string) {
  return new URL(`/shared/${id}.${keyedDigest('share', id)}/`, sharingOrigin()!).href;
}

function verifiedId(token: string | undefined) {
  const match = token && shareTokenPattern.exec(token);
  if (!match || !equalDigest(match[2], keyedDigest('share', match[1]))) return null;
  return match[1];
}

function detectMime(bytes: Buffer): ShareMime | null {
  const prefix = bytes.toString('latin1', 0, 12);
  if (/^%PDF-\d\.\d/.test(prefix)) return 'application/pdf';
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (prefix.startsWith('GIF87a') || prefix.startsWith('GIF89a')) return 'image/gif';
  if (prefix.startsWith('RIFF') && prefix.slice(8) === 'WEBP') return 'image/webp';
  if (prefix.slice(4, 8) === 'ftyp' && bytes.length >= 16) {
    const boxLength = bytes.readUInt32BE(0);
    if (boxLength >= 16 && boxLength <= bytes.length && boxLength % 4 === 0) {
      if (['avif', 'avis'].includes(prefix.slice(8))) return 'image/avif';
      for (let i = 16; i < Math.min(boxLength, 128); i += 4) {
        if (['avif', 'avis'].includes(bytes.toString('latin1', i, i + 4))) return 'image/avif';
      }
    }
  }
  return null;
}

export function filenameForDownload(filename: string) {
  const ascii = filename.replace(/[^A-Za-z0-9_.() -]/g, '_');
  const encoded = encodeURIComponent(filename).replace(/['()*]/g, (value) => `%${value.charCodeAt(0).toString(16).toUpperCase()}`);
  return `filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

export async function prepareShare(form: FormData) {
  const file = form.get('file');
  const recipient = normalizeEmail(form.get('recipient'));
  const preset = form.get('expiry');
  if (!recipient || form.getAll('recipient').length !== 1) throw new InputError('Enter one valid recipient email.', 400);
  if (typeof preset !== 'string' || !Object.hasOwn(expiryPresets, preset)) throw new InputError('Choose one of the listed expirations.');
  if (!(file instanceof File) || !file.size || form.getAll('file').length !== 1) throw new InputError('Choose one PDF or image to share.');
  if (file.size > shareMaxBytes) throw new InputError(`Choose a file up to ${shareMaxMiB} MB.`, 413);

  const filename = file.name.toWellFormed().normalize('NFC').replace(/[\p{Cc}\p{Cf}/\\]/gu, '_').trim();
  if (!filename || filename === '.' || filename === '..' || filename.length > 180) throw new InputError('Choose a file with a filename up to 180 characters.');
  const content = Buffer.from(await file.arrayBuffer());
  const mime = detectMime(content);
  if (!mime || !shareFormats[mime].some((extension) => filename.toLowerCase().endsWith(extension))) {
    throw new InputError(`Choose a valid ${shareFormatLabel} file with a matching filename extension.`, 415);
  }
  return { filename, content, mime, recipient, preset: preset as ExpiryPreset };
}

export function createShare(sender: string, { recipient, filename, mime, preset, content }: Awaited<ReturnType<typeof prepareShare>>) {
  const id = randomBytes(24).toString('base64url');
  const db = database();
  const time = now();
  const expiry = expiryAt(preset, time);
  const link = shareUrl(id);
  transaction(db, () => {
    const usage = db.prepare(`SELECT COALESCE(SUM(s.size), 0) AS total,
      COALESCE(SUM(CASE WHEN s.sender = ? THEN s.size ELSE 0 END), 0) AS sender
      FROM shared_objects o JOIN shares s ON s.id = o.share_id`).get(sender)!;
    if (Number(usage.sender) + content.length > maxSenderBytes) {
      throw new InputError('Your shared files reached the storage limit. Revoke a link to free space and try again.', 413);
    }
    if (Number(usage.total) + content.length > maxStoredBytes) throw new InputError('Sharing storage is full. Try again later.', 503);
    db.prepare(`INSERT INTO shares (id, sender, recipient, filename, mime, size, created_at, expires_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(id, sender, recipient, filename, mime, content.length, time, expiry);
    db.prepare('INSERT INTO shared_objects (share_id, content) VALUES (?, ?)').run(id, content);
  });
  return { id, link, expiresAt: new Date(expiry).toISOString() };
}

export function listShares(sender: string, before?: string) {
  const db = database();
  const rows = before && shareIdPattern.test(before) ? db.prepare(`SELECT id, recipient, filename, expires_at, revoked_at
    FROM shares WHERE sender = ? AND (created_at, id) < (SELECT created_at, id FROM shares WHERE sender = ? AND id = ?)
    ORDER BY created_at DESC, id DESC LIMIT 51`).all(sender, sender, before) :
    db.prepare(`SELECT id, recipient, filename, expires_at, revoked_at FROM shares WHERE sender = ?
      ORDER BY created_at DESC, id DESC LIMIT 51`).all(sender);
  return rows as unknown as Pick<Share, 'id' | 'recipient' | 'filename' | 'expires_at' | 'revoked_at'>[];
}

export function shareForSender(sender: string, id: string | null) {
  if (!id || !shareIdPattern.test(id)) return null;
  const share = database().prepare(`SELECT id, expires_at FROM shares
    WHERE sender = ? AND id = ? AND expires_at > ? AND revoked_at IS NULL`).get(sender, id, now());
  return share as { id: string; expires_at: number } | undefined ?? null;
}

export function revokeShare(sender: string, id: string) {
  if (!shareIdPattern.test(id)) return false;
  const db = database();
  const time = now();
  return transaction(db, () => {
    const row = db.prepare('SELECT expires_at, revoked_at FROM shares WHERE sender = ? AND id = ?').get(sender, id);
    if (!row) return false;
    if (row.revoked_at === null && Number(row.expires_at) > time) {
      db.prepare('UPDATE shares SET revoked_at = ? WHERE id = ?').run(time, id);
      db.prepare('DELETE FROM shared_objects WHERE share_id = ?').run(id);
    }
    return true;
  });
}

export function recipientShare(email: string, token: string | undefined, includeContent: boolean) {
  const id = verifiedId(token);
  if (!id) return null;
  const common = `FROM shares s JOIN shared_objects o ON o.share_id = s.id
    WHERE s.id = ? AND s.recipient = ? AND s.expires_at > ? AND s.revoked_at IS NULL`;
  const row = database().prepare(includeContent ? `SELECT s.*, o.content ${common}` : `SELECT s.* ${common}`).get(id, email, now());
  return row as unknown as (Share & { content?: Uint8Array }) | undefined ?? null;
}

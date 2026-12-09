// @ts-check
import { chmodSync, closeSync, constants, lstatSync, openSync, realpathSync, statSync } from 'node:fs';
import { isAbsolute, join, relative, sep } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

/** @param {string} root @param {string} path */
function inside(root, path) {
  const suffix = relative(root, path);
  return suffix === '' || (!isAbsolute(suffix) && suffix !== '..' && !suffix.startsWith(`..${sep}`));
}

/** @param {string | undefined} directory */
export function openDatabase(directory) {
  if (!directory || !isAbsolute(directory)) throw new Error('SHARING_DATA_DIR must be an absolute path.');
  const path = realpathSync(directory);
  // The source module and Astro's standalone server chunk are three directories below the release root.
  const release = fileURLToPath(new URL('../../../', import.meta.url));
  if ([directory, path].some((candidate) =>
    inside(release, candidate) ||
    candidate.split(sep).some((part) => ['hbuilds', 'public', 'public_html', 'www', 'htdocs'].includes(part.toLowerCase()))
  )) throw new Error('SHARING_DATA_DIR must be outside the release and public directories.');
  const directoryStat = statSync(path);
  if (!directoryStat.isDirectory() || (directoryStat.mode & 0o077) !== 0) {
    throw new Error('SHARING_DATA_DIR must be a private directory with permissions 0700.');
  }

  const databasePath = join(path, 'sharing.sqlite');
  closeSync(openSync(databasePath, constants.O_CREAT | constants.O_NOFOLLOW | constants.O_WRONLY, 0o600));
  if (!lstatSync(databasePath).isFile()) throw new Error('Sharing database must be a regular file.');
  chmodSync(databasePath, 0o600);
  const db = new DatabaseSync(databasePath);
  db.exec(`
    PRAGMA busy_timeout = 2000;
    PRAGMA secure_delete = ON;
    CREATE TABLE IF NOT EXISTS challenges (
      id TEXT PRIMARY KEY, email TEXT NOT NULL, digest TEXT NOT NULL,
      expires_at INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0
    ) STRICT;
    CREATE TABLE IF NOT EXISTS sessions (
      digest TEXT PRIMARY KEY, email TEXT NOT NULL, expires_at INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS rate_limits (
      key TEXT PRIMARY KEY, expires_at INTEGER NOT NULL, count INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS shares (
      id TEXT PRIMARY KEY, sender TEXT NOT NULL, recipient TEXT NOT NULL,
      filename TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL,
      created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, revoked_at INTEGER
    ) STRICT;
    CREATE INDEX IF NOT EXISTS shares_sender ON shares(sender, created_at DESC);
    CREATE INDEX IF NOT EXISTS shares_expiry ON shares(expires_at);
    CREATE TABLE IF NOT EXISTS shared_objects (
      share_id TEXT PRIMARY KEY REFERENCES shares(id) ON DELETE CASCADE,
      content BLOB NOT NULL
    ) STRICT;
  `);
  return db;
}

/** @template T @param {DatabaseSync} db @param {() => T} work */
export function transaction(db, work) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

/** @param {DatabaseSync} db @param {number} now */
export function cleanup(db, now) {
  let deleted = 0;
  let batch;
  do {
    batch = Number(db.prepare(`DELETE FROM shared_objects WHERE share_id IN (
      SELECT s.id FROM shares s JOIN shared_objects o ON o.share_id = s.id
      WHERE s.expires_at <= ? OR s.revoked_at IS NOT NULL LIMIT 10
    )`).run(now).changes);
    deleted += batch;
  } while (batch === 10);

  const retentionCutoff = now - 30 * 24 * 60 * 60 * 1000;
  db.prepare(`DELETE FROM shares WHERE COALESCE(revoked_at, expires_at) <= ?
    AND id NOT IN (SELECT share_id FROM shared_objects)`).run(retentionCutoff);
  for (const table of ['challenges', 'sessions', 'rate_limits']) {
    db.prepare(`DELETE FROM ${table} WHERE expires_at <= ?`).run(now);
  }
  return deleted;
}

/**
 * @file backupFileUtils — low-level file, checksum, format, and SQLite swap helpers for backups.
 */
import { createHash } from 'crypto'
import {
  existsSync,
  mkdirSync,
  openSync,
  readSync,
  closeSync,
  statSync,
  unlinkSync,
  renameSync,
  writeFileSync
} from 'fs'
import { join, dirname, resolve } from 'path'
import AdmZip from 'adm-zip'
import Database from 'better-sqlite3'

/**
 * Resolve default documents directory if running in Electron environment.
 */
export function defaultDocumentsDir(): string | undefined {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { app } = require('electron')
    if (app && typeof app.getPath === 'function') {
      const dir = join(app.getPath('userData'), 'documents')
      if (!existsSync(dir)) {
        mkdirSync(dir, { recursive: true })
      }
      return dir
    }
  } catch {
    /* non-electron environment or test mode */
  }
  return undefined
}

/**
 * Compute SHA-256 hex digest of a file using 64KB chunks.
 * Used by FR-BAK-06 for backup integrity verification without loading large ZIPs into memory.
 */
export function computeChecksum(filePath: string): string {
  const hash = createHash('sha256')
  const fd = openSync(filePath, 'r')
  const buffer = Buffer.alloc(64 * 1024)
  let bytesRead = 0
  try {
    while ((bytesRead = readSync(fd, buffer, 0, buffer.length, null)) > 0) {
      hash.update(buffer.subarray(0, bytesRead))
    }
  } finally {
    closeSync(fd)
  }
  return hash.digest('hex')
}

/**
 * Recompute a file's SHA-256 and compare against an expected hex digest.
 * Exported so callers (IPC layer) can verify an arbitrary on-disk file without duplicating logic.
 * Returns true when `expected` is absent (no stored checksum to compare against — legacy rows).
 */
export function verifyFileChecksum(filePath: string, expected: string | null | undefined): boolean {
  if (!expected) return true
  try {
    return computeChecksum(filePath) === expected
  } catch {
    return false
  }
}

/** SQLite 3 database file magic: "SQLite format 3\0" (16 bytes). */
const SQLITE_MAGIC = Buffer.from('SQLite format 3\0', 'utf8')

/** ZIP archive magic (PK\x03\x04 — also matches empty-ish variants). */
const ZIP_MAGIC = Buffer.from([0x50, 0x4b, 0x03, 0x04])

/**
 * Detect a file's true format by reading its first bytes — never trust the extension.
 * Used by restore to discriminate the ZIP path from the legacy raw-SQLite path.
 * Returns 'zip' | 'sqlite' | 'unknown'.
 */
export function detectBackupFormat(filePath: string): 'zip' | 'sqlite' | 'unknown' {
  const fd = openSync(filePath, 'r')
  const head = Buffer.alloc(16)
  try {
    const n = readSync(fd, head, 0, head.length, 0)
    if (n >= 4 && head.subarray(0, 4).equals(ZIP_MAGIC)) return 'zip'
    if (n >= 16 && head.subarray(0, 16).equals(SQLITE_MAGIC)) return 'sqlite'
    return 'unknown'
  } finally {
    closeSync(fd)
  }
}

/**
 * Open `candidatePath` read-only and run `PRAGMA integrity_check`.
 * INTENT: Reject a corrupt/valid-but-damaged SQLite file BEFORE we swap it into place.
 * DECISION: Throws `Error('BACKUP_DB_CORRUPT')` on any non-`ok` result so the IPC layer can map it
 *           to a machine-readable code.
 */
export function assertSqliteIntegrity(candidatePath: string): void {
  const probe = new Database(candidatePath, { readonly: true, fileMustExist: true })
  try {
    const row = probe.pragma('integrity_check', { simple: true })
    if (row !== 'ok') {
      throw new Error('BACKUP_DB_CORRUPT')
    }
  } finally {
    probe.close()
  }
}

/**
 * Atomically swap a staged DB file into the live `dbPath`, working around the Windows constraint
 * that an open file cannot be renamed over.
 *
 * INTENT: The caller has already extracted + integrity-checked `stagingPath` (in the SAME directory
 *         as `dbPath`, so the rename is same-volume and atomic). If `db` currently holds `dbPath`
 *         open, close it first so the rename succeeds. The previous implementation wrote over the
 *         open file and relied on a restart — under Windows that can fail or leave a torn file.
 *
 * CONSTRAINT: After closing `db`, the connection object is dead (better-sqlite3 has no reopen).
 *             The caller MUST restart the process to pick up the new data. The IPC layer already
 *             signals `requiresRestart: true`; the existing `app:relaunch` handler honors it.
 *
 * ROLLBACK: The pre-swap file is renamed to `${dbPath}.bak`. If the rename fails, we restore the
 *           backup so the app is never left without a usable DB on disk.
 *
 * @returns `{ closedLive: boolean }` — true when the live connection was closed (caller MUST restart).
 *          False in test mode, where `db` is bound to a different file than `dbPath`.
 */
export function swapDatabaseFile(
  db: Database.Database,
  dbPath: string,
  stagingPath: string
): { closedLive: boolean } {
  const resolvedDbPath = resolve(dbPath)
  const resolvedStagingPath = resolve(stagingPath)
  const dbBakPath = `${resolvedDbPath}.bak`

  // Detect whether the passed connection is bound to dbPath (production) or a different file
  // (unit tests pass a stand-in fakeDbPath + a real `db` on another file).
  const list = db.pragma('database_list') as { name: string; file: string }[]
  const mainRow = list.find((r) => r.name === 'main')
  const closedLive = mainRow?.file === resolvedDbPath

  if (closedLive) {
    db.close()
  }

  // Preserve the current file as .bak for rollback. Remove any stale .bak first.
  try {
    unlinkSync(dbBakPath)
  } catch {
    /* no stale .bak — fine */
  }
  if (existsSync(resolvedDbPath)) {
    renameSync(resolvedDbPath, dbBakPath)
  }

  try {
    renameSync(resolvedStagingPath, resolvedDbPath)
  } catch (swapErr) {
    // Rollback: restore the old file before propagating.
    if (existsSync(dbBakPath)) {
      renameSync(dbBakPath, resolvedDbPath)
    }
    throw swapErr
  }

  return { closedLive }
}

/**
 * Format a file size in KB from bytes.
 */
export function fileSizeKB(filePath: string): number {
  try {
    return Math.round(statSync(filePath).size / 1024)
  } catch {
    return 0
  }
}

/** In-memory staged document: relative path under the documents dir → file bytes. */
export interface StagedDocument {
  relPath: string
  data: Buffer
}

/**
 * Extract the `documents/` subtree of a ZIP into an in-memory list of staged documents.
 * INTENT: Stage in memory first so we can validate the DB BEFORE writing any documents to disk —
 *         a corrupt DB aborts before the documents directory is touched.
 */
export function stageDocumentsFromZip(zip: AdmZip): StagedDocument[] {
  const staged: StagedDocument[] = []
  for (const entry of zip.getEntries()) {
    const normName = entry.entryName.replace(/\\/g, '/')
    if (!entry.isDirectory && normName.startsWith('documents/')) {
      const relPath = normName.substring('documents/'.length)
      if (relPath) {
        staged.push({ relPath, data: entry.getData() })
      }
    }
  }
  return staged
}

/** Write staged documents into `targetDocsDir`, creating subfolders as needed. */
export function writeStagedDocuments(targetDocsDir: string, staged: StagedDocument[]): void {
  if (staged.length === 0) return
  if (!existsSync(targetDocsDir)) {
    mkdirSync(targetDocsDir, { recursive: true })
  }
  for (const doc of staged) {
    const destFilePath = join(targetDocsDir, doc.relPath)
    const destFolder = dirname(destFilePath)
    if (!existsSync(destFolder)) {
      mkdirSync(destFolder, { recursive: true })
    }
    writeFileSync(destFilePath, doc.data)
  }
}

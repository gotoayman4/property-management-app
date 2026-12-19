/**
 * @file backupService — core backup/restore operations (SRS Module 11, FR-BAK-01 through FR-BAK-07).
 *
 * INTENT: Provide the ONLY place where database backup, restore, and integrity operations run.
 *         Uses wal_checkpoint + fs.copyFileSync for reliable offline backups — no external tools.
 *
 * CONSTRAINTS:
 *   - FR-BAK-06: every backup is SHA-256 checksummed; verify before restore.
 *   - BR-12: auto-backup uses a FIFO retention policy (max_backup_count, default 10).
 *   - BR-09: backup_failed notification is created on failure (the caller handles notification insertion).
 *   - Pre-restore: an emergency backup is always created before overwriting current data (SRS §16).
 *
 * DECISION: Functions accept `db` as a parameter so the module is unit-testable against in-memory
 *           DB + temp directories (mirrors ledgerService.ts pattern).
 */

import { existsSync, mkdirSync, copyFileSync, unlinkSync, writeFileSync, readdirSync } from 'fs'
import { join, basename, dirname, resolve } from 'path'
import AdmZip from 'adm-zip'
import Database from 'better-sqlite3'
import { logger } from '../utils/logger'
import {
  assertSqliteIntegrity,
  computeChecksum,
  defaultDocumentsDir,
  detectBackupFormat,
  fileSizeKB,
  stageDocumentsFromZip,
  swapDatabaseFile,
  writeStagedDocuments,
  type StagedDocument
} from './backupFileUtils'

export { detectBackupFormat, verifyFileChecksum } from './backupFileUtils'
export { deleteBackup, pruneOldBackups } from './backupRetention'

// Reserved for auto-backup interval enforcement (BR-12 guard).
// const MIN_AUTO_BACKUP_INTERVAL_HOURS = 1

/** Backup log row returned by listBackups. */
export interface BackupLogRow {
  id: number
  backup_file_path: string
  backup_type: 'manual' | 'automatic' | 'pre_restore'
  backup_content: 'database-only' | 'full'
  file_size_kb: number | null
  checksum: string | null
  is_verified: number
  status: 'success' | 'failed'
  error_message: string | null
  created_at: string
}

/** Result of a backup operation. */
export interface BackupResult {
  success: boolean
  filePath: string | null
  checksum: string | null
  error?: string
}

/**
 * Create a backup of the SQLite database, optionally including uploaded documents.
 *
 * 1. Checkpoints the WAL so the .db file is fully self-contained.
 * 2. Bundles database.db (always) and optionally uploaded documents into a timestamped ZIP.
 * 3. Computes SHA-256 checksum.
 * 4. Logs the operation to backup_log with backup_content ('database-only' | 'full').
 *
 * FR-BAK-01, FR-BAK-03, FR-BAK-06, FR-BAK-07.
 * INTENT: 'database-only' backups skip documents for speed (~1s vs potentially minutes).
 *         'full' backups include documents for complete disaster recovery.
 *
 * @param content - 'full' includes documents, 'database-only' skips them (default 'full' for backward compat).
 */
export function createBackup(
  db: Database.Database,
  backupDir: string,
  type: 'manual' | 'automatic' | 'pre_restore',
  dbPath: string,
  documentsDir?: string,
  content: 'database-only' | 'full' = 'full'
): BackupResult {
  try {
    if (!dbPath) {
      return {
        success: false,
        filePath: null,
        checksum: null,
        error: 'Could not resolve database path'
      }
    }

    // Ensure backup directory exists
    if (!existsSync(backupDir)) {
      mkdirSync(backupDir, { recursive: true })
    }

    // Flush WAL to main DB file so the copy is consistent
    db.pragma('wal_checkpoint(TRUNCATE)')

    // Build a timestamped filename: Backup_YYYY-MM-DD_HHmmssmsms.zip
    // CAVEAT: Without milliseconds, rapid successive backups (e.g. quick-backup + full backup)
    // within the same second produce identical filenames and silently overwrite each other on disk.
    const now = new Date()
    const pad = (n: number): string => String(n).padStart(2, '0')
    const timestamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}${String(now.getMilliseconds()).padStart(3, '0')}`
    const fileName = `Backup_${timestamp}.zip`
    const destPath = join(backupDir, fileName)

    const zip = new AdmZip()

    // Add SQLite database as database.db
    zip.addLocalFile(dbPath, '', 'database.db')

    // Add documents only for full backups — database-only backups skip them for speed
    if (content === 'full') {
      // Add documents folder if it exists
      const targetDocsDir = documentsDir ?? defaultDocumentsDir()
      if (targetDocsDir && existsSync(targetDocsDir)) {
        try {
          const files = readdirSync(targetDocsDir)
          if (files.length > 0) {
            zip.addLocalFolder(targetDocsDir, 'documents')
          }
        } catch (err) {
          logger.warn(
            'backupService',
            'Failed to add documents folder to backup',
            err instanceof Error ? err : undefined
          )
        }
      }

      // Add any documents referenced in DB that might live elsewhere
      try {
        const docRows = db
          .prepare('SELECT file_path FROM documents WHERE file_path IS NOT NULL')
          .all() as { file_path: string }[]
        for (const row of docRows) {
          if (row.file_path && existsSync(row.file_path)) {
            const fileBase = basename(row.file_path)
            const zipPath = `documents/${fileBase}`
            if (!zip.getEntry(zipPath)) {
              zip.addLocalFile(row.file_path, 'documents', fileBase)
            }
          }
        }
      } catch {
        /* best-effort */
      }
    }

    zip.writeZip(destPath)

    // Compute checksum
    const checksum = computeChecksum(destPath)

    // Log to backup_log
    db.prepare(
      `INSERT INTO backup_log (backup_file_path, backup_type, backup_content, file_size_kb, checksum, is_verified, status)
       VALUES (?, ?, ?, ?, ?, 1, 'success')`
    ).run(destPath, type, content, fileSizeKB(destPath), checksum)

    return { success: true, filePath: destPath, checksum }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    // Log failure
    try {
      db.prepare(
        `INSERT INTO backup_log (backup_file_path, backup_type, backup_content, file_size_kb, checksum, is_verified, status, error_message)
         VALUES (?, ?, 'full', NULL, NULL, 0, 'failed', ?)`
      ).run(join(backupDir, 'failed_attempt'), type, msg)
    } catch {
      /* best-effort logging */
    }

    return { success: false, filePath: null, checksum: null, error: msg }
  }
}

/**
 * List all backup log entries sorted by most recent first (FR-BAK-07).
 */
export function listBackups(db: Database.Database): BackupLogRow[] {
  return db.prepare('SELECT * FROM backup_log ORDER BY created_at DESC').all() as BackupLogRow[]
}

/**
 * Verify a backup file's integrity by recomputing its SHA-256 checksum
 * and comparing against the stored value (FR-BAK-06).
 */
export function verifyBackup(
  db: Database.Database,
  backupId: number
): { valid: boolean; error?: string } {
  const row = db.prepare('SELECT * FROM backup_log WHERE id = ?').get(backupId) as
    BackupLogRow | undefined
  if (!row) return { valid: false, error: 'Backup record not found' }
  if (!existsSync(row.backup_file_path))
    return { valid: false, error: 'Backup file not found on disk' }

  try {
    const currentChecksum = computeChecksum(row.backup_file_path)
    if (row.checksum && currentChecksum !== row.checksum) {
      return { valid: false, error: 'Checksum mismatch — file may be corrupted' }
    }
    // Update verification flag
    db.prepare('UPDATE backup_log SET is_verified = 1 WHERE id = ?').run(backupId)
    return { valid: true }
  } catch (err) {
    return { valid: false, error: err instanceof Error ? err.message : String(err) }
  }
}

/**
 * Result of a restore operation.
 * @property `closedLive` — true when the live DB connection was closed during the swap. The caller
 *           MUST restart the process (the existing `app:relaunch` handler does this). False in test
 *           mode where `db` is bound to a different file than `dbPath`.
 */
export interface RestoreResult {
  success: boolean
  emergencyBackupPath: string | null
  closedLive?: boolean
  error?: string
}

/**
 * Restore database and uploaded documents from a backup.
 *
 * SAFE-RESTORE FLOW (B1 hardening):
 *   1. Verify backup SHA-256 checksum.
 *   2. Create a pre-restore emergency backup of the CURRENT state.
 *   3. PREPARE the candidate DB into a same-directory staging file (never write over the live file).
 *   4. INTEGRITY-CHECK the staging DB via `PRAGMA integrity_check` (rejects corrupt archives).
 *   5. Stage any documents IN MEMORY (so a failed DB swap leaves documents untouched).
 *   6. COMMIT: atomically swap the staging file into place (closing the live connection first),
 *      then write the staged documents.
 *
 * Discriminates ZIP vs legacy raw-SQLite backups by MAGIC BYTES — a corrupt zip never silently
 * falls through to the legacy path.
 *
 * FR-BAK-05, SRS §16 pre-restore safety backup.
 *
 * @returns `closedLive: true` when the live connection was closed — caller MUST restart the process.
 */
export function restoreFromBackup(
  db: Database.Database,
  backupId: number,
  backupDir: string,
  dbPath: string,
  documentsDir?: string
): RestoreResult {
  let stagingPath: string | null = null

  try {
    const row = db.prepare('SELECT * FROM backup_log WHERE id = ?').get(backupId) as
      BackupLogRow | undefined
    if (!row) return { success: false, emergencyBackupPath: null, error: 'Backup record not found' }
    if (!existsSync(row.backup_file_path)) {
      return { success: false, emergencyBackupPath: null, error: 'Backup file not found on disk' }
    }

    // 1. Verify integrity by SHA-256 checksum.
    const currentChecksum = computeChecksum(row.backup_file_path)
    if (row.checksum && currentChecksum !== row.checksum) {
      return {
        success: false,
        emergencyBackupPath: null,
        error: 'Checksum mismatch — backup may be corrupted'
      }
    }

    const targetDocsDir = documentsDir ?? defaultDocumentsDir()

    // 2. Pre-restore emergency backup of the CURRENT state (SRS §16).
    db.pragma('wal_checkpoint(TRUNCATE)')
    const emergencyResult = createBackup(db, backupDir, 'pre_restore', dbPath, targetDocsDir)
    const emergencyPath = emergencyResult.filePath

    // 3-4. PREPARE + INTEGRITY-CHECK the candidate DB into a staging file in the SAME directory
    //      as dbPath, so the commit rename is same-volume and atomic.
    stagingPath = join(dirname(resolve(dbPath)), `.restore-staging-${Date.now()}.db`)
    const format = detectBackupFormat(row.backup_file_path)
    let stagedDocs: StagedDocument[] = []

    if (format === 'zip') {
      // ZIP path — may throw on a corrupt-but-identifiable archive. We do NOT fall back silently.
      const zip = new AdmZip(row.backup_file_path)
      const dbEntry = zip.getEntry('database.db')
      if (!dbEntry) {
        return {
          success: false,
          emergencyBackupPath: emergencyPath,
          error: 'BACKUP_MISSING_DATABASE_ENTRY'
        }
      }
      writeFileSync(stagingPath, dbEntry.getData())

      // Stage documents in memory (full backup) or pull from the latest full backup (db-only).
      const hasDocuments = zip.getEntries().some((e) => {
        const norm = e.entryName.replace(/\\/g, '/')
        return !e.isDirectory && norm.startsWith('documents/')
      })

      if (hasDocuments) {
        stagedDocs = stageDocumentsFromZip(zip)
      } else {
        // Database-only backup — recover documents from the latest successful full backup.
        const latestFull = db
          .prepare(
            `SELECT backup_file_path FROM backup_log
             WHERE backup_content = 'full' AND status = 'success'
               AND backup_type != 'pre_restore'
               AND id != ? AND backup_file_path != ?
             ORDER BY created_at DESC LIMIT 1`
          )
          .get(backupId, row.backup_file_path) as { backup_file_path: string } | undefined

        if (latestFull && existsSync(latestFull.backup_file_path)) {
          // Best-effort: a failure here leaves stagedDocs empty — DB still restores.
          try {
            stagedDocs = stageDocumentsFromZip(new AdmZip(latestFull.backup_file_path))
          } catch {
            /* documents recovery is non-critical compared to DB */
          }
        }
      }
    } else if (format === 'sqlite') {
      // Legacy raw-SQLite backup. Copy to staging rather than over the live file.
      copyFileSync(row.backup_file_path, stagingPath)
    } else {
      return {
        success: false,
        emergencyBackupPath: emergencyPath,
        error: 'BACKUP_FORMAT_UNKNOWN'
      }
    }

    // 4. Integrity-check the staging DB. A non-'ok' result means the archive was structurally
    //    parseable but the DB content is damaged — reject before touching the live file.
    assertSqliteIntegrity(stagingPath)

    // 6. COMMIT: atomic swap (closes the live connection if it owns dbPath), then write documents.
    const swapResult = swapDatabaseFile(db, dbPath, stagingPath)
    stagingPath = null // ownership transferred to dbPath by the rename

    if (targetDocsDir && stagedDocs.length > 0) {
      writeStagedDocuments(targetDocsDir, stagedDocs)
    }

    return { success: true, emergencyBackupPath: emergencyPath, closedLive: swapResult.closedLive }
  } catch (err) {
    // Clean up the staging file if the swap never consumed it.
    if (stagingPath && existsSync(stagingPath)) {
      try {
        unlinkSync(stagingPath)
      } catch {
        /* best-effort cleanup */
      }
    }
    const msg = err instanceof Error ? err.message : String(err)
    return { success: false, emergencyBackupPath: null, error: msg }
  }
}

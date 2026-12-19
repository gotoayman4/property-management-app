/**
 * @file backupRetention — FIFO pruning and single-record deletion for backup logs.
 */
import { existsSync, unlinkSync } from 'fs'
import Database from 'better-sqlite3'
import { logger } from '../utils/logger'

/**
 * Delete old backups beyond the retention limit (FIFO policy).
 * Also removes the corresponding files from disk.
 *
 * FR-BAK-04, BR-12.
 */
export function pruneOldBackups(
  db: Database.Database,
  maxCount: number
): { deleted: number; errors: string[] } {
  const errors: string[] = []
  let deleted = 0

  const allBackups = db
    .prepare(
      "SELECT id, backup_file_path FROM backup_log WHERE status = 'success' ORDER BY created_at DESC"
    )
    .all() as { id: number; backup_file_path: string }[]

  if (allBackups.length <= maxCount) return { deleted: 0, errors: [] }

  const toPrune = allBackups.slice(maxCount)
  for (const backup of toPrune) {
    try {
      // Remove file from disk
      if (existsSync(backup.backup_file_path)) {
        unlinkSync(backup.backup_file_path)
      }
    } catch (err) {
      errors.push(
        `Failed to delete file ${backup.backup_file_path}: ${err instanceof Error ? err.message : String(err)}`
      )
    }
    // Remove from DB
    db.prepare('DELETE FROM backup_log WHERE id = ?').run(backup.id)
    deleted++
  }

  return { deleted, errors }
}

/**
 * Delete a single backup record and its on-disk file.
 *
 * INTENT: Per-row deletion for the Backup page's row actions. Unlike `pruneOldBackups` (which
 *         removes by FIFO retention), this deletes a user-chosen entry regardless of age or type.
 *
 * CONSTRAINT:
 *   - Best-effort file removal: if the file is already gone (manual cleanup, moved folder), the
 *     DB row is still deleted — we don't fail the whole operation over a missing file.
 *   - Pre-restore emergency backups can also be deleted this way; deletion is not limited to
 *     `status = 'success'` rows, since failed entries and pre-restore snapshots may also need
 *     cleanup.
 *
 * @returns `{ success, error? }` — `success` is false only when the record doesn't exist or the
 *          DB write itself fails. Missing files do NOT count as failure.
 */
export function deleteBackup(
  db: Database.Database,
  backupId: number
): { success: boolean; error?: string } {
  const row = db.prepare('SELECT backup_file_path FROM backup_log WHERE id = ?').get(backupId) as
    { backup_file_path: string } | undefined
  if (!row) return { success: false, error: 'Backup record not found' }

  try {
    if (row.backup_file_path && existsSync(row.backup_file_path)) {
      unlinkSync(row.backup_file_path)
    }
  } catch (err) {
    // Best-effort: log and continue. We still want to delete the DB row so the list reflects
    // the user's intent — a stranded file on disk is recoverable manually; a stranded row is not.
    logger.warn('backupService', `Failed to delete backup file ${row.backup_file_path}`, err)
  }

  db.prepare('DELETE FROM backup_log WHERE id = ?').run(backupId)
  return { success: true }
}

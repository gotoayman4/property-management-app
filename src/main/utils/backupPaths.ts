import { join } from 'path'
import type { Database } from 'better-sqlite3'
import { app } from 'electron'

/** Resolve the effective backup directory: configured path wins, else Documents fallback. */
export function resolveBackupDir(configuredPath: string | null | undefined): string {
  const trimmed = configuredPath?.trim()
  if (trimmed) return trimmed
  return join(app.getPath('documents'), 'PropertyManager', 'Backups')
}

/** Load settings.backup_path and resolve the effective backup directory. */
export function resolveConfiguredBackupDir(db: Database): string {
  const settings = db.prepare('SELECT backup_path FROM settings WHERE id = 1').get() as
    { backup_path: string | null } | undefined
  return resolveBackupDir(settings?.backup_path)
}

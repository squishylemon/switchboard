// Where a project's outreach is kept: one file per project, encrypted as a whole with the key the
// system keeps for Switchboard. Not only the tokens: an agent can write files, so an approval or
// "send by itself" in a file it can read and change would be worth nothing.
import { safeStorage } from 'electron'
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, writeSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'

const NO_KEY = 'This computer has no safe place for keys, so Switchboard doesn’t store any and can’t connect accounts.'

/** Why nothing can be stored here, or null. */
export async function noVault(): Promise<string | null> {
  if (!(await safeStorage.isAsyncEncryptionAvailable())) return NO_KEY
  // Without a password manager, Chromium "encrypts" on Linux with a password everybody knows.
  if (process.platform === 'linux' && ['basic_text', 'unknown'].includes(safeStorage.getSelectedStorageBackend())) return `${NO_KEY} Install and unlock GNOME Keyring or KWallet, then start Switchboard again.`
  return null
}

/** What's in the file, or null when there is none. Throws when it can't be read. */
export async function unlock<T>(file: string): Promise<T | null> {
  if (!existsSync(file)) return null
  const { result } = await safeStorage.decryptStringAsync(readFileSync(file))
  return JSON.parse(result) as T
}

/** Write it so that it's on the disk when this returns, and never half. */
export async function lock(file: string, data: unknown): Promise<void> {
  const bytes = await safeStorage.encryptStringAsync(JSON.stringify(data))
  mkdirSync(dirname(file), { recursive: true })
  const tmp = `${file}.tmp`
  const fd = openSync(tmp, 'w', 0o600)
  try {
    writeSync(fd, bytes)
    fsyncSync(fd)
  } finally {
    closeSync(fd)
  }
  // On Windows, a virus scanner or a backup can hold the file for a moment.
  for (let left = 10; ; left--) {
    try {
      return renameSync(tmp, file)
    } catch (e) {
      if (!left) throw e
      await new Promise((done) => setTimeout(done, 30))
    }
  }
}

/** With what a write that was cut off left, and what was put aside because it couldn't be read: the keys are in there, too. */
export function forget(file: string): void {
  rmSync(file, { force: true })
  if (!existsSync(dirname(file))) return
  const name = basename(file)
  for (const f of readdirSync(dirname(file))) if (f === `${name}.tmp` || f.startsWith(`${name}.broken-`)) rmSync(join(dirname(file), f), { force: true })
}

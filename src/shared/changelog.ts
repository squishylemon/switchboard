// Reads CHANGELOG.md: for the window that opens after an update (WhatsNew.tsx), and for the notes on a
// GitHub release (scripts/release-notes.mjs, which Node runs as it is, so no imports here).
//
// Every version is a `## 0.3.0` heading. A `### ` part that ends in "(not in Lite)" is about something
// Switchboard Lite doesn't have, so there it's left out.

export interface ChangelogVersion {
  version: string
  /** Markdown, without the version's own heading. */
  text: string
}

const NOT_IN_LITE = /\s*\(not in Lite\)\s*$/

/** All versions, newest first. */
export function readChangelog(md: string, lite: boolean): ChangelogVersion[] {
  return md
    .replace(/\r\n/g, '\n')
    .split(/^## (?=\d)/m)
    .slice(1)
    .map((part) => {
      const [head, ...rest] = part.split('\n')
      const text = rest
        .join('\n')
        .split(/^(?=### )/m)
        .filter((p) => !lite || !NOT_IN_LITE.test(p.split('\n')[0]))
        .map((p) => p.replace(/^### .*/, (h) => h.replace(NOT_IN_LITE, '')))
        .join('')
      return { version: head.trim().split(/\s/)[0], text: text.trim() }
    })
}

/** The versions to list in the app. In Lite, those with nothing for it are left out. */
export function listedChanges(md: string, lite: boolean): ChangelogVersion[] {
  return readChangelog(md, lite).filter((v) => !lite || v.text)
}

/** Whether version `a` comes after `b`. Nightlies count as the version they lead up to. */
export function isNewer(a: string, b: string): boolean {
  const parts = (v: string) => v.split('-')[0].split('.').map((n) => Number(n) || 0)
  const [x, y] = [parts(a), parts(b)]
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0)
  return false
}

/** What changed in `to` since `from` ('' when that isn't known: just `to`'s own changes). */
export function changesSince(md: string, lite: boolean, from: string, to: string): ChangelogVersion[] {
  return listedChanges(md, lite).filter((v) => !isNewer(v.version, to) && (from ? isNewer(v.version, from) : !isNewer(to, v.version)))
}

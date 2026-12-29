import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'

const isWin = process.platform === 'win32'

/**
 * In the environment of every CLI process of ours, and so of all it starts. What Git's bash runs in the
 * background is often left without its parent, and this is how it's still found.
 */
export const CLI_MARK = { SWITCHBOARD_CLI: randomUUID() }

/**
 * Add-Tree finds what our processes started, and Stop-Held ends what was found.
 * Windows gives the number of a process that ended to a new one, and whatever the old one had started then seems
 * to belong to that. So a child has to be younger than its parent, which `taskkill /T` doesn't promise to check. An open
 * handle keeps a number from being given away until the end.
 */
const TREE = `
$ErrorActionPreference = 'SilentlyContinue'
$roots = @($env:SB_ROOTS -split ' ' | ? { $_ } | % { [int]$_ })
$app = [int]$env:SB_APP
$held = @{}
$from = @{}
function Add-Tree($marked) {
  # Without Get-CimInstance, group and New-Object: loading what they're in takes longer than all the rest.
  $kids = @{}
  $all = @(foreach ($w in ([wmisearcher]'select ProcessId, ParentProcessId, CreationDate from Win32_Process').Get()) {
    if (!$w.CreationDate) { continue }
    $p = [pscustomobject]@{ ProcessId = $w.ProcessId; ParentProcessId = $w.ParentProcessId; CreationDate = [Management.ManagementDateTimeConverter]::ToDateTime($w.CreationDate) }
    if (!$kids[$p.ParentProcessId]) { $kids[$p.ParentProcessId] = [Collections.ArrayList]::new() }
    [void]$kids[$p.ParentProcessId].Add($p)
    $p
  })
  $todo = [Collections.Queue]::new()
  $first = $null
  foreach ($p in $all) { if ($roots -contains $p.ProcessId -and $p.ParentProcessId -eq $app) { $todo.Enqueue($p); if (!$first -or $p.CreationDate -lt $first) { $first = $p.CreationDate } } }
  if (!$script:since) { $script:since = $first }
  # A second look also finds what these started since the first.
  foreach ($p in @($from.Values)) { $todo.Enqueue($p) }
  # Of one that's gone, only what was started while it lived.
  foreach ($l in @($env:SB_GONE -split ' ' | ? { $_ })) {
    $id, $born, $gone = $l -split ':'
    $born, $gone = $born, $gone | % { [DateTimeOffset]::FromUnixTimeMilliseconds($_).LocalDateTime }
    foreach ($c in @($kids[[uint32]$id])) { if ($c -and $c.CreationDate -ge $born -and $c.CreationDate -le $gone) { $todo.Enqueue($c) } }
  }
  foreach ($p in $all) { if ($script:since -and $marked -contains $p.ProcessId -and $p.CreationDate -ge $script:since) { $todo.Enqueue($p) } }
  $seen = @{}
  while ($todo.Count) {
    $p = $todo.Dequeue()
    $id = [int]$p.ProcessId
    if ($seen[$id] -or $id -eq $PID -or $id -eq $app) { continue }
    $seen[$id] = 1
    if (!$held[$id]) {
      $h = [Diagnostics.Process]::GetProcessById($id)
      if ($h -and $h.Handle -and [Math]::Abs(($h.StartTime - $p.CreationDate).TotalMilliseconds) -lt 5) { $held[$id] = $h; $from[$id] = $p }
    }
    foreach ($c in @($kids[$p.ProcessId])) { if ($c -and $c.CreationDate -ge $p.CreationDate) { $todo.Enqueue($c) } }
  }
}
function Stop-Held { foreach ($h in $held.Values) { if (!$h.HasExited) { $h.Kill() } } }
`

/** Ends them at once, and what they started in that moment. */
const END = `${TREE}
Add-Tree
Stop-Held
Add-Tree
Stop-Held
`

/** Ends one process with what it started, if it's still the one that was started then. Says "ended" when there was something to end. */
const END_ONE = `${TREE}
foreach ($w in ([wmisearcher]('select ProcessId, ParentProcessId, CreationDate from Win32_Process where ProcessId = ' + [int]$env:SB_ONE)).Get()) {
  $at = [Management.ManagementDateTimeConverter]::ToDateTime($w.CreationDate)
  if (([DateTimeOffset]$at).ToUnixTimeMilliseconds() -eq [long]$env:SB_BORN) { $from[[int]$w.ProcessId] = [pscustomobject]@{ ProcessId = $w.ProcessId; ParentProcessId = $w.ParentProcessId; CreationDate = $at } }
}
if ($from.Count) {
  Add-Tree
  if ($held[[int]$env:SB_ONE]) { Stop-Held; Add-Tree; Stop-Held; [Console]::Out.WriteLine('ended') }
}
`

/** Says "ready", waits for a line and ends what's still there, then what only the mark tells. */
const WATCH = `${TREE}
# Ten at a time and twice, because reading many of them in one go can fail. No double quotes: this PowerShell would drop them.
function Get-Marked {
  if ($env:SB_BASH) { & $env:SB_BASH -c 'PATH=/usr/bin; for i in 1 2; do for f in $(echo /proc/[0-9]*/environ | xargs -n 10 -P 4 grep -ls SWITCHBOARD_CLI=$SB_MARK); do read -r w < \${f%environ}winpid && echo $w; done; done 2>/dev/null' | sort -Unique | % { [int]$_ } }
}
Add-Tree
[Console]::Out.WriteLine('ready')
[void][Console]::In.ReadLine()
Stop-Held
# What had lost its parent, or was started while the CLI was stopping. On a busy computer, one look can miss some.
foreach ($i in 1, 2) {
  $marked = @(Get-Marked)
  if ($marked.Count) { Add-Tree $marked; Stop-Held }
}
`

/** A program with its arguments and environment. */
export type Command = [string, string[], NodeJS.ProcessEnv]

export function powershell(script: string, env: Record<string, string>): Command {
  return [
    join(process.env.SystemRoot || 'C:\\Windows', 'System32\\WindowsPowerShell\\v1.0\\powershell.exe'),
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')],
    { ...process.env, SB_ROOTS: '', SB_GONE: '', SB_APP: String(process.pid), ...env }
  ]
}

/**
 * Windows only: what ends these processes, which Switchboard started itself, with everything they started.
 * `gone` are ones that are over already, with when they were started and seen to be gone (ms): what they left behind.
 */
export function treeKiller(roots: number[], gone: { pid: number; born: number; gone: number }[] = []): Command {
  return powershell(END, { SB_ROOTS: roots.join(' '), SB_GONE: gone.map((g) => `${g.pid}:${g.born}:${g.gone}`).join(' ') })
}

/** Windows only: what ends this one process, with everything it started. `born`: when it was started (ms), so it's never another one with its number. */
export const oneKiller = (pid: number, born: number): Command => powershell(END_ONE, { SB_ONE: String(pid), SB_BORN: String(born) })

/** Note what these CLI processes started, so that `end` can end what they leave behind. Null when that isn't possible. */
export function watchTree(roots: number[], bash: string | undefined): Promise<{ end(): Promise<void> } | null> {
  if (!isWin) return Promise.resolve(null)
  return new Promise((resolve) => {
    const [file, args, env] = powershell(WATCH, { SB_ROOTS: roots.join(' '), SB_BASH: bash ?? '', SB_MARK: CLI_MARK.SWITCHBOARD_CLI })
    const child = spawn(file, args, { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'], env })
    const over = new Promise<void>((done) => child.once('close', () => done()).once('error', () => done()))
    const late = new Promise<void>((done) => setTimeout(done, 4000))
    child.stdin.on('error', () => { /* it's gone */ })
    const end = async (): Promise<void> => {
      child.stdin.end('\n')
      await Promise.race([over, new Promise((done) => setTimeout(done, 5000))])
    }
    child.stdout.once('data', () => resolve({ end }))
    // Too slow: it still ends what it has found by the time the CLI is gone.
    void late.then(() => resolve({ end }))
    void over.then(() => resolve(null))
  })
}

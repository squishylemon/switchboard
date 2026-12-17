// The mic button starts Windows voice typing (the Win + H panel), which types into whatever has
// focus: here, the message box. Electron can't send the Windows key itself, so a small hidden
// PowerShell helper presses it through user32's keybd_event. The helper starts on first use and
// stays running, so later presses are instant.
import { spawn, type ChildProcess } from 'node:child_process'
import { log } from './log'

const SCRIPT = `
Add-Type -Namespace Switchboard -Name Keys -MemberDefinition '[DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, System.UIntPtr extra);'
[Console]::Out.WriteLine('ready')
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  if ($line -eq 'win-h') {
    [Switchboard.Keys]::keybd_event(0x5B, 0, 0, [UIntPtr]::Zero)
    [Switchboard.Keys]::keybd_event(0x48, 0, 0, [UIntPtr]::Zero)
    [Switchboard.Keys]::keybd_event(0x48, 0, 2, [UIntPtr]::Zero)
    [Switchboard.Keys]::keybd_event(0x5B, 0, 2, [UIntPtr]::Zero)
    [Console]::Out.WriteLine('done')
  }
}
`

let helper: ChildProcess | null = null
let ready: Promise<void> | null = null
const waiters: (() => void)[] = []

function startHelper(): Promise<void> {
  if (ready && helper && helper.exitCode === null) return ready
  const encoded = Buffer.from(SCRIPT, 'utf16le').toString('base64')
  const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded], {
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true
  })
  helper = child
  ready = new Promise<void>((resolve, reject) => {
    let buf = ''
    const timer = setTimeout(() => reject(new Error('Voice typing helper did not start')), 15000)
    child.stdout!.on('data', (d) => {
      buf += d.toString()
      let i
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim()
        buf = buf.slice(i + 1)
        if (line === 'ready') {
          clearTimeout(timer)
          resolve()
        } else if (line === 'done') waiters.shift()?.()
      }
    })
    child.stderr!.on('data', (d) => log({ kind: 'stderr', summary: `voice typing helper: ${d.toString().trim().slice(0, 300)}` }))
    child.on('exit', (code) => {
      clearTimeout(timer)
      helper = null
      ready = null
      reject(new Error(`Voice typing helper exited (${code})`))
      while (waiters.length) waiters.shift()?.()
    })
  })
  return ready
}

/** Open Windows voice typing for the focused control. */
export async function startDictation(): Promise<void> {
  if (process.platform !== 'win32') throw new Error('Voice typing from the mic button is only available on Windows.')
  await startHelper()
  await new Promise<void>((resolve) => {
    waiters.push(resolve)
    helper!.stdin!.write('win-h\n')
  })
}

export function stopDictationHelper(): void {
  helper?.kill()
  helper = null
}

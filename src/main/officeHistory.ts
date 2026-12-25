// How many tokens a session used before the office knew it, from Claude Code's own files.
import { createReadStream, existsSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { sessionFile } from './sessions'

export const tokensOf = (u: any): number => (u?.input_tokens ?? 0) + (u?.output_tokens ?? 0) + (u?.cache_read_input_tokens ?? 0) + (u?.cache_creation_input_tokens ?? 0)

/** API message → tokens, for one file up to `size`. A message can take several lines, each with its count so far. */
async function read(file: string, size: number, out: Map<string, number>): Promise<void> {
  if (!size) return
  const lines = createInterface({ input: createReadStream(file, { encoding: 'utf8', end: size - 1 }), crlfDelay: Infinity })
  for await (const line of lines) {
    if (!line.includes('"usage"') || !line.includes('"type":"assistant"')) continue
    try {
      const m = JSON.parse(line).message
      if (!m?.id || m.model === '<synthetic>') continue
      out.set(m.id, Math.max(out.get(m.id) ?? 0, tokensOf(m.usage)))
    } catch {
      /* cut off */
    }
  }
}

/** Every API message of a session and its agents so far. What's written after the call isn't in it. */
export async function sessionTokens(sessionId: string): Promise<Map<string, number>> {
  const out = new Map<string, number>()
  const file = sessionFile(sessionId)
  if (!file) return out
  const dir = join(file.slice(0, -'.jsonl'.length), 'subagents')
  const files = [file, ...(existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.jsonl')).map((f) => join(dir, f)) : [])].map((f) => [f, statSync(f).size] as const)
  for (const [f, size] of files) await read(f, size, out)
  return out
}

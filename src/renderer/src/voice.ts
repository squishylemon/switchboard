// Reading replies aloud with the system's speech voices (speechSynthesis). Code blocks are skipped
// and Markdown is flattened to plain sentences first.
import type { VoiceSettings } from '../../shared/types'

/** Markdown to something worth hearing. */
export function toSpeech(md: string): string {
  return md
    .replace(/```[\s\S]*?(```|$)/g, ' (code omitted) ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^\s*\|?[-:\s|]+\|[-:\s|]*$/gm, '')
    .replace(/\|/g, ', ')
    .replace(/(\*\*|__|\*|_|~~)(?=\S)([^*_~]+?)\1/g, '$2')
    .replace(/https?:\/\/\S+/g, 'a link')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Chromium stops long utterances partway, so speak sentence-sized pieces. */
function chunks(text: string, max = 220): string[] {
  const out: string[] = []
  let cur = ''
  for (const s of text.split(/(?<=[.!?])\s+/)) {
    if ((cur + ' ' + s).length > max && cur) {
      out.push(cur)
      cur = s
    } else cur = cur ? `${cur} ${s}` : s
  }
  if (cur) out.push(cur)
  return out.flatMap((c) => (c.length > max * 2 ? c.match(new RegExp(`.{1,${max}}(\\s|$)`, 'g')) ?? [c] : [c]))
}

export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window

export function voices(): SpeechSynthesisVoice[] {
  return canSpeak() ? window.speechSynthesis.getVoices() : []
}

export function speak(markdown: string, v: Pick<VoiceSettings, 'voiceName' | 'rate'>): void {
  if (!canSpeak()) return
  const synth = window.speechSynthesis
  synth.cancel()
  const text = toSpeech(markdown)
  if (!text) return
  const voice = synth.getVoices().find((x) => x.name === v.voiceName)
  for (const piece of chunks(text)) {
    const u = new SpeechSynthesisUtterance(piece)
    if (voice) u.voice = voice
    u.rate = Math.min(2, Math.max(0.5, v.rate || 1))
    synth.speak(u)
  }
}

export function stopSpeaking(): void {
  if (canSpeak()) window.speechSynthesis.cancel()
}

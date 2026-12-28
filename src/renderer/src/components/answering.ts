// What waits for the player's answer while the office is open. A question that's open on their computer folds up
// its card above the message box: the same question twice would leave no room for the office. Requests for a
// permission are answered on that computer only, for as long as there is one.
import { useMemo } from 'react'
import { create } from 'zustand'
import type { PermissionRequest, SessionRuntime } from '../../../shared/types'
import { useApp } from '../state'

/** The sessions whose requests go to the computer in the office. Null while there's no office to answer them in. */
export const useOfficeDesk = create<{ sessions: readonly string[] | null }>(() => ({ sessions: null }))

export const isQuestion = (r: PermissionRequest): boolean => r.toolName === 'AskUserQuestion' || !!r.elicit
/** Whether it's answered in the office, and so nowhere else. */
export const atDesk = (r: PermissionRequest, sessions: readonly string[] | null): boolean => !!sessions?.includes(r.sessionId) && !isQuestion(r)

const inThese = (runtimes: Record<string, SessionRuntime>, sessions: readonly string[]): PermissionRequest[] =>
  sessions.flatMap((id) => runtimes[id]?.pending ?? []).sort((a, b) => a.createdAt - b.createdAt)
/** Everything that waits for the player in these sessions, the oldest first. */
export function useWaiting(sessions: readonly string[]): PermissionRequest[] {
  // Runtimes change many times a second; what waits doesn't.
  const key = useApp((s) => inThese(s.runtimes, sessions).map((r) => r.requestId).join('\n'))
  return useMemo(() => inThese(useApp.getState().runtimes, sessions), [key, sessions])
}

export const useAnswering = create<{ ids: string[]; drafts: Record<string, any> }>(() => ({ ids: [], drafts: {} }))
/** Returns what to call when it isn't shown there any more. */
export function answering(id: string): () => void {
  useAnswering.setState((s) => ({ ids: [...s.ids, id] }))
  return () => useAnswering.setState((s) => { const i = s.ids.indexOf(id); return { ids: s.ids.filter((_, n) => n !== i) } })
}

/** What has been filled in so far, the same in both places. */
export function useDraft<T>(id: string, name: string, start: T): [T, (fn: (v: T) => T) => void] {
  const key = `${id} ${name}`
  const draft = useAnswering((s) => s.drafts[key]) as T | undefined
  return [draft ?? start, (fn) => useAnswering.setState((s) => ({ drafts: { ...s.drafts, [key]: fn(s.drafts[key] ?? start) } }))]
}
/** Once it's answered. */
export const forgetDraft = (id: string): void =>
  useAnswering.setState((s) => ({ drafts: Object.fromEntries(Object.entries(s.drafts).filter(([k]) => !k.startsWith(`${id} `))) }))

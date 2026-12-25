// Questions that are open on the player's computer in the office. Their card above the message box
// folds up meanwhile: the same question twice would leave no room for the office.
import { create } from 'zustand'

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

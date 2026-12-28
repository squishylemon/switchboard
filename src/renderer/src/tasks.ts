// What runs in the background, in all sessions, and whether the panel with it is open.
import { create } from 'zustand'
import type { BackgroundTask } from '../../shared/types'
import { api } from './api'

export const useTasks = create<{ open: boolean; tasks: BackgroundTask[] }>()(() => ({ open: false, tasks: [] }))

export const openTasks = (open: boolean): void => useTasks.setState({ open })

api.onEvent((ev) => {
  if (ev.type === 'tasks') useTasks.setState({ tasks: ev.tasks })
})
api.tasks().then((tasks) => useTasks.setState({ tasks }), () => {})

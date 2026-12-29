// The instructions for every channel and service, by id. Every other file in this folder is one, and is found by itself.
// Only the window imports this: Switchboard Lite is built without it.
import type { Guide } from '../guide'

const files = import.meta.glob<Guide>(['./*.ts', '!./index.ts'], { eager: true, import: 'default' })
export const GUIDES: Record<string, Guide> = Object.fromEntries(Object.entries(files).map(([path, g]) => [path.slice(2, -3), g]))

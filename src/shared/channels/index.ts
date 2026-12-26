// All the channels. Every other file in this folder is one, and is found by itself: to add a channel,
// add a file (and, unless it's by hand only, one in src/main/outreach/channels/). Nothing here changes.
import type { ChannelId, ChannelInfo } from '../outreach'

const files = import.meta.glob<ChannelInfo>(['./*.ts', '!./index.ts'], { eager: true, import: 'default' })

/** By id, sorted by name. (Marked as pure, so that Switchboard Lite is built without it.) */
export const CHANNELS: Record<ChannelId, ChannelInfo> = /* @__PURE__ */ (() =>
  Object.fromEntries(Object.values(files).sort((a, b) => a.name.localeCompare(b.name, 'en')).map((c) => [c.id, c])))()

// Checked on 28 December 2026:
//   https://buffer.com/pricing (Free: 3 channels, 10 waiting posts each; Essentials: $5 a month per channel, paid yearly)
//   https://developers.buffer.com/guides/getting-started.md and /guides/api-limits.md (free: 600 requests a day)
//   https://developers.buffer.com/guides/uploading-media.md (keys from before 3 December 2026 can't upload)
//   https://developers.buffer.com/reference.md (the engagement part is experimental, and only for personal keys)
// X costs nothing extra there. Notes on Pinterest: it has no comments, and a Pin needs a board.
import type { ServiceInfo } from './index'

const quiet = 'Buffer doesn’t read comments there.'

export default {
  id: 'buffer',
  name: 'Buffer',
  setupUrl: 'https://publish.buffer.com/settings/api',
  cost: { tag: 'free', price: 'Free for 3 accounts with 10 waiting posts each. More cost from $5 a month per account.', checked: '28 December 2026' },
  serves: {
    x: {}, facebook: {}, instagram: {}, threads: {}, bluesky: {}, linkedin: {}, tiktok: {},
    pinterest: { can: { comments: { way: 'no', note: quiet }, reply: { way: 'no', note: quiet } } }
  },
  leaves: 'The key still works until you delete it in Buffer.'
} satisfies ServiceInfo as ServiceInfo

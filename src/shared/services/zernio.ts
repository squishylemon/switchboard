// Zernio was called Late before.
// Checked on 28 December 2026:
//   https://zernio.com/pricing (2 accounts free, then $6 a month each, $3 from the 11th; X at X's own prices)
//   https://docs.zernio.com (posts, media, comments; 60 requests a minute on the free plan)
// The pricing page says that two accounts are free without a card. The guide to its limits says that a workspace without
// billing can only read (402, workspace_billing_required). Which one is true wasn't tried.
// Reddit is there, too, but only with an app of the user's own that Reddit has approved, so it stays by hand.
// Reading comments on X has to be turned on there and costs money for each, so Switchboard doesn't.
import type { ServiceInfo } from './index'

const costs = 'Reading comments on X costs money for each one with Zernio, so Switchboard doesn’t.'
const quiet = 'Switchboard doesn’t read comments there through Zernio.'

export default {
  id: 'zernio',
  name: 'Zernio',
  setupUrl: 'https://zernio.com/dashboard/api-keys',
  cost: { tag: 'free', price: 'Free for 2 accounts, then from $6 a month per account. Posts on X are charged one by one. Zernio may want a payment method before it lets you post.', checked: '28 December 2026' },
  serves: {
    x: { can: { comments: { way: 'no', note: costs }, reply: { way: 'no', note: costs } } },
    facebook: {}, instagram: {}, threads: {}, bluesky: {}, tiktok: {},
    linkedin: { can: { comments: { way: 'no', note: quiet }, reply: { way: 'no', note: quiet } } },
    pinterest: { can: { comments: { way: 'no', note: quiet }, reply: { way: 'no', note: quiet } } }
  },
  leaves: 'The key still works until you delete it in Zernio.'
} satisfies ServiceInfo as ServiceInfo

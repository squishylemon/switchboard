// GitHub: issues and comments of one repository, replies and releases.
// https://docs.github.com/en/rest/issues, .../rest/releases, .../using-the-rest-api/best-practices-for-using-the-rest-api
import { ChannelError, LOOK_BACK, seconds, type Channel, type Found, type Line, type Outgoing } from '../channel'
import { retryAfter } from '../http'
import { linkOn, sameText } from '../text'

const API = 'https://api.github.com'
const PAGES = 5

const repo = (line: Pick<Line, 'fields'>) => `${API}/repos/${line.fields.repo}`
const page = (line: Pick<Line, 'fields'>, url: unknown) => linkOn(['github.com'], url, `https://github.com/${line.fields.repo}`)
const tagPath = (tag: string) => tag.split('/').map(encodeURIComponent).join('/')

/** The account's own id: the first half of Identity.id. */
const me = (line: Line) => line.account.id.split('@')[0]

/** Everything changed since `from`, oldest first, so that nothing is skipped when there's too much for one go. */
async function changed(line: Line, path: string, from: string): Promise<{ list: any[]; next: string }> {
  const list: any[] = []
  let next = from
  for (let p = 1; p <= PAGES; p++) {
    const q = new URLSearchParams({ sort: 'updated', direction: 'asc', since: from, per_page: '100', page: String(p) })
    const { body } = await line.ask(`${repo(line)}/${path}${path.includes('?') ? '&' : '?'}${q}`)
    if (!Array.isArray(body)) break
    list.push(...body)
    if (body.length) next = body[body.length - 1].updated_at ?? next
    if (body.length < 100) break
  }
  return { list, next }
}

async function findReply(line: Line, d: Outgoing) {
  const since = new Date(d.triedAt - LOOK_BACK).toISOString()
  for (let p = 1; p <= PAGES; p++) {
    const { body } = await line.ask(`${repo(line)}/issues/${d.ref}/comments?${new URLSearchParams({ since, per_page: '100', page: String(p) })}`)
    const mine = body.find((c: any) => String(c.user?.id) === me(line) && sameText(c.body, d.body))
    if (mine) return { url: page(line, mine.html_url) }
    if (body.length < 100) return null
  }
  throw new ChannelError('unclear', 'There are too many comments on GitHub to tell.')
}

export default {
  hosts: ['api.github.com'],
  headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },

  checkFields: (f) => (/^[\w-]+\/(?!\.{1,2}$)[\w.-]+$/.test(f.repo) ? null : 'The repository has to look like owner/name.'),

  check(d) {
    if (d.kind !== 'release') return null
    return !d.options.tag || /^(?!.*(\.\.|\/\/))[\w][\w./+-]{0,120}$/.test(d.options.tag) ? null : 'That isn’t a tag Switchboard can use. It should look like v1.2.0.'
  },

  limited({ status, headers, body }) {
    if (status !== 403 && status !== 429) return undefined
    const after = retryAfter(headers)
    if (after) return after
    if (headers.get('x-ratelimit-remaining') === '0') return (seconds(headers.get('x-ratelimit-reset')) ?? 0) * 1000 || null
    return status === 429 || /rate limit/i.test(String(body?.message)) ? null : undefined
  },

  problem: (body) => body?.errors?.find?.((e: any) => e?.code === 'already_exists') ? 'there’s already a release for this tag' : body?.message,

  async who(line) {
    const r = (await line.ask(repo(line))).body
    if (!r?.has_issues) throw new ChannelError('refused', 'Issues are turned off in this repository.')
    const user = line.fields.token ? (await line.ask(`${API}/user`)).body : null
    return { id: `${user?.id ?? ''}@${r.id}`, name: user ? String(user.login) : null, place: String(r.full_name), url: page(line, r.html_url), site: typeof r.homepage === 'string' && r.homepage ? r.homepage : null, secretPlace: !!r.private }
  },

  async read(line, cursor, since) {
    const start = new Date(since).toISOString()
    const from = cursor ? JSON.parse(cursor) : { issues: start, comments: start }
    const issues = await changed(line, 'issues?state=all', from.issues)
    const comments = await changed(line, 'issues/comments', from.comments)
    const found: Found[] = []
    for (const i of issues.list) {
      if (i.pull_request || String(i.user?.id) === me(line)) continue
      found.push({ id: `issue-${i.id}`, kind: 'issue', author: i.user?.login, title: i.title, text: i.body, url: page(line, i.html_url), at: Date.parse(i.created_at), closed: i.state === 'closed', ref: String(i.number), thread: String(i.number), where: `issue ${i.number}` })
    }
    for (const c of comments.list) {
      const n = /\/issues\/(\d+)$/.exec(String(c.issue_url))?.[1]
      if (!n || String(c.user?.id) === me(line)) continue
      found.push({ id: `comment-${c.id}`, kind: 'comment', author: c.user?.login, title: issues.list.find((i) => String(i.number) === n)?.title ?? null, text: c.body, url: page(line, c.html_url), at: Date.parse(c.created_at), closed: false, ref: n, thread: n, where: `${/\/pull\/\d+/.test(String(c.html_url)) ? 'pull request' : 'issue'} ${n}` })
    }
    return { found, cursor: JSON.stringify({ issues: issues.next, comments: comments.next }) }
  },

  async send(line, d) {
    if (d.kind === 'reply') return { url: page(line, (await line.ask(`${repo(line)}/issues/${d.ref}/comments`, { method: 'POST', json: { body: d.body } })).body?.html_url) }
    // GitHub would make a missing tag itself, on whatever the default branch is right now.
    const { tag, prerelease } = d.options
    if ((await line.ask(`${repo(line)}/git/ref/tags/${tagPath(tag)}`, { ok: [404] })).status === 404) throw new ChannelError('refused', `There’s no tag ${tag} on GitHub yet.`)
    const { body } = await line.ask(`${repo(line)}/releases`, { method: 'POST', json: { tag_name: tag, name: d.title, body: d.body, draft: false, prerelease: prerelease === 'yes' } })
    return { url: page(line, body?.html_url) }
  },

  async find(line, d) {
    if (d.kind === 'reply') return findReply(line, d)
    const a = await line.ask(`${repo(line)}/releases/tags/${tagPath(d.options.tag)}`, { ok: [404] })
    // A tag has one release at most, so somebody else's can't be doubled either: GitHub refuses that.
    return a.status !== 404 && a.body?.name === d.title && sameText(a.body?.body ?? '', d.body) ? { url: page(line, a.body.html_url) } : null
  }
} satisfies Channel as Channel

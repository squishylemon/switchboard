// Builds a throwaway Switchboard data folder full of made-up accounts and sessions, so the
// README screenshots never show anyone's real email, projects or history.
//   node scripts/screenshots/seed.mjs <emptyDir>
import { mkdirSync, utimesSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'

const demo = resolve(process.argv[2] ?? '.demo')
const shared = join(demo, '.claude')
const code = join(demo, 'code')
const now = Date.now()
const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR

// Account colours are a hash of the id; pick ids that land on blue, green and purple.
const HUES = 10
function idForHue(want) {
  for (let n = 0; ; n++) {
    const id = `demo${n.toString(36)}`
    let h = 0
    for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
    if (h % HUES === want) return id
  }
}

const profiles = [
  { id: idForHue(0), label: 'Personal', email: 'sam@example.com', organization: null, subscriptionType: 'max', fiveHour: 34, sevenDay: 58 },
  { id: idForHue(1), label: 'Work', email: 'sam.rivera@acme.example', organization: 'Acme Inc.', subscriptionType: 'team', fiveHour: 71, sevenDay: 46 },
  { id: idForHue(3), label: 'Side project', email: 'sam.builds@example.com', organization: null, subscriptionType: 'pro', fiveHour: 100, sevenDay: 63, limited: true }
]

const accounts = profiles.map((p, i) => {
  const dir = join(demo, 'accounts', p.id)
  mkdirSync(dir, { recursive: true })
  const { id, label, limited, ...identity } = p
  writeFileSync(join(dir, 'demo-account.json'), JSON.stringify(identity, null, 2))
  return {
    id,
    label,
    dir,
    enabled: true,
    createdAt: now - (40 - i) * DAY,
    loggedIn: true,
    email: p.email,
    organization: p.organization,
    subscriptionType: p.subscriptionType,
    limitedUntil: limited ? now + 2.4 * HOUR : null,
    limitedReason: limited ? 'five_hour' : null,
    lastError: null
  }
})

// --- Sessions ------------------------------------------------------------------------------

const sessionAccounts = {}
let clock = 0

/** Plausible token usage for the i-th message: the cached context grows as the session goes on. */
const demoUsage = (i) => ({ input_tokens: 3 + (i % 4), output_tokens: 180 + ((i * 137) % 520), cache_read_input_tokens: 18400 + i * 2600, cache_creation_input_tokens: 900 + ((i * 53) % 700) })

/** Write one transcript. `turns` is a list of [role, content] in API message format. */
function session(project, title, accountIdx, agoMin, turns) {
  const cwd = join(code, project)
  mkdirSync(cwd, { recursive: true })
  const dir = join(shared, 'projects', cwd.replace(/[^a-zA-Z0-9]/g, '-'))
  mkdirSync(dir, { recursive: true })
  const id = randomUUID()
  const end = now - agoMin * MIN
  let parent = null
  const lines = turns.map(([role, content], i) => {
    const uuid = randomUUID()
    const entry = {
      type: role,
      uuid,
      parentUuid: parent,
      sessionId: id,
      cwd,
      timestamp: new Date(end - (turns.length - i) * 40_000).toISOString(),
      message: role === 'user' ? { role, content } : { id: `msg_${++clock}`, role, model: 'claude-opus-5-5', content, usage: demoUsage(i) }
    }
    parent = uuid
    return JSON.stringify(entry)
  })
  lines.push(JSON.stringify({ type: 'custom-title', customTitle: title, sessionId: id }))
  const file = join(dir, `${id}.jsonl`)
  writeFileSync(file, lines.join('\n') + '\n')
  utimesSync(file, new Date(end), new Date(end))
  sessionAccounts[id] = accounts[accountIdx].id
  return id
}

const P = 'C:\\code\\acme-web' // how file paths read inside the transcripts
const text = (t) => ({ type: 'text', text: t })
let tool = 0
function call(name, input, output, isError = false) {
  const id = `toolu_demo${++tool}`
  return [
    ['assistant', [{ type: 'tool_use', id, name, input }]],
    ['user', [{ type: 'tool_result', tool_use_id: id, content: output, is_error: isError }]]
  ]
}
const quick = (prompt, answer) => [['user', prompt], ['assistant', [text(answer)]]]

// The session shown in the main screenshot.
session('acme-web', 'Add CSV export to the invoices page', 0, 3, [
  ['user', 'Add a CSV export button to the invoices page. It should respect whatever filters are applied.'],
  ['assistant', [text("I'll find where the invoices page gets its data, then add the export next to the filters.")]],
  ...call('Grep', { pattern: 'useInvoices', path: `${P}\\src` }, `${P}\\src\\pages\\Invoices.tsx\n${P}\\src\\hooks\\useInvoices.ts`),
  ...call('Read', { file_path: `${P}\\src\\hooks\\useInvoices.ts` }, 'export function useInvoices(filters: InvoiceFilters) {\n  return useQuery(["invoices", filters], () => api.invoices.list(filters))\n}'),
  ...call(
    'Edit',
    {
      file_path: `${P}\\src\\pages\\Invoices.tsx`,
      old_string: '<FilterBar value={filters} onChange={setFilters} />',
      new_string: '<FilterBar value={filters} onChange={setFilters}>\n  <ExportButton filters={filters} />\n</FilterBar>'
    },
    'The file has been updated.'
  ),
  ...call('Bash', { command: 'npm test -- invoices', description: 'Run the invoice tests' }, ' ✓ src/lib/csv.test.ts (6 tests)\n ✓ src/pages/Invoices.test.tsx (9 tests)\n\n Test Files  2 passed (2)\n      Tests  15 passed (15)'),
  [
    'assistant',
    [
      text(
        "Done. There's now an **Export CSV** button in the filter bar.\n\n" +
          '- `exportInvoicesCsv()` in `src/lib/csv.ts` fetches every page for the current filters, so the file matches what the table shows, not just the visible page.\n' +
          '- Amounts are written in the invoice currency with two decimals, and dates as ISO 8601 so spreadsheets parse them.\n' +
          '- The button is disabled while the table is loading.\n\n' +
          '```ts\nexport async function exportInvoicesCsv(filters: InvoiceFilters) {\n  const rows = await api.invoices.listAll(filters)\n  download(toCsv(rows, COLUMNS), `invoices-${today()}.csv`)\n}\n```\n\n' +
          'All 15 invoice tests pass, including 6 new ones for quoting commas and line breaks in customer names.'
      )
    ]
  ]
])

// The session the permission screenshot sends a message in.
session('acme-web', 'Fix proration rounding in billing', 0, 26, quick(
  'Customers upgrading mid-cycle are sometimes charged a cent too much. Can you look into it?',
  "Sure. The proration logic lives in `src/billing/proration.ts`. Send me the go-ahead and I'll run the billing tests to reproduce it."
))
session('acme-web', 'Dark mode for the settings pages', 1, 95, quick('Add dark mode support to the settings pages.', 'Dark mode now follows the system setting on every settings page.'))
session('acme-web', 'Why is the dashboard slow on first load?', 1, 4 * 60, quick('The dashboard takes 4 seconds on first load. Why?', 'Three requests run one after another. Running them in parallel brings first load to 1.1s.'))
session('acme-web', 'Upgrade to React 19', 2, 22 * 60, quick('Upgrade the app to React 19.', 'Upgraded. Two components needed changes for the new ref handling.'))
session('acme-api', 'Rate-limit the public endpoints', 1, 50, quick('Add rate limiting to the public API endpoints.', 'Added a token-bucket limiter: 60 requests a minute per API key.'))
session('acme-api', 'Write a migration for invoice line items', 1, 7 * 60, quick('Write a migration that splits invoice line items into their own table.', 'Migration written and tested against a copy of staging.'))
session('acme-api', 'Flaky webhook retry test', 0, 2 * DAY / MIN, quick('test_webhook_retry fails about one run in ten. Fix it.', 'The test relied on wall-clock time. It now uses a fake clock.'))
session('docs-site', 'Document the new export API', 0, 3 * 60, quick('Write docs for the invoice export endpoint.', 'Added a page with request and response examples.'))
session('docs-site', 'Fix broken links after the restructure', 2, 3 * DAY / MIN, quick('Find and fix broken links after we moved the guides.', 'Fixed 23 links and added redirects for the old URLs.'))

// --- Usage history for the Usage tab --------------------------------------------------------

const stats = {}
accounts.forEach((a, i) => {
  stats[a.id] = {}
  for (let d = 13; d >= 0; d--) {
    const day = new Date(now - d * DAY).toISOString().slice(0, 10)
    const k = (1 + Math.sin(d * 1.7 + i * 2)) * (3 - i) + 2
    stats[a.id][day] = {
      turns: Math.round(k * 6),
      inputTokens: Math.round(k * 21_000),
      outputTokens: Math.round(k * 9_500),
      cacheReadTokens: Math.round(k * 410_000),
      cacheWriteTokens: Math.round(k * 38_000),
      estCostUsd: Math.round(k * 190) / 100
    }
  }
})

// --- State ----------------------------------------------------------------------------------

const here = resolve(import.meta.dirname)
writeFileSync(
  join(demo, 'state.json'),
  JSON.stringify(
    {
      version: 1,
      settings: {
        claudePath: join(here, process.platform === 'win32' ? 'fake-claude.cmd' : 'fake-claude.sh'),
        sharedDir: shared,
        strategy: 'session-least-used',
        autoFailover: true,
        defaultModel: 'default',
        defaultEffort: 'default',
        defaultPermissionMode: 'default',
        autoAllow: { edits: true, reads: true, commands: false, web: false, mcp: false, other: false },
        allowRules: ['Bash(git status)', 'Bash(npm run lint)'],
        denyRules: ['Bash(git push --force:*)'],
        notifyOnPermission: false,
        usagePollMinutes: 60,
        lastCwd: join(code, 'acme-web')
      },
      accounts,
      sessionAccounts,
      usage: {},
      stats,
      rr: 0
    },
    null,
    2
  )
)
console.log(`Demo data written to ${demo}`)

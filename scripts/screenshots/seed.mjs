// Builds a throwaway Switchboard data folder full of made-up accounts, sessions and projects, and a
// studio, so the README screenshots never show anyone's real email, projects or history.
//   node scripts/screenshots/seed.mjs <emptyDir>
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, utimesSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { readChangelog } from '../../src/shared/changelog.ts'
import { cantPlace, dayOf, ROLE, uniform } from '../../src/shared/office.ts'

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

// --- Connectors and plugins ----------------------------------------------------------------

const tools = (readOnly, ...names) => names.map((name) => ({ name, ...(readOnly ? { annotations: { readOnly: true } } : {}) }))
const connectors = [
  { name: 'github', status: 'connected', scope: 'dynamic', config: { type: 'http', url: 'https://api.githubcopilot.com/mcp/' }, tools: [...tools(true, 'get_issue', 'list_pull_requests', 'search_code'), ...tools(false, 'create_pull_request', 'add_comment')] },
  { name: 'staging-db', status: 'connected', scope: 'dynamic', config: { type: 'stdio', command: 'npx', args: ['-y', 'postgres-mcp', '--read-only'] }, tools: tools(true, 'query', 'describe_table') },
  { name: 'claude.ai Linear', status: 'connected', scope: 'claudeai', config: { type: 'claudeai-proxy', url: 'https://mcp.linear.app/mcp' }, tools: [...tools(true, 'list_issues', 'get_issue'), ...tools(false, 'create_issue')] },
  { name: 'claude.ai Figma', status: 'needs-auth', scope: 'claudeai', config: { type: 'claudeai-proxy', url: 'https://mcp.figma.com/mcp' }, tools: [] }
]
// The first two were added in regular Claude Code, so every account has them.
mkdirSync(shared, { recursive: true })
for (const dir of [shared, demo]) writeFileSync(join(dir, '.claude.json'), JSON.stringify({ mcpServers: Object.fromEntries(connectors.slice(0, 2).map((c) => [c.name, c.config])) }, null, 2)) // `demo` is the home folder

const plugins = [
  ['release-notes', '1.4.0', true, 'Writes release notes from the commits since the last tag.', { commands: ['release-notes.md'], skills: ['changelog-style'] }],
  ['api-reviewer', '2.1.0', true, 'Checks API changes for breaking ones before they ship.', { agents: ['api-reviewer.md'], commands: ['review-api.md'] }]
].map(([name, version, enabled, description, parts]) => {
  const dir = join(shared, 'plugins', 'cache', 'acme-tools', name, version)
  mkdirSync(join(dir, '.claude-plugin'), { recursive: true })
  writeFileSync(join(dir, '.claude-plugin', 'plugin.json'), JSON.stringify({ name, version, description }))
  for (const [part, files] of Object.entries(parts)) {
    for (const f of files) {
      const file = part === 'skills' ? join(dir, part, f, 'SKILL.md') : join(dir, part, f)
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(file, `---\ndescription: ${description}\n---\n`)
    }
  }
  return { id: `${name}@acme-tools`, version, scope: 'user', enabled, installPath: dir }
})
const extensions = {
  connectors,
  plugins,
  offers: [
    ['release-notes', 'Writes release notes from the commits since the last tag.'],
    ['api-reviewer', 'Checks API changes for breaking ones before they ship.'],
    ['browser-tests', 'Turns what you click in the browser into tests, and repairs the ones that broke.'],
    ['test-gaps', 'Finds code that no test touches, and suggests the cheapest test for it.'],
    ['sql-explainer', 'Explains slow queries and suggests the index that’s missing.'],
    ['translations', 'Keeps the texts of every language in step, and marks the ones that need a person.'],
    ['icon-set', 'Draws icons that match the ones you have.'],
    ['test-data', 'Makes up customers, orders and invoices that look real.'],
    ['changelog', 'Sorts merged pull requests into a changelog.']
  ].map(([name, description]) => ({ pluginId: `${name}@acme-tools`, name, description, version: '1.0.0', marketplaceName: 'acme-tools', source: './' })),
  commands: [
    ['review', 'Review a pull request', '[number]'],
    ['security-review', 'Look for security problems in your changes', ''],
    ['init', 'Write a CLAUDE.md for this project', ''],
    ['compact', 'Sum up the conversation to make room', '[what to keep]'],
    ['context', 'Show what fills the context window', ''],
    ['release-notes:release-notes', 'Write release notes since the last tag', '[tag]'],
    ['api-reviewer:review-api', 'Check API changes for breaking ones', '[branch]'],
    ['reproduce', 'Write a failing test for a bug report (project)', '[issue]'],
    ['deploy-preview', 'Build this branch and open a preview (project)', '']
  ].map(([name, description, argumentHint]) => ({ name, description, argumentHint }))
}

// --- What Claude "took pictures of" --------------------------------------------------------------

const pages = join(demo, 'pages')
const electron = join(import.meta.dirname, '../../node_modules/electron/dist', process.platform === 'win32' ? 'electron.exe' : 'electron')
const { ELECTRON_RUN_AS_NODE: _, ...env } = process.env
execFileSync(electron, [join(import.meta.dirname, 'pages.mjs'), pages], { env, stdio: ['ignore', 'ignore', 'inherit'] })
const picture = (name) => ({ type: 'image', source: { type: 'base64', media_type: 'image/png', data: readFileSync(join(pages, `${name}.png`)).toString('base64') } })

// --- Accounts ------------------------------------------------------------------------------

const accounts = profiles.map((p, i) => {
  const dir = join(demo, 'accounts', p.id)
  mkdirSync(dir, { recursive: true })
  const { id, label, limited, ...identity } = p
  writeFileSync(join(dir, 'demo-account.json'), JSON.stringify(identity, null, 2))
  writeFileSync(join(dir, 'demo-extensions.json'), JSON.stringify(extensions, null, 2))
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
      message: role === 'user' ? { role, content } : { id: `msg_${++clock}`, role, model: 'claude-opus-5-6', content, usage: demoUsage(i) }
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
const mainSession = session('acme-web', 'Add CSV export to the invoices page', 0, 3, [
  ['user', 'Add a CSV export button to the invoices page. It should respect whatever filters are applied.'],
  ['assistant', [text("I'll find where the invoices page gets its data, then add the export next to the filters.")]],
  ...call('Grep', { pattern: 'useInvoices', path: `${P}\\src` }, `${P}\\src\\pages\\Invoices.tsx\n${P}\\src\\hooks\\useInvoices.ts`),
  ...call('Read', { file_path: `${P}\\src\\hooks\\useInvoices.ts` }, 'export function useInvoices(filters: InvoiceFilters) {\n  return useQuery(["invoices", filters], () => api.invoices.list(filters))\n}'),
  ...call(
    'Edit',
    {
      file_path: `${P}\\src\\pages\\Invoices.tsx`,
      old_string: 'return (\n  <Page title="Invoices">\n    <FilterBar value={filters} onChange={setFilters} />\n    <InvoiceTable rows={rows} />\n  </Page>\n)',
      new_string: 'return (\n  <Page title="Invoices">\n    <FilterBar value={filters} onChange={setFilters}>\n      <ExportButton filters={filters} />\n    </FilterBar>\n    <InvoiceTable rows={rows} />\n  </Page>\n)'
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

// Pictures and a recording in the conversation. The recording is a file the command wrote, so its time has to fit.
const film = join(code, 'acme-web', 'test-results', 'dark-mode.webm')
session('acme-web', 'Dark mode for the invoices page', 1, 95, [
  ['user', 'Give the invoices page a dark mode. Show me what it looks like, on a phone too.'],
  ['assistant', [text('I’ll add the dark colours as tokens, then open the page and look at it.')]],
  ...call('Read', { file_path: `${P}\\src\\styles\\tokens.css` }, ':root {\n  --bg: #f5f6f9;\n  --card: #ffffff;\n}'),
  ...call('Edit', { file_path: `${P}\\src\\styles\\tokens.css`, old_string: '  --card: #ffffff;\n}', new_string: "  --card: #ffffff;\n}\n\n:root[data-theme='dark'] {\n  --bg: #13161c;\n  --card: #1b1f28;\n  --line: #2b313d;\n  --text: #e9ecf2;\n  --muted: #98a2b4;\n  --accent: #7d9bff;\n}" }, 'The file has been updated.'),
  ...call('Write', { file_path: `${P}\\src\\components\\ThemeSwitch.tsx`, content: "import { useTheme } from '../hooks/useTheme'\n\nexport function ThemeSwitch() {\n  const [theme, setTheme] = useTheme()\n  const dark = theme === 'dark'\n  return (\n    <button role=\"switch\" aria-checked={dark} aria-label=\"Dark mode\" onClick={() => setTheme(dark ? 'light' : 'dark')}>\n      <Sun /> <Moon />\n    </button>\n  )\n}\n" }, 'File created successfully.'),
  ...call('mcp__playwright__browser_take_screenshot', { filename: 'invoices-light.png' }, [picture('light')]),
  ...call('mcp__playwright__browser_take_screenshot', { filename: 'invoices-dark.png' }, [picture('dark')]),
  ...call('mcp__playwright__browser_take_screenshot', { filename: 'invoices-phone.png', width: 390 }, [picture('phone')]),
  ...call('Bash', { command: 'npx playwright test dark-mode --video', description: 'Record the switch in action' }, '  ✓ dark-mode.spec.ts (2.4s)\n\n  Video: test-results/dark-mode.webm'),
  ['assistant', [text('The invoices page now has a **dark mode**. The switch at the top right turns it on, and the page remembers your choice.\n\n- Every text has at least a 4.5 to 1 contrast, the coloured labels too.\n- On a phone the table turns into cards, and nothing scrolls sideways.')]]
])
mkdirSync(dirname(film), { recursive: true })
writeFileSync(film, readFileSync(join(pages, 'dark-mode.webm')))
utimesSync(film, new Date(now - 95 * MIN - 100_000), new Date(now - 95 * MIN - 100_000))
// This one runs into its account's limit when it goes on.
session('docs-site', 'Upgrade guide for version 3', 1, 12, quick('Outline an upgrade guide for version 3.', 'Version 3 has three breaking changes: sign-in tokens, webhook signatures and error codes. I’d give each one a page with a before and an after.'))
session('acme-web', 'Why is the dashboard slow on first load?', 1, 4 * 60, quick('The dashboard takes 4 seconds on first load. Why?', 'Three requests run one after another. Running them in parallel brings first load to 1.1s.'))
session('acme-web', 'Upgrade to React 19', 2, 22 * 60, quick('Upgrade the app to React 19.', 'Upgraded. Two components needed changes for the new ref handling.'))
session('acme-api', 'Rate-limit the public endpoints', 1, 50, quick('Add rate limiting to the public API endpoints.', 'Added a token-bucket limiter: 60 requests a minute per API key.'))
session('acme-api', 'Write a migration for invoice line items', 1, 7 * 60, quick('Write a migration that splits invoice line items into their own table.', 'Migration written and tested against a copy of staging.'))
session('acme-api', 'Flaky webhook retry test', 0, 2 * DAY / MIN, quick('test_webhook_retry fails about one run in ten. Fix it.', 'The test relied on wall-clock time. It now uses a fake clock.'))
session('docs-site', 'Document the new export API', 0, 3 * 60, quick('Write docs for the invoice export endpoint.', 'Added a page with request and response examples.'))
session('docs-site', 'Fix broken links after the restructure', 2, 3 * DAY / MIN, quick('Find and fix broken links after we moved the guides.', 'Fixed 23 links and added redirects for the old URLs.'))

// --- Usage history for the Usage tab --------------------------------------------------------

const K = 1000
const M = 1_000_000
const stats = {}
accounts.forEach((a, i) => {
  stats[a.id] = {}
  for (let d = 13; d >= 0; d--) {
    const k = (1 + Math.sin(d * 1.7 + i * 2)) * (3 - i) + 2
    const [input, output, read, write] = [k * 30_000, k * 62_000, k * 4_100_000, k * 290_000].map(Math.round)
    stats[a.id][dayOf(now - d * DAY)] = {
      turns: Math.round(k * 6), inputTokens: input, outputTokens: output, cacheReadTokens: read, cacheWriteTokens: write,
      estCostUsd: Math.round((input * 4 + output * 20 + read * 0.2 + write * 5) / 10_000) / 100
    }
  }
})

// --- The studio in the office view ------------------------------------------------------------

const hex = (list) => list.split(' ').map((c) => `#${c}`)
/** A desk somebody designed for themselves (Workspace in src/shared/office.ts). */
const desk = (monitors, editor, [kbCase, keys, accent, glow], [pad0, pad1, pad2], art, o) => ({
  monitors, bezel: '#23262e', editor: hex(editor),
  keyboard: { size: o.keyboard, case: `#${kbCase}`, keys: `#${keys}`, accent: `#${accent}`, glow: glow ? `#${glow}` : null },
  mouse: { shape: o.mouse, color: `#${keys}`, accent: `#${accent}` },
  pad: { wide: true, pattern: 'art', colors: [`#${pad0}`, `#${pad1}`, `#${pad2}`], art },
  mug: `#${accent}`, lamp: o.lamp, plant: o.plant, toys: o.toys, strip: glow ? `#${glow}` : null, motto: o.motto
})
const PIXELS = {
  invader: ['0000010000100000', '0000001001000000', '0000011111100000', '0000110110110000', '0001111111111000', '0001011111101000', '0001010000101000', '0000001001000000'],
  waves: ['0000000000000000', '0110000110000110', '1001001001001001', '0000110000110000', '2200002200002200', '0022220022220022', '0000000000000000', '1111111111111111'],
  sun: ['0000000200000000', '0002000200020000', '0000201110200000', '0000011111000000', '0222011111022200', '0000011111000000', '0000201110200000', '0002000200020000'],
  mountains: ['0000000000002200', '0000100000022220', '0001110000002200', '0011111001000000', '0111111111100000', '1111111111110010', '1111111111111111', '2222222222222222'],
  heart: ['0000110001100000', '0001111011110000', '0001111111110000', '0000111111100000', '0000011111000000', '0000001110000000', '0000000100000000', '0000000000000000'],
  book: ['0000000000000000', '0011110001111000', '0122221012222100', '0122221012222100', '0122221012222100', '0122221012222100', '0111111111111100', '0000000100000000'],
  rocket: ['0000000110000000', '0000001111000000', '0000001221000000', '0000001221000000', '0000011111100000', '0000111111110000', '0000101111010000', '0000002222000000']
}
const looks = { hair: 0, style: 'short', skin: 0, outfit: 'tee', top: 0, pants: 0, hat: 'none', hatColor: 0, glasses: false, beard: false }
const people = [
  ['mia', 'Mia', 'programmer', { hair: 3, style: 'bun', skin: 2, outfit: 'hoodie', top: 4, glasses: true }, { kind: 'sedan', color: 2, model: 'voltra', mods: { underglow: '#7aa2f7', tint: 'dark', wheels: 'sport' } }, ['coffee', 'gamer', 'neat'], 41,
    desk('triple', '16181d e6e8ec 7aa2f7 9ece6a f7768e', ['23262e', 'e6e8ec', 'f7768e', '7aa2f7'], ['1b2540', '7aa2f7', 'f7768e'], PIXELS.invader, { keyboard: 'split', mouse: 'vertical', lamp: 'moon', plant: 'cactus', toys: ['duck', 'robot'], motto: 'ship it on Thursday' })],
  ['noor', 'Noor', 'ui', { hair: 2, style: 'long', skin: 3, outfit: 'blazer', top: 5 }, { kind: 'van', color: 3, model: 'camper', extra: 'flowers' }, ['tea', 'plants', 'music'], 28,
    desk('ultrawide', 'fdf6e3 3b3a32 b0478f 2b8a8a d0762b', ['f3e6d2', 'ffffff', 'e08a5a', null], ['f7d9c4', 'e08a5a', '8a5a83'], PIXELS.waves, { keyboard: 'compact', mouse: 'classic', lamp: 'arm', plant: 'bonsai', toys: ['headphones', 'photo'], motto: 'one more pixel' })],
  ['leo', 'Léo', 'artist2d', { hair: 1, style: 'curly', skin: 4, outfit: 'stripes', top: 1, hat: 'beret', hatColor: 1 }, { kind: 'pickup', color: 5, model: 'hauler', mods: { livery: 'flames', wheels: 'chrome' } }, ['cats', 'collector', 'messy'], 33,
    desk('stacked', '2b213a f4e9ff ff7edb 72f1b8 fede5d', ['3a2b50', 'fede5d', 'ff7edb', 'ff7edb'], ['2b3a67', 'c9d6ff', 'fede5d'], PIXELS.mountains, { keyboard: 'tiny', mouse: 'gaming', lamp: 'lava', plant: 'flower', toys: ['dino', 'plush', 'cube'], motto: 'light from top left' })],
  ['tomas', 'Tomás', 'writer', { hair: 4, style: 'short', skin: 1, outfit: 'tee', top: 7, pants: 3, beard: true, glasses: true }, { kind: 'sedan', color: 6, model: 'metro', extra: 'rack' }, ['books', 'tea', 'joker'], 22,
    desk('portrait', '1f1a14 f0e2c4 e0a83c 9cc77a d9776a', ['4a3526', 'efe0c2', '9cc77a', null], ['31431f', 'efe0c2', 'e0a83c'], PIXELS.book, { keyboard: 'compact', mouse: 'ball', lamp: 'banker', plant: 'succulent', toys: ['globe', 'photo'], motto: 'cut a third' })],
  ['ines', 'Ines', 'researcher', { hair: 7, style: 'ponytail', skin: 0, outfit: 'overalls', top: 9, pants: 1 }, { kind: 'sport', color: 1, model: 'dash', mods: { livery: 'racing', spoiler: 'wing', wheels: 'gold' } }, ['night', 'sporty', 'collector'], 17,
    desk('single', '0d1b2a d8e8ff 7cc4ea f6c945 ef6f6c', ['14233a', '7cc4ea', 'f6c945', '7cc4ea'], ['14233a', 'd8e8ff', 'ef6f6c'], PIXELS.rocket, { keyboard: 'full', mouse: 'gaming', lamp: 'arm', plant: 'none', toys: ['rocket', 'camera', 'figure'], motto: 'source?' })],
  ['ada', 'Ada', 'tester', { hair: 5, style: 'bob', skin: 0, outfit: 'dress', top: 2 }, { kind: 'beetle', color: 4, model: 'bean' }, ['quiet', 'retro', 'books'], 25,
    desk('crt', '0c1a14 b8f5cf 4fd18b f2c14e ef6f6c', ['d9d2c0', 'efe9da', 'b85c4a', null], ['3d2130', 'ef6f6c', 'f2c14e'], PIXELS.heart, { keyboard: 'full', mouse: 'ball', lamp: 'banker', plant: 'succulent', toys: ['globe', 'speaker'], motto: 'works on my machine?' })],
  ['kiko', 'Kiko', 'devops', { hair: 0, style: 'short', skin: 3, outfit: 'hoodie', top: 6, hat: 'cap', hatColor: 2 }, { kind: 'pickup', color: 4, model: 'mudlark', mods: { wheels: 'sport' } }, ['tea', 'neat', 'sporty'], 19,
    desk('dual', '1c1f26 e6e8ec 7cc4ea 8fd694 f0a35c', ['2f3542', 'e6e8ec', '8fd694', '8fd694'], ['14233a', '7cc4ea', '8fd694'], PIXELS.rocket, { keyboard: 'compact', mouse: 'vertical', lamp: 'arm', plant: 'cactus', toys: ['robot', 'cube'], motto: 'green on Friday' })],
  ['bram', 'Bram', 'data', { hair: 4, style: 'curly', skin: 1, outfit: 'stripes', top: 8, glasses: true }, { kind: 'sedan', color: 0, model: 'trundle', mods: { livery: 'wood' } }, ['coffee', 'books', 'plants'], 14,
    desk('ultrawide', 'fdf6e3 3b3a32 2b8a8a b0478f d0762b', ['f3e6d2', 'ffffff', '2b8a8a', null], ['f7d9c4', '2b8a8a', 'd0762b'], PIXELS.waves, { keyboard: 'full', mouse: 'classic', lamp: 'moon', plant: 'bonsai', toys: ['globe', 'duck'], motto: 'count it twice' })],
  ['juno', 'Juno', 'marketing', { hair: 6, style: 'long', skin: 2, outfit: 'blazer', top: 3 }, { kind: 'sport', color: 6, model: 'sunday', mods: { wheels: 'white' } }, ['music', 'joker', 'cats'], 11,
    desk('single', '2b213a f4e9ff ff7edb 72f1b8 fede5d', ['3a2b50', 'fede5d', 'ff7edb', null], ['2b3a67', 'ff7edb', 'fede5d'], PIXELS.heart, { keyboard: 'tiny', mouse: 'classic', lamp: 'lava', plant: 'flower', toys: ['camera', 'plush'], motto: 'say it plainly' })]
]
const said = (kind, words, job, days) => ({ id: randomUUID().slice(0, 8), at: now - days * DAY, kind, text: words, job, jobId: null, doing: '', reached: 'next' })
/** Kinds of files and tools they've worked with. */
const KNOWS = { programmer: ['ts', 'tsx', 'css', 'json', 'Bash', 'git', 'sql'], ui: ['css', 'tsx', 'svg', 'html'], artist2d: ['svg', 'png'], writer: ['md', 'html'], researcher: ['md', 'WebSearch', 'WebFetch'], tester: ['ts', 'tsx', 'Bash'], devops: ['json', 'Bash', 'git'], data: ['sql', 'json'], marketing: ['md'] }
/** When somebody was employee of the hour. */
const best = { mia: [3, 27, 50, 123], noor: [26, 99], leo: [51], ada: [28] }
const workers = people.map(([id, name, role, look, car, traits, jobs, wish], i) => ({
  id, name, role, look: { ...looks, ...look }, car: { extra: 'none', ...car }, traits, model: '', effort: 'default', hiredAt: now - (23 - i * 2) * DAY, wish, ownDesign: true,
  bought: ['mug', 'pad', 'keyboard', 'mouse', 'plant', 'toys', 'lamp', 'monitors', 'strip'], savings: (310 - i * 30) * K, rate: (185 - i * 12) * K, owed: 0, paid: (23 - i * 2) * (170 - i * 11) * K, raise: null, askedAt: now, askedWon: 9,
  awards: (best[id] ?? []).map((ago, n) => ({ at: Math.floor(now / HOUR - ago) * HOUR, changes: 240 + n * 57 + i * 31, applause: n % 2, tokens: (2.1 + n * 0.4) * M })).reverse(), won: best[id]?.length ?? 0, range: KNOWS[role], tokens: jobs * 1.9 * M, jobs, failed: i % 2, tools: jobs * 17, errors: jobs, files: jobs * 3,
  added: jobs * 96, removed: jobs * 31, thoughts: jobs * 9, workMs: jobs * 6 * MIN, papers: 4 + ((i * 5) % 9), lastWorkAt: now - 6 * MIN, hunger: 34 + i * 5, thirst: 41 - i * 4, energy: 82 - i * 5, fun: 74 - i * 5,
  feedback: i ? [] : [said('applause', 'Small functions with a test each. Keep that.', 'Add CSV export', 2), said('criticism', 'Don’t add a package for something ten lines can do.', 'Format invoice dates', 5)],
  agents: [`${id}-${role}`]
}))
const tier = 2
/** The player's and Claude's. */
const own = (car, wish) => ({ car: { kind: 'sedan', color: 0, extra: 'none', ...car }, bought: ['mug', 'pad', 'keyboard', 'mouse', 'plant', 'lamp', 'monitors', 'headset', 'chair', 'desk'], wish: { desk: { style: 'oak', color: '#8a5a3a' }, chair: { style: 'mesh', color: '#2f3542' }, controller: null, headset: { style: 'over', color: '#e6e8ec' }, ...wish } })
/**
 * How the studio is furnished: studio.json, a layout by the app's own "Auto decorate". DEMO_PLAIN has only what
 * a studio needs, so that "Auto decorate" has something to show.
 */
const layout = JSON.parse(readFileSync(process.env.DEMO_LAYOUT ?? join(import.meta.dirname, 'studio.json'), 'utf8'))
const plain = [
  ['manager', 16, 14], ['board', 22, 14], ['cabinet', 26, 14, 1], ['printer', 27, 14], ['network', 28, 14], ['counter', 30, 14, 1], ['coffee', 33, 14], ['cooler', 34, 14], ['fridge', 35, 14, 2], ['safe', 37, 14], ['server', 41, 14],
  ...[...people.map((p) => p[0]), 'you'].map((who, i) => ['desk', 16 + (i % 5) * 5, i < 5 ? 18 : 22, i % 5, who]),
  ['sofa', 39, 26, 3], ['plant', 15, 27], ['window', 16, 0], ['window', 30, 0], ['clock', 29, 0], ['mat', 28, 26, 1]
].map(([item, x, y, tint = 0, worker], i) => ({ id: `demo-${i}`, item, x, y, turn: 0, tint, ...(worker ? { worker } : {}) }))
const { items, wall, floor } = process.env.DEMO_PLAIN ? { items: plain, wall: 0, floor: 0 } : { ...layout, items: layout.items.map((p, i) => ({ id: `demo-${i}`, ...p })) }
for (const p of items) {
  const why = cantPlace(p, items, tier, p.id)
  if (why) throw new Error(`${p.item} at ${p.x}, ${p.y}: ${why}`)
}
// --- What the studio did so far: their web app, and who changed what in it ---

const web = join(code, 'acme-web')
mkdirSync(web, { recursive: true })
try {
  execFileSync('git', ['init', '-q'], { cwd: web, stdio: 'ignore' })
} catch {
  /* no git here: the project page says that it isn't a repository */
}
const put = (path, text) => {
  const file = join(web, path)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, text)
}
/** The rest of the project, which nobody in the studio touched. */
for (const [path, text] of Object.entries({
  'package.json': '{\n  "name": "acme-web",\n  "private": true,\n  "scripts": {\n    "dev": "vite",\n    "test": "vitest run",\n    "typecheck": "tsc --noEmit"\n  }\n}\n',
  '.gitignore': 'node_modules\ntest-results\n', 'README.md': '# acme-web\n\nThe web app of Acme: invoices for small shops.\n', 'index.html': '<div id="root"></div>\n<script type="module" src="/src/main.tsx"></script>\n',
  'tsconfig.json': '{ "compilerOptions": { "strict": true, "jsx": "react-jsx" } }\n', 'vite.config.ts': 'export default {}\n', 'src/main.tsx': "createRoot(document.getElementById('root')!).render(<App />)\n",
  'src/App.tsx': 'export function App() {\n  return <Router routes={routes} />\n}\n', 'src/pages/Settings.tsx': 'export function Settings() {\n  const user = useUser()\n  return <Page title="Settings">…</Page>\n}\n', 'src/pages/Dashboard.tsx': 'export function Dashboard() {}\n',
  'src/billing/proration.ts': 'export function prorate(cents: number, days: number, of: number) {\n  return Math.round((cents * days) / of)\n}\n', 'src/hooks/useInvoices.ts': 'export function useInvoices(filters: InvoiceFilters) {\n  return useQuery(["invoices", filters], () => api.invoices.list(filters))\n}\n'
})) put(path, text)

/** Who, what, hours ago, million tokens, the verdict and the files: path, lines added (as they are, or how many) and removed. */
const history = [
  ['mia', 'Show totals in the invoice list', 123, 3.1, null, [['src/pages/Invoices.tsx', 48, 12], ['src/lib/money.ts', 31, 0]]],
  ['noor', 'New layout for the customer page', 99, 3.4, 'applause', [['src/pages/Customer.tsx', 142, 88], ['src/styles/layout.css', 64, 21]]],
  ['tomas', 'Help page about sending invoices', 76, 1.2, null, [['help/send-an-invoice.md', 58, 0]]],
  ['leo', 'Icons for paid, open and late', 51, 1.6, 'applause', [['src/icons/paid.svg', 9, 0], ['src/icons/open.svg', 8, 0], ['src/icons/late.svg', 11, 0]]],
  ['mia', 'Remember the last filters', 50, 2.9, null, [['src/hooks/useFilters.ts', 44, 9], ['src/pages/Invoices.tsx', 12, 7]]],
  ['noor', 'Rework the filter bar', 30, 2.6, null, [['src/components/FilterBar.tsx', 96, 71], ['src/styles/layout.css', 27, 18]]],
  ['ada', 'Test the filter bar with a keyboard', 28, 2.2, 'applause', [['src/components/FilterBar.test.tsx', 87, 0]]],
  ['leo', 'Draw the empty state', 27, 1.4, 'applause', [['src/icons/no-invoices.svg', 34, 0], ['src/components/EmptyState.tsx', 22, 6]]],
  ['ines', 'Compare three CSV libraries', 22, 1.1, 'applause', [['notes/csv-libraries.md', 41, 0]]],
  ['mia', 'Add CSV export', 21, 3.8, 'applause', [
    ['src/lib/csv.ts', ["const quote = (v: unknown) => `\"${String(v ?? '').replaceAll('\"', '\"\"')}\"`", '', '/** Spreadsheets want the mark at the start, or accents come out wrong. */', 'export function toCsv(rows: Invoice[], columns: Column[]) {', "  const lines = rows.map((r) => columns.map((c) => quote(c.value(r))).join(','))", "  return '\\ufeff' + [columns.map((c) => quote(c.title)).join(','), ...lines].join('\\r\\n')", '}'], 0],
    ['src/components/ExportButton.tsx', ['export function ExportButton({ filters }: { filters: InvoiceFilters }) {', '  const [busy, run] = useBusy(() => exportInvoicesCsv(filters))', '  return <Button disabled={busy} onClick={run}>Export CSV</Button>', '}'], 0], ['src/pages/Invoices.tsx', 6, 2]]],
  ['ada', 'Try the export with odd names', 20, 2.1, null, [['src/lib/csv.test.ts', 73, 0]]],
  ['tomas', 'Explain the export in the help', 19, 0.9, null, [['help/export.md', 36, 0], ['help/index.md', 1, 0]]],
  ['mia', 'Format dates for every country', 3.2, 1.7, null, [['src/lib/dates.ts', ["export function formatDay(d: Date, locale = navigator.language) {", "  return d.toLocaleDateString(locale, { day: 'numeric', month: 'long' })", '}'], 14], ['src/pages/Invoices.tsx', 5, 5]]],
  ['noor', 'More room between the rows on phones', 2.4, 0.8, null, [['src/styles/layout.css', ['@media (max-width: 480px) {', '  .invoice-row { padding-block: 14px; }', '}'], 4]]]
]
const [jobs, edits] = [[], []]
history.forEach(([who, title, agoHours, tokens, verdict, files], n) => {
  const name = people.find((x) => x[0] === who)[1]
  const endedAt = now - agoHours * HOUR
  const id = `toolu_demojob${n}`
  const changed = files.map(([path, plus, removed], i) => {
    const lines = Array.isArray(plus) ? plus : null
    const added = lines?.length ?? plus
    if (lines) put(path, lines.join('\n') + '\n')
    else if (!existsSync(join(web, path))) put(path, '\n'.repeat(added))
    edits.push({ at: endedAt - (files.length - i) * MIN, who, name, commit: id, title, path: join(web, path), added, removed, ...(lines ? { lines: lines.map((l) => `+${l}`) } : {}) })
    return { path: join(web, path), added, removed, edits: 1 }
  })
  jobs.push({
    id, worker: who, who: name, sessionId: mainSession, agentId: null, title, brief: '', status: 'done', startedAt: endedAt - 14 * MIN, endedAt,
    tokens: tokens * M, tools: 14, errors: 0, rounds: 1, files: changed, models: [], images: [], report: 'Done.', verdict, context: 0.2
  })
})
/** What they wrote to Claude about it, in Hallway. */
const wrote = (from, minutesAgo, kind, values) => ({ id: `demo-${from}-${kind}-${minutesAgo}`, at: now - minutesAgo * MIN, from, kind, values })
const chat = [
  wrote('mia', 3.2 * 60 + 14, 'started', { job: 'Format dates for every country' }), wrote('mia', 3.2 * 60 + 3, 'testsPass', { job: 'Format dates for every country' }), wrote('mia', 3.2 * 60, 'finished', { job: 'Format dates for every country' }),
  wrote('noor', 2.4 * 60 + 12, 'started', { job: 'More room between the rows on phones' }), wrote('noor', 2.4 * 60, 'finished', { job: 'More room between the rows on phones' })
]

const days = {}
for (let d = 22; d >= 0; d--) days[dayOf(now - d * DAY)] = { income: (6 + ((d * 5) % 11)) * M, clients: 0, wages: (780 + ((d * 7) % 23) * 20) * K, overhead: 0, upkeep: 200 * K, shop: d % 6 === 1 ? (3 + (d % 4)) * M : 0 }
writeFileSync(
  join(demo, 'office.json'),
  JSON.stringify({
    version: 2, founded: now - 23 * DAY, name: 'Acme Studio', funds: 186.4 * M, delivery: 0, level: 1, earned: 1.8 * M, incomeAt: now + 4 * MIN, rent: 60 * K, loan: 0, payday: { every: 5 * MIN, next: now + 4 * MIN },
    // Open on whichever day the pictures are taken
    hours: { days: [...new Set([1, 2, 3, 4, 5, new Date(now).getDay()])].sort(), from: 9 * 60, to: 17 * 60 }, control: 'auto', tier, wall, floor, ownWalls: [...new Set([0, wall])], ownFloors: [...new Set([0, 5, floor])],
    lot: { level: 1, surface: 'paving', surfaces: ['tarmac', 'paving'], marking: 'lines', markings: ['lines'], paint: 0, bays: {}, show: null },
    // The janitor, a dog and a cat. Lively, but nobody spills anything while a picture is taken (see calm() in capture.mjs).
    helpers: [{ id: 'demo-janitor', name: 'Otis', look: uniform({ ...looks, hair: 5, style: 'short', skin: 4, beard: true }), hiredAt: now - 12 * DAY, shift: 'team' }],
    pets: [{ id: 'cat', kind: 'cat', coat: 3, name: 'Biscuit', at: now - 20 * DAY, neck: 'bell', own: ['bell'], bonds: {} }, { id: 'demo-dog', kind: 'dog', coat: 0, name: 'Maple', at: now - 14 * DAY, neck: 'bandana', own: ['bandana'], bonds: {} }],
    items, workers, hired: workers.length,
    mine: own({ kind: 'pickup', color: 3, model: 'wedge', mods: { underglow: '#f6c945', wheels: 'chrome' } }, desk('dual', '1c1f26 e6e8ec f0a35c 8fd694 7cc4ea', ['2f3542', 'e6e8ec', 'f0a35c', null], ['2b3a67', 'f0a35c', 'fede5d'], PIXELS.sun, { keyboard: 'compact', mouse: 'classic', lamp: 'arm', plant: 'bonsai', toys: ['camera'], motto: 'ask the team first' })),
    manager: { ...own({ color: 5, model: 'comet', mods: { tint: 'light' } }, desk('ultrawide', '201a17 f3e6dc d97757 e8b48f a7c4a0', ['3a2a22', 'f3e6dc', 'd97757', 'd97757'], ['3a2a22', 'd97757', 'f3e6dc'], PIXELS.sun, { keyboard: 'split', mouse: 'classic', lamp: 'banker', plant: 'succulent', toys: ['globe'], motto: 'one job each' })), feedback: [], papers: 2, thoughts: 60, tokens: 41 * M, jobs: 64, savings: 540 * K, owed: 0, paid: 6.9 * M },
    jobs, edits, chat, news: [], days, ownDesks: true, sessions: [mainSession], network: { router: true, switch: true, wired: items.filter((i) => i.item === 'desk').map((i) => i.id) }, countedTo: now, seen: [], left: []
  })
)
// What Mia wrote down on an earlier job
mkdirSync(join(demo, 'office'), { recursive: true })
const csv = jobs.find((j) => j.title === 'Add CSV export')
writeFileSync(
  join(demo, 'office', 'thoughts-mia.json'),
  JSON.stringify([
    ['The table only has the page you’re looking at. The export has to fetch every page with the same filters, or people get 50 rows and don’t notice.', 'Reading useInvoices.ts'],
    ['Names with commas would break the columns. So every field gets quotes, and quotes inside are doubled.', 'Writing csv.ts'],
    ['Dates as `2026-06-08`: spreadsheets in every country read those the same way.', 'Editing csv.ts'],
    ['Accents were wrong when I opened it in a spreadsheet. It wants a marker at the start of the file.', 'Run the export tests']
  ].map(([text, then], i) => ({ at: now - 21 * HOUR - (7 - i) * MIN, text, jobId: csv.id, job: csv.title, then })))
)

// --- The project's board --------------------------------------------------------------------------

const card = (who) => { const w = workers.find((x) => x.id === who); return w && { id: w.id, name: w.name, role: ROLE[w.role].title, look: w.look } }
const milestones = [
  ['Version 3', 'Everything customers were promised for the spring.', '2026-06-26', false], ['Invoices on a phone', 'Reading and sending them without a computer.', '2026-07-17', false]
].map(([title, text, due, closed], i) => ({ id: `M${i + 1}`, title, text, due, closed, url: null, number: null, taken: false, held: null, sent: null }))
/** Title, kind, labels, milestone, by, who, hours ago, and the note once it's closed. */
const board = [
  ['The first page comes out empty in Safari', 'bug', ['invoices'], 'M1', 'Ada', 'mia', 2],
  ['Late invoices get no reminder on a holiday', 'bug', ['billing'], 'M1', 'Ada', 'kiko', 5],
  ['The sum doesn’t fit on small phones', 'bug', ['layout'], 'M2', 'Ada', 'noor', 7],
  ['Icons for the three payment methods', 'task', [], 'M2', 'Claude', 'leo', 20],
  ['Explain VAT for customers abroad', 'task', ['help'], 'M1', 'Claude', 'tomas', 26],
  ['Remember the size of the columns', 'idea', [], null, 'Noor', null, 30],
  ['Export with odd names', 'bug', [], 'M1', 'Ada', 'mia', 44, 'Quotes inside a name are doubled now.'], ['Icons for paid, open and late', 'task', [], 'M1', 'Claude', 'leo', 60, 'Drawn in three sizes.'],
  ['Help page about the export', 'task', [], 'M1', 'Claude', 'tomas', 62, 'It’s in the help, under Export.'], ['Filter bar with a keyboard', 'bug', [], 'M1', 'Ada', 'noor', 70, 'Tab reaches every filter.'],
  ['Dates in the customer’s country', 'task', [], 'M1', 'Claude', 'mia', 75, 'They follow the browser.'], ['More room between rows on phones', 'task', [], 'M2', 'Claude', 'noor', 80, 'Rows have 14 pixels more.']
].map(([title, kind, labels, milestone, by, who, hours, note], i, all) => ({
  id: `B${all.length - i}`, title, text: '', kind, labels, milestone, by, who: card(who) ?? null, state: note ? 'closed' : 'open', dropped: false, fix: note ? { note, by: card(who).name, commit: null, pull: null, url: null } : null,
  security: false, taken: false, outside: false, github: null, createdAt: now - (hours + 8) * HOUR, updatedAt: now - hours * HOUR, closedAt: note ? now - hours * HOUR : null, send: false, held: null, cleared: false, sent: null, tried: null, notes: []
}))
mkdirSync(join(demo, 'outreach'), { recursive: true })
writeFileSync(join(demo, 'outreach', 'demo-launch.board.json'), JSON.stringify({ version: 1, mode: 'here', owner: false, agreed: null, notice: null, issues: board, milestones, next: { issue: board.length + 1, milestone: milestones.length + 1 }, made: [], changes: [], filed: [], labels: [], looked: now }))

// --- A theme of their own ---------------------------------------------------------------------

mkdirSync(join(demo, 'themes'), { recursive: true })
writeFileSync(
  join(demo, 'themes', 'harbour.json'),
  JSON.stringify(
    {
      name: 'Harbour',
      extends: 'slate',
      colors: {
        background: '#10212b', sidebar: '#0b1922', surface: '#152a36', raised: '#1c3644', menu: '#1c3644', border: '#1f3b4a', borderStrong: '#2f5366', text: '#e6f1f2', textMuted: '#9dbac2', textFaint: '#6d8d97',
        accent: '#ff8a5c', accentText: '#1b0f08', control: '#4fc3b8', userBubble: '#1d4150', composer: '#17303d', composerBorder: '#2f5366', codeBackground: '#0b1922'
      },
      shape: { radius: 10, radiusLarge: 18 }
    },
    null,
    2
  ) + '\n'
)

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
        lastCwd: join(code, 'acme-web'),
        autoUpdate: false,
        autoUpdateClaude: false,
        officeMode: 'shared' // the demo's studio works on everything
      },
      accounts,
      sessionAccounts,
      projects: [
        {
          id: 'demo-launch', name: 'Spring launch', folders: [join(code, 'acme-web'), join(code, 'acme-api')], url: 'https://claude.ai/code/projects/browse', createdAt: now - 9 * DAY,
          instructions: 'Acme makes invoicing software for small shops. Version 3 goes out on 26 June.\n\nUse the tokens in src/styles, never raw colours. Every change needs a test, and a line in the changelog.'
        }
      ],
      sessionProjects: {},
      lastVersion: readChangelog(readFileSync(new URL('../../CHANGELOG.md', import.meta.url), 'utf8'), false)[0].version, // so that no list of changes opens
      usage: {},
      stats,
      rr: 0
    },
    null,
    2
  )
)
console.log(`Demo data written to ${demo}`)

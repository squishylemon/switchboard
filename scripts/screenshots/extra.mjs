// More pictures of the office: a season, the network rack and auto decorate. Each needs a run of its own (APART in
// capture.mjs). They use the simulation itself (`sim`, from grab() there) to look at one place.
export default async function extra({ wants, studio, DARK, busy, click, choose, dice, resize, evaluate, waitFor, shot, sleep, larger }) {
  const look = (zoom, x, y) => evaluate(`sim.follow = false; sim.goal = null; sim.zoomTo(${zoom}); sim.goal = null; sim.cam.x = ${x}; sim.cam.y = ${y}`)

  if (wants('office-season')) {
    await studio(DARK)
    await resize(1440, 1000)
    await busy()
    await sleep(300)
    await shot('office-season')
  }
  if (wants('office-rack')) {
    // A rule from the start, so that it holds for the session that comes. Two of the team then ask for a site that isn't listed.
    await studio('')
    const office = await evaluate('sim.state.id')
    await evaluate(`switchboard.invoke('network:set', ${JSON.stringify(office)}, { level: 'sites', sites: ['github.com', 'w3.org'].map((host) => ({ host, below: true })) })`)
    await studio(DARK)
    await busy()
    await click('.o-tools button', 'Studio')
    await click('.o-panel button', 'Network rack')
    await click('.rack-devices button', 'Router')
    await waitFor(`document.querySelectorAll('.router-refused > li').length >= 2`, 'what was refused')
    await resize(1440, 1000)
    await larger()
    await sleep(500)
    await evaluate(`document.querySelector('.router-refused').scrollIntoView({ block: 'end' })`)
    await evaluate(`document.querySelector('.router-refused').closest('.o-scroll').scrollTop += 14`) // past the last of the heading above
    const at = await evaluate(`(() => { const p = sim.state.items.find((i) => i.item === 'network'); return [p.x, p.y] })()`)
    await look(8, at[0] * 16 + 10, at[1] * 16 - 8)
    await sleep(800)
    await shot('office-rack')
  }
  if (wants('office-decorate')) {
    await studio('')
    await click('.o-team-head button') // only the faces, for more room
    await sleep(1500)
    await click('.o-tools button', 'Build')
    await sleep(300)
    await dice(0.2, () => click('.o-btn', 'Auto decorate'))
    await choose('.o-decorate select', 'scandi')
    await click('.o-decorate button[aria-label$=": next"]')
    await sleep(300)
    await waitFor(`/of 100/.test(document.querySelector('.o-panel').innerText)`, 'the layout')
    await look(3, 480, 320)
    await sleep(1500)
    await shot('office-decorate')
  }
}

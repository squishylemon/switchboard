// More pictures of the office: the lock screens, a season, the network rack, auto decorate and life outside.
// They use the simulation itself (`sim`, from grab() in capture.mjs), to pass the time and to look at one place.
export default async function extra({ wants, studio, DARK, busy, click, evaluate, shot, sleep, larger }) {
  const close = async () => {
    if (await evaluate(`!!document.querySelector('.o-panel')`)) await click('.o-panel button[aria-label="Close"]')
  }
  const run = (secs) => evaluate(`(() => { for (let i = 0; i < ${secs} / 0.033; i++) sim.step(0.033) })()`)
  const look = (zoom, x, y) => evaluate(`sim.follow = false; sim.goal = null; sim.zoomTo(${zoom}); sim.cam.x = ${x}; sim.cam.y = ${y}`)

  if (wants('office-lock')) {
    await studio('')
    await run(20)
    await click('.o-team button', 'Léo')
    await sleep(2500)
    await look(4, 420, 300)
    await evaluate(`sim.say = () => {}; for (const a of sim.actors.values()) a.say = null`) // no bubbles in front of the desks
    await sleep(600)
    await shot('office-lock')
    await close()
    await evaluate('sim.fitZoom()')
  }
  if (!wants('office-season', 'office-rack', 'office-decorate', 'office-outside')) return
  await studio(DARK)
  await busy()
  if (wants('office-season')) {
    await sleep(300)
    await shot('office-season')
  }
  if (wants('office-rack')) {
    await click('.o-tools button', 'Studio')
    await click('.o-panel button', 'Network rack')
    await sleep(900)
    await larger()
    await sleep(1200)
    await shot('office-rack')
    await close()
  }
  if (wants('office-decorate')) {
    await click('.o-tools button', 'Build')
    await sleep(300)
    await click('.o-btn', 'Auto decorate')
    await sleep(1500)
    await shot('office-decorate')
    await close()
  }
  if (wants('office-outside')) {
    // The mowers come now. After a while half the lawn is done, and at some point both are where the picture looks.
    await evaluate('sim.firmAt = 0')
    for (let i = 0; i < 40; i++) {
      await run(1.5)
      if (i > 22 && (await evaluate(`['firm0', 'firm1'].every((id) => { const a = sim.actors.get(id); return a && a.x > 735 && a.y > 215 && a.y < 440 })`))) break
    }
    await look(3, 660, 400)
    await sleep(100)
    await shot('office-outside')
  }
}

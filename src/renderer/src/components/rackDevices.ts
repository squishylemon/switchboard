// What the firewall and the router in the rack show, for the picture in the office and for the panel.
import { useCallback, useEffect, useState } from 'react'
import { api } from '../api'
import { knownOf, tellPorts, tellRule, type Known } from '../office/rack'

/** The studio's rule for the network, read once and kept up to date from then on. For as long as its office is open. */
export function useRule(office: string): void {
  useEffect(() => {
    // An event may overtake the first answer, and is newer
    let heard = false
    const off = api.onEvent((e) => { if (e.type === 'network') { tellRule(e.state); if (e.state.office === office) heard = true } })
    api.network.state(office).then((s) => { if (!heard) tellRule(s) }, () => {})
    return off
  }, [office])
}

/** For the rack up close: looks at the ports once when it opens, and whenever `look` is called. */
export function useDevices(office: string): { known: Known; look: () => void; looking: boolean; error: string } {
  const [state, setState] = useState({ looking: true, error: '' })
  const look = useCallback(() => {
    setState({ looking: true, error: '' })
    api.ports.look().then((l) => { tellPorts(l); setState({ looking: false, error: '' }) }, (e: Error) => setState({ looking: false, error: e.message }))
  }, [])
  useEffect(look, [look])
  return { known: knownOf(office), look, ...state }
}

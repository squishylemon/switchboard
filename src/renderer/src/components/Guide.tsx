// The step-by-step instructions of shared/guides, and the one component that draws their pictures.
import { ChevronRight } from 'lucide-react'
import { GUIDES } from '../../../shared/guides'
import { inWords, type Page, type Part, type Step } from '../../../shared/guide'
import { PageLink } from './outreachParts'

/** A simplified page, drawn from data. Nothing in it can be clicked, and screen readers get it in words. */
export function Picture({ pic, step }: { pic: Page; step: number }) {
  const draw = (p: Part, i: number) => <Piece key={i} p={p} step={step} />
  return (
    <span className="pic" role="img" aria-label={inWords(pic, step)}>
      <span className="pic-bar" aria-hidden><i /><i /><i /><b>{pic.at}</b></span>
      <span className="pic-page" aria-hidden>
        {pic.menu && <span className="pic-menu">{pic.menu.map(draw)}</span>}
        <span className="pic-main">{pic.parts.map(draw)}</span>
      </span>
    </span>
  )
}

function Piece({ p, step }: { p: Part; step: number }) {
  const inner = () => {
    switch (p.is) {
      case 'bars': return Array.from({ length: p.count }, (_, i) => <i key={i} />)
      case 'row': case 'box': return p.parts.map((x, i) => <Piece key={i} p={x} step={step} />)
      case 'field': return <><small>{p.label}</small><span className="pic-input">{p.hidden ? '••••••••••••' : p.value ?? ''}</span></>
      case 'switch': case 'tick': case 'choice': return <><i className={p.on ? 'on' : ''} /><span>{p.label}</span></>
      case 'item': return <><span>{p.label}</span><ChevronRight size={12} /></>
      default: return p.label
    }
  }
  return <span className={`pic-${p.is} ${p.mark ? 'here' : ''}`}>{inner()}{p.mark && <em>{step}</em>}</span>
}

function Steps({ steps }: { steps: Step[] }) {
  return (
    <ol className="guide-steps">
      {steps.map((s, i) => (
        <li key={s.text}>
          <span className="guide-n" aria-hidden>{i + 1}</span>
          <div className="guide-say">
            <p>{s.text}</p>
            {s.url && <PageLink url={s.url}>Open this page</PageLink>}
            {s.note && <p className="hint">{s.note}</p>}
            {s.unsure && <p className="hint guide-unsure"><strong>Not confirmed:</strong> {s.unsure}</p>}
          </div>
          <Picture pic={s.pic} step={i + 1} />
        </li>
      ))}
    </ol>
  )
}

/** The steps. `open`: from the start, for somebody who hasn't done it yet. */
export function GuideSteps({ id, name, open, through }: { id: string; name: string; open: boolean; /** Only the way through a service: Switchboard has no other yet. */ through?: boolean }) {
  const g = GUIDES[id]
  if (!g) return null
  return (
    <details className="out-details guide" open={open}>
      <summary>Step by step, with pictures</summary>
      {!through && g.before && <p>{g.before}</p>}
      <Steps steps={through ? g.through ?? [] : g.steps} />
      {[...(!through && g.through ? [{ title: 'Through Buffer or Zernio instead, so you don’t post it yourself', steps: g.through }] : []), ...(g.more ?? [])].map((m) => <details key={m.title} className="out-details guide-more"><summary>{m.title}</summary><Steps steps={m.steps} /></details>)}
      <p className="hint">The pictures are simplified drawings. {g.noHelp ? `${name} has no help about this that we could read on ${g.checked}, so its pages may use other names.` : `We compared the steps with what ${name} says itself on ${g.checked}.`} If a page looks different now, look for a name that means the same.</p>
    </details>
  )
}

/** What it looks like when it worked, and what helps when it didn't. */
export function GuideEnd({ id }: { id: string }) {
  const g = GUIDES[id]
  if (!g) return null
  return (
    <section className="guide-end" aria-label="Did it work?">
      <h4>How you know it worked</h4>
      <p>{g.works}</p>
      <h4>If something goes wrong</h4>
      <dl>{g.problems.map((p) => <div key={p.see}><dt>{p.see}</dt><dd>{p.fix}</dd></div>)}</dl>
    </section>
  )
}

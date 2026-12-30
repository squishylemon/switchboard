// The starting loan (see startLoan.ts): choosing one when the studio opens or while hiring, and what's
// left of it in the books.
import { useState } from 'react'
import { LITTLE, STARTER, type OfficeState } from '../../../shared/office'
import { START, startOffers, type StartOffer } from '../../../shared/startLoan'
import { fmtDate } from '../../../shared/format'
import { api } from '../api'
import { amountText } from '../room/safe'
import { arrows } from './catalogUi'
import { oops } from './OfficePeople'
import { Btn, Ico, Meter, tooDear } from './OfficeUi'

const more = (n: number) => `${n} more ${n === 1 ? 'person' : 'people'}`
const part = `${Math.round(START.share * 100)}%`
const TERMS = `It goes back a little at a time: on each payday ${part} of the income, and only from what’s left after wages and rent. The amount to pay back never grows, however long it takes. A studio gets one starting loan.`

/** What a new studio with an empty safe can have. */
export const FIRST_OFFERS: StartOffer[] = startOffers({ tier: 0, hired: 0, funds: 0, loan: 0, workers: [], items: STARTER })

/** `value`: for how many people, 0 for no loan. */
export function LoanChoice({ offers, value, onPick }: { offers: StartOffer[]; value: number; onPick: (people: number) => void }) {
  return (
    <>
      <div className="o-loan" role="radiogroup" aria-label="Starting loan" onKeyDown={arrows}>
        {[null, ...offers].map((o) => {
          const on = (o?.people ?? 0) === value
          return (
            <button key={o?.people ?? 0} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} onClick={() => onPick(o?.people ?? 0)}>
              <b>{o ? more(o.people) : 'No loan'}</b>
              <span>{o ? `${amountText(o.got)}, pay back ${amountText(o.back)}` : 'Nothing to pay back'}</span>
            </button>
          )
        })}
      </div>
      <p className="o-dim">{TERMS}</p>
    </>
  )
}

/** For a small studio that never had one. Nothing when there's nothing to offer. */
export function LoanCard({ state }: { state: OfficeState }) {
  const offers = startOffers(state)
  const [people, setPeople] = useState(0)
  const [busy, setBusy] = useState(false)
  const pick = offers.find((o) => o.people === people)
  // What stands in the way is worth saying only where there would be an offer without it.
  if (!offers.length) return state.loan >= LITTLE && startOffers({ ...state, loan: 0 }).length ? <p className="o-dim">Once the {amountText(state.loan)} for wages and rent are paid back to the bank, you can take a starting loan for more people.</p> : null
  const take = () => {
    setBusy(true)
    api.office.borrow(state.id, people).catch(oops).finally(() => setBusy(false))
  }
  return (
    <section>
      <h3 className="o-text">A starting loan for more people</h3>
      <LoanChoice offers={offers} value={pick ? people : 0} onPick={setPeople} />
      <div className="o-row"><Btn look="go" icon="coin" disabled={!pick || busy} onClick={take}>{pick ? `Borrow ${amountText(pick.got)}` : 'Choose a size'}</Btn></div>
    </section>
  )
}

/** In the books: what's left of it, or the offer. */
export function LoanBooks({ state }: { state: OfficeState }) {
  const s = state.start
  if (!s) return <LoanCard state={state} />
  if (!s.left) return null
  const dear = tooDear(state, s.left)
  return (
    <section>
      <h3 className="o-text">Starting loan</h3>
      <Meter label="Paid back" value={((s.back - s.left) / s.back) * 100} color="#5fa04e">{amountText(s.back - s.left)} of {amountText(s.back)}</Meter>
      <p className="o-dim">{amountText(s.got)} came in on {fmtDate(s.at)}. {part} of the income goes back on each payday, only from what’s left after wages and rent. You can spend everything in the safe meanwhile.</p>
      <div className="o-row">
        <Btn icon="coin" disabled={!!dear} onClick={() => api.office.repay(state.id).catch(oops)}>Pay back {amountText(s.left)} now</Btn>
        {dear && <span className="o-dim">{dear}</span>}
      </div>
    </section>
  )
}

/** On the hiring panel: the offer, or a line about the loan that's running. */
export function LoanHiring({ state }: { state: OfficeState }) {
  if (state.start?.left) return <p className="o-row o-dim" style={{ flexWrap: 'nowrap' }}><Ico name="coin" /> <span>{amountText(state.start.left)} of the starting loan is still to pay back. It doesn’t stop you from hiring.</span></p>
  return <LoanCard state={state} />
}

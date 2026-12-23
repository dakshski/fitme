import { useMemo, useState } from 'react'
import { Shuffle, X } from 'lucide-react'
import { db } from '../db/db'
import type { Plan } from '../db/types'
import { repeats, repeatText, varyRepeats } from '../engine/variants'
import { useData } from '../store'
import { DOW_LONG } from '../util'
import { Btn, Card, H2, IconBtn, List, Row, Sheet, toast } from '../ui/kit'
import { MuscleThumb } from '../ui/body'

/** Offers a second version of any day that is scheduled more than once. Nothing changes until it is accepted. */
export function VaryCard({ plan, canHide }: { plan: Plan; canHide?: boolean }) {
  const key = `vary-hidden-${plan.id}`, [hide, setHide] = useState(() => localStorage.getItem(key)), [open, setOpen] = useState(false), rep = repeats(plan)
  if (!rep.length || (canHide && hide)) return null
  return <Card><H2 right={canHide && <IconBtn icon={X} label="Hide this" className="-my-2 -mr-2" onClick={() => { localStorage.setItem(key, '1'); setHide('1') }} />}>Same day twice?</H2>
    <p className="text-ink2">You do {rep.map(repeatText).join(', ')} with the same exercises. Make a different version for each day.</p>
    <Btn full icon={Shuffle} className="mt-3" onClick={() => setOpen(true)}>See a different version</Btn>{open && <VarySheet plan={plan} onClose={() => setOpen(false)} />}</Card>
}
function VarySheet({ plan, onClose }: { plan: Plan; onClose: () => void }) {
  const { exs, profile, settings } = useData(), rep = repeats(plan), [on, setOn] = useState(() => rep.map((r) => r.day.id))
  const next = useMemo(() => on.reduce((p, id) => varyRepeats(p, exs, profile, settings.lifts, id), plan), [on, plan, exs, profile, settings.lifts]), fresh = next.days.filter((d) => !plan.days.some((x) => x.id === d.id))
  const save = async () => {
    const ok = await db.transaction('rw', db.plans, async () => { const cur = await db.plans.get(plan.id); if (!cur || cur.updatedAt !== plan.updatedAt) return false; await db.plans.put({ ...next, updatedAt: Date.now() }); return true })
    onClose(); if (ok) toast('Plan updated', () => void db.plans.put({ ...plan, updatedAt: Date.now() })); else toast('Your plan has changed since then. Try again')
  }
  return <Sheet title="A different version" onClose={onClose} footer={<Btn full size="lg" variant="primary" disabled={!fresh.length} onClick={() => void save()}>Use {fresh.length > 1 ? 'these' : 'this'}</Btn>}>
    <p className="text-sm text-ink2">Your current exercises stay on the first day. The other day gets these, and you can edit them any time.</p>
    {rep.length > 1 && <div className="mt-3 flex flex-wrap gap-2">{rep.map((r) => { const sel = on.includes(r.day.id); return <button key={r.day.id} aria-pressed={sel} onClick={() => setOn(sel ? on.filter((x) => x !== r.day.id) : [...on, r.day.id])} className={`min-h-10 rounded-full px-4 text-sm font-medium ${sel ? 'bg-accent text-on-accent' : 'bg-raised'}`}>{r.day.name}</button> })}</div>}
    {fresh.map((d) => <div key={d.id} className="mt-5"><h3 className="title text-xl">{d.name}<span className="ml-2 font-sans text-sm font-normal text-ink2">{next.schedule.flatMap((id, i) => (id === d.id ? [DOW_LONG[i]] : [])).join(', ')}</span></h3>
      <List>{d.items.map((i) => { const e = exs.get(i.exerciseId); return <Row key={i.id} lead={<MuscleThumb ex={e} muscle={e?.muscle} size={40} />} title={e?.name} right={<span className="num text-ink2">{i.sets} × {i.repMin}-{i.repMax}</span>} /> })}</List></div>)}</Sheet>
}

import { useState } from 'react'
import { ArrowDown, ArrowUp, Check, Copy, MoreVertical, Pencil, Plus, Trash2 } from 'lucide-react'
import { db, saveSettings } from '../db/db'
import type { Exercise, Plan, PlanDay, PlanItem } from '../db/types'
import { equipLabel, groupOf, KIND_LABEL, muscleLabel } from '../data/exercises'
import { itemFor, leftOut, planFromTemplate, recommendSplit, SPLITS, substitutes } from '../data/splits'
import { dayMinutes, unitOf } from '../engine/training'
import { useData } from '../store'
import { clock, DOW, DOW_LONG, plural, uid, weekday } from '../util'
import { back, go } from '../router'
import { MuscleThumb } from '../ui/body'
import { planWork, toneOf } from '../ui/hero'
import { varyRepeats } from '../engine/variants'
import { Btn, Card, Confirm, cx, Empty, Field, Group, H2, IconBtn, inputCls, List, Row, Screen, Sheet, Stepper, toast } from '../ui/kit'
import { ChangeCard } from './change'
import { ExercisePicker } from './exercises'
import { VaryCard } from './vary'

const savePlan = (p: Plan) => db.plans.put({ ...p, updatedAt: Date.now() })
const copyDay = (d: PlanDay, name = `${d.name} copy`): PlanDay => ({ id: uid(), name, items: d.items.map((i) => ({ ...i, id: uid() })) })

export function WeekStrip({ plan, onPick, doneDays }: { plan: Plan; onPick?: (i: number) => void; doneDays?: boolean[] }) {
  const { today, exs } = useData(), t = weekday(today)
  return <div className="grid grid-cols-7 gap-1.5">{plan.schedule.map((id, i) => {
    const d = plan.days.find((x) => x.id === id), c = d && `var(--m-${toneOf(planWork(d.items), exs)})`, body = <><span className={cx('text-xs', i === t ? 'font-bold text-accent-text' : 'text-ink3')}>{DOW[i]}</span>
      <span style={doneDays?.[i] ? { background: c ?? 'var(--accent)' } : d ? { background: `color-mix(in oklab, ${c} 18%, var(--surface))` } : undefined} className={cx('grid h-14 w-full place-items-center rounded-2xl px-0.5 text-center text-xs leading-tight font-medium break-words', doneDays?.[i] ? 'text-[#1c0d14]' : d ? 'text-ink' : 'text-ink3', i === t && !doneDays?.[i] && 'ring-2 ring-accent ring-inset')}>{doneDays?.[i] ? <Check size={20} aria-label="Done" /> : d ? d.name.replace(/&/g, '& ') : 'Rest'}</span></>
    return onPick ? <button key={i} onClick={() => onPick(i)} aria-label={`${DOW_LONG[i]}: ${d?.name ?? 'rest'}. Change`} className="flex min-w-0 flex-col items-center gap-1">{body}</button> : <div key={i} className="flex min-w-0 flex-col items-center gap-1">{body}</div>
  })}</div>
}

/** Always adds a plan. It only becomes the active one when there was none. */
export function NewPlanSheet({ onClose }: { onClose: () => void }) {
  const { plan, profile, exs, settings } = useData(), all = [...exs.values()], n = profile.picks?.length ?? 0, best = recommendSplit(profile.trainingDays, profile.experience)
  const create = async (p: Plan) => {
    await db.plans.put(p); if (!plan) await saveSettings({ activePlanId: p.id })
    const out = p.split === 'custom' ? [] : leftOut(p, profile, all)
    onClose(); go(`/plan/${p.id}`)
    if (out.length) toast(`No room for ${out.length > 2 ? `${out.length} of your picks` : out.map((e) => e.name).join(' and ')}. You can add ${out.length > 1 ? 'them' : 'it'} to any day.`)
    else if (plan) toast(`Plan added. ${plan.name} is still active`)
  }
  return <Sheet title="New plan" onClose={onClose}><p className="mb-1 text-sm text-ink2">{n ? `Built from the ${plural(n, 'exercise')} you picked. Muscles without a pick use your equipment.` : 'Ready-made splits use only the equipment in your profile.'} Everything can be edited{plan ? `, and ${plan.name} stays as it is` : ''}.</p>
    <List>{SPLITS.map((s) => <Row key={s.id} title={s.name} sub={`${s.perWeek}. ${s.blurb}${s.id === best ? ` Suggested for ${profile.trainingDays} days a week.` : ''}`} onClick={() => void create(varyRepeats(planFromTemplate(s, profile, all, settings.lifts), exs, profile, settings.lifts))} />)}
      <Row title="Custom split" sub="Start with one empty day" onClick={() => { const d: PlanDay = { id: uid(), name: 'Day 1', items: [] }; void create({ id: uid(), name: 'My plan', split: 'custom', days: [d], schedule: [d.id, null, null, null, null, null, null], createdAt: Date.now(), updatedAt: Date.now() }) }} /></List></Sheet>
}

export function Plans() {
  const { plans, plan } = useData(), [add, setAdd] = useState(false), [del, setDel] = useState<Plan | null>(null)
  return <Screen title="Workout plans" backTo="/workout" right={<IconBtn icon={Plus} label="New plan" onClick={() => setAdd(true)} />}>
    {!plans.length && <Empty title="No plans yet" text="Start from a proven split or build your own." action={<Btn variant="primary" onClick={() => setAdd(true)}>Create a plan</Btn>} />}
    {plans.map((p) => <Card key={p.id} className={cx(p.id === plan?.id && 'ring-2 ring-accent')}><H2 right={p.id === plan?.id ? <span className="text-sm font-semibold text-accent-text">Active</span> : undefined}>{p.name}</H2><WeekStrip plan={p} />
      <div className="mt-4 flex gap-2">{p.id !== plan?.id && <Btn size="sm" variant="primary" onClick={async () => { await saveSettings({ activePlanId: p.id }); toast(`${p.name} is now active`) }}>Make active</Btn>}<Btn size="sm" icon={Pencil} onClick={() => go(`/plan/${p.id}`)}>Edit</Btn><div className="flex-1" />
        <IconBtn icon={Copy} label={`Duplicate ${p.name}`} onClick={async () => { const map = new Map(p.days.map((d) => [d.id, copyDay(d, d.name)])); await db.plans.put({ ...p, id: uid(), name: `${p.name} copy`, days: [...map.values()], schedule: p.schedule.map((s) => (s ? map.get(s)?.id ?? null : null)), createdAt: Date.now(), updatedAt: Date.now() }); toast('Plan duplicated') }} /><IconBtn icon={Trash2} label={`Delete ${p.name}`} onClick={() => setDel(p)} /></div></Card>)}
    {plans.length > 0 && <Btn icon={Plus} onClick={() => setAdd(true)}>New plan</Btn>}
    {add && <NewPlanSheet onClose={() => setAdd(false)} />}
    {del && <Confirm title={`Delete ${del.name}?`} text="Your workout history is not affected." yes="Delete plan" onClose={() => setDel(null)} onYes={async () => { const p = del, was = plan?.id === p.id; await db.plans.delete(p.id); if (was) await saveSettings({ activePlanId: null }); toast('Plan deleted', async () => { await db.plans.put(p); if (was) await saveSettings({ activePlanId: p.id }) }) }} />}
  </Screen>
}

export function PlanEdit({ id }: { id: string }) {
  const { plans, exs } = useData(), p = plans.find((x) => x.id === id), [pick, setPick] = useState<number | null>(null)
  if (!p) return <Screen title="Plan not found" backTo="/workout/plans"><Empty title="This plan was deleted" text="Choose another plan or create a new one." /></Screen>
  const count = new Map<string, number>()
  for (const s of p.schedule) for (const i of p.days.find((d) => d.id === s)?.items ?? []) { const x = exs.get(i.exerciseId), m = x?.kind ? undefined : x?.muscle; if (m) count.set(m, (count.get(m) ?? 0) + i.sets) }
  return <Screen title={p.name} sub="Changes save automatically" backTo="/workout/plans">
    <Field label="Plan name"><input className={inputCls} defaultValue={p.name} maxLength={50} onChange={(e) => e.target.value.trim() && savePlan({ ...p, name: e.target.value.trim() })} /></Field>
    <Card><H2>Weekly schedule</H2><WeekStrip plan={p} onPick={setPick} /><p className="mt-3 text-sm text-ink3">Tap a day to change it.</p></Card>
    <VaryCard plan={p} /><ChangeCard plan={p} />
    <Card className="py-2"><List>{p.days.map((d, i) => <div key={d.id} className="flex items-center"><Row title={d.name} sub={d.items.length ? `${plural(d.items.length, 'exercise')}: ${d.items.slice(0, 3).map((x) => exs.get(x.exerciseId)?.name).filter(Boolean).join(', ')}${d.items.length > 3 ? '…' : ''}` : 'No exercises yet'} to={`/plan/${p.id}/${d.id}`} />
      <IconBtn icon={Copy} label={`Duplicate ${d.name}`} onClick={() => { const days = [...p.days]; days.splice(i + 1, 0, copyDay(d)); void savePlan({ ...p, days }); toast('Day duplicated') }} /></div>)}</List>
      <Btn full className="my-3" icon={Plus} onClick={async () => { const d: PlanDay = { id: uid(), name: `Day ${p.days.length + 1}`, items: [] }; await savePlan({ ...p, days: [...p.days, d] }); go(`/plan/${p.id}/${d.id}`) }}>Add workout day</Btn></Card>
    <Card><H2>Direct sets a week</H2>{count.size ? <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">{[...count].sort((a, b) => b[1] - a[1]).map(([m, n]) => <div key={m} className="flex justify-between"><span className="text-ink2">{muscleLabel(m as never)}</span><span className="tabular-nums">{n}</span></div>)}</div> : <p className="text-sm text-ink2">Schedule a day with exercises to see the balance.</p>}</Card>
    {pick !== null && <Sheet title={DOW_LONG[pick]} onClose={() => setPick(null)}><List>{[...p.days.map((d) => ({ id: d.id as string | null, name: d.name })), { id: null, name: 'Rest day' }].map((o) => <Row key={o.id ?? 'rest'} title={o.name} right={p.schedule[pick] === o.id ? <Check size={20} className="text-accent-text" /> : <span />} onClick={() => { void savePlan({ ...p, schedule: p.schedule.map((s, i) => (i === pick ? o.id : s)) }); setPick(null) }} />)}</List></Sheet>}
  </Screen>
}

export function DayEdit({ planId, dayId }: { planId: string; dayId: string }) {
  const { plans, exs, settings } = useData(), p = plans.find((x) => x.id === planId), d = p?.days.find((x) => x.id === dayId)
  const [add, setAdd] = useState(false), [edit, setEdit] = useState<string | null>(null), [swap, setSwap] = useState<PlanItem | null>(null), [del, setDel] = useState(false)
  if (!p || !d) return <Screen title="Day not found" backTo="/workout/plans"><Empty title="This day was deleted" text="Go back to your plan to pick another." /></Screen>
  const save = (items: PlanItem[], name = d.name) => savePlan({ ...p, days: p.days.map((x) => (x.id === d.id ? { ...x, name, items } : x)) })
  const patch = (id: string, x: Partial<PlanItem>) => save(d.items.map((i) => (i.id === id ? { ...i, ...x } : i))), it = d.items.find((i) => i.id === edit), ex = it && exs.get(it.exerciseId)
  const move = (i: number, n: number) => { const a = [...d.items]; const [x] = a.splice(i, 1); a.splice(i + n, 0, x); void save(a) }
  const mins = dayMinutes(d.items, exs)
  return <Screen title={d.name} sub={d.items.length ? `About ${mins} min, ${d.items.reduce((a, i) => a + i.sets, 0)} sets` : undefined} backTo={`/plan/${p.id}`}>
    <Field label="Day name"><input className={inputCls} defaultValue={d.name} maxLength={40} onChange={(e) => e.target.value.trim() && save(d.items, e.target.value.trim())} /></Field>
    {!d.items.length && <Empty title="No exercises yet" text="Add the lifts for this day. Sets and reps are filled in for you." action={<Btn variant="primary" icon={Plus} onClick={() => setAdd(true)}>Add exercise</Btn>} />}
    {d.items.map((i, n) => { const e = exs.get(i.exerciseId); return <Card key={i.id} className="flex items-center gap-1 py-2 pr-1 pl-3">
      <button className="flex min-h-12 min-w-0 flex-1 items-center gap-3 text-left" onClick={() => setEdit(i.id)}><MuscleThumb ex={e} muscle={e?.muscle} size={44} /><span className="min-w-0"><span className="font-medium">{e?.name ?? 'Deleted exercise'}{e?.hidden ? ' (removed)' : ''}</span><span className="block text-sm text-ink2">{i.sets} × {i.repMin}-{i.repMax}{e?.timed ? ` ${unitOf(e)}` : ''}, rest {clock(i.restSec)}</span></span></button>
      <IconBtn icon={ArrowUp} label="Move up" disabled={!n} onClick={() => move(n, -1)} /><IconBtn icon={ArrowDown} label="Move down" disabled={n === d.items.length - 1} onClick={() => move(n, 1)} className="-ml-2" /><IconBtn icon={MoreVertical} label={`Edit ${e?.name}`} onClick={() => setEdit(i.id)} className="-ml-2" /></Card> })}
    {d.items.length > 0 && <Btn icon={Plus} onClick={() => setAdd(true)}>Add exercise</Btn>}
    {p.days.length > 1 && <Btn variant="ghost" icon={Trash2} onClick={() => setDel(true)}>Delete this day</Btn>}
    {add && <ExercisePicker onClose={() => setAdd(false)} onPick={(e) => { void save([...d.items, itemFor(e, e.sets, settings.lifts)]); setAdd(false); toast(`${e.name} added`) }} />}
    {it && !swap && <Sheet title={ex?.name ?? 'Exercise'} onClose={() => setEdit(null)} footer={<div className="flex gap-3"><Btn full variant="danger" icon={Trash2} onClick={() => { const old = d.items; setEdit(null); void save(d.items.filter((i) => i.id !== it.id)); toast('Exercise removed', () => void save(old)) }}>Remove</Btn><Btn full variant="primary" onClick={() => setEdit(null)}>Done</Btn></div>}><div className="flex flex-col gap-5">
      <Group label="Sets"><Stepper label="Sets" dp={0} value={it.sets} min={1} max={12} onChange={(sets) => patch(it.id, { sets })} /></Group>
      <Group label={ex?.timed ? `Shortest time (${unitOf(ex)})` : 'Lowest reps'}><Stepper label="Lowest reps" dp={0} value={it.repMin} min={1} max={300} onChange={(n) => patch(it.id, { repMin: n, repMax: Math.max(n, it.repMax) })} /></Group>
      <Group label={ex?.timed ? `Longest time (${unitOf(ex)})` : 'Highest reps'} hint={ex?.kind ? undefined : 'Hit this on every set to earn more weight.'}><Stepper label="Highest reps" dp={0} value={it.repMax} min={1} max={300} onChange={(n) => patch(it.id, { repMax: n, repMin: Math.min(n, it.repMin) })} /></Group>
      <Group label="Rest between sets (sec)"><Stepper label="Rest seconds" dp={0} step={15} value={it.restSec} min={0} max={600} onChange={(restSec) => patch(it.id, { restSec })} /></Group>
      {!ex?.kind && <Group label="Reps to leave in reserve"><Stepper label="Target reps in reserve" dp={0} value={it.rir} min={0} max={5} onChange={(rir) => patch(it.id, { rir })} /></Group>}
      <Btn onClick={() => setSwap(it)}>Swap for a similar exercise</Btn></div></Sheet>}
    {swap && <SwapList exerciseId={swap.exerciseId} exclude={d.items.map((i) => i.exerciseId)} onClose={() => setSwap(null)} onPick={(e) => { const n = itemFor(e, e.sets, settings.lifts), same = exs.get(swap.exerciseId)?.kind === e.kind; void patch(swap.id, same ? { exerciseId: e.id, repMin: n.repMin, repMax: n.repMax } : { ...n, id: swap.id }); setSwap(null); setEdit(null); toast(`Swapped to ${e.name}`) }} />}
    {del && <Confirm title={`Delete ${d.name}?`} text="It is removed from this plan's schedule. Past workouts stay." yes="Delete day" onClose={() => setDel(false)} onYes={async () => { const old = p; back(`/plan/${p.id}`); await savePlan({ ...p, days: p.days.filter((x) => x.id !== d.id), schedule: p.schedule.map((s) => (s === d.id ? null : s)) }); toast('Day deleted', () => void savePlan(old)) }} />}
  </Screen>
}
export function SwapList({ exerciseId, exclude, onClose, onPick }: { exerciseId: string; exclude: string[]; onClose: () => void; onPick: (e: Exercise) => void }) {
  const { exs, profile } = useData(), ex = exs.get(exerciseId), [all, setAll] = useState(false)
  if (!ex || all) return <ExercisePicker title="Swap exercise" group={ex && groupOf(ex)} noSkips onClose={onClose} onPick={onPick} />
  const l = substitutes(ex, [...exs.values()], profile.equipment, exclude, profile).slice(0, 15), picked = new Set(profile.picks)
  return <Sheet title={`Swap ${ex.name}`} onClose={onClose}><p className="text-sm text-ink2">Your own picks first, then the closest matches for {(ex.kind ? KIND_LABEL[ex.kind] : muscleLabel(ex.muscle)).toLowerCase()} with your equipment.</p><List>{l.map((e) => <Row key={e.id} lead={<MuscleThumb ex={e} size={40} />} title={e.name} sub={`${picked.has(e.id) ? 'You do this. ' : ''}${e.equipment.map(equipLabel).join(' + ')}, ${e.sets} × ${e.repMin}-${e.repMax}${e.timed ? ` ${unitOf(e)}` : ''}`} onClick={() => onPick(e)} />)}</List><Btn full className="mt-3" onClick={() => setAll(true)}>Browse all exercises</Btn></Sheet>
}

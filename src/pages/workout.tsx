import { useState } from 'react'
import { BookOpen, CalendarDays, Download, Dumbbell, History as HistIcon, ListChecks, Pencil, Play, Plus, Trash2, Trophy } from 'lucide-react'
import { db } from '../db/db'
import type { Muscle, PlanDay, Profile, Workout } from '../db/types'
import { useData } from '../store'
import { durationSec, exerciseHistory, personalRecords, planDayFor, prText, dayMinutes, type ExMap, suggest, unitOf, volumeRange, weeklyMuscleSets, workoutSets, workoutVolume, workSets } from '../engine/training'
import { download, workoutsCsv } from '../db/backup'
import { addDays, clock, dayKey, fmtDate, kg, num, plural, relDay, weekStart } from '../util'
import { back, go } from '../router'
import { MuscleThumb } from '../ui/body'
import { doneWork, Hero, HeroBtn, planWork, toneOf } from '../ui/hero'
import { Btn, Card, cx, Empty, Field, H2, IconBtn, inputCls, List, NumInput, Row, Screen, Sheet, Stat, toast } from '../ui/kit'
import { ChangeCard } from './change'
import { picksText } from './picks'
import { WeekStrip } from './plans'
import { VaryCard } from './vary'
import { ActiveCard, StartSheet } from './workout-actions'

/** 1 means the muscle reached the useful weekly range for this level. */
export function muscleHeat(workouts: Workout[], exs: ExMap, week: string, level: Profile['experience']) {
  const s = weeklyMuscleSets(workouts, exs, week), lo = volumeRange(level)[0], out: Partial<Record<Muscle, number>> = {}
  for (const m in s) out[m as Muscle] = Math.min(1, s[m as Muscle].sets / lo)
  return out
}

export function DayPreview({ day }: { day: PlanDay }) {
  const { exs, workouts, settings, today } = useData()
  return <List>{day.items.map((i) => { const e = exs.get(i.exerciseId); if (!e || e.hidden) return null; const h = exerciseHistory(e.id, workouts, e), s = suggest(e, i, h, settings.increments, { today }); return <div key={i.id} className="flex items-center gap-3 py-2.5"><MuscleThumb ex={e} muscle={e.muscle} size={44} /><div className="min-w-0 flex-1"><div className="font-medium">{e.name}</div><div className={cx('text-sm', s.kind === 'increase' ? 'font-semibold text-accent-text' : 'text-ink2')}>{s.title}</div></div><div className="num shrink-0 text-ink2">{i.sets} × {i.repMin}-{i.repMax}{e.timed ? ` ${unitOf(e)}` : ''}</div></div> })}</List>
}

export function WorkoutHome() {
  const { plan, today, workouts, active, profile, exs } = useData(), [start, setStart] = useState<{ d: PlanDay | null } | null>(null), [pick, setPick] = useState(false)
  const day = planDayFor(plan, today), doneToday = workouts.find((w) => w.date === today), ws = weekStart(today), doneDays = Array.from({ length: 7 }, (_, i) => workouts.some((w) => w.date === addDays(ws, i)))
  return <Screen title="Workout" right={<><IconBtn icon={BookOpen} label="Exercise library" onClick={() => go('/workout/library')} /><IconBtn icon={HistIcon} label="Workout history" onClick={() => go('/history')} /></>}>
    <ActiveCard />
    {!plan ? <Empty title="No active plan" text="Pick a split and the app will schedule your week and track every lift." action={<Btn variant="primary" onClick={() => go('/workout/plans')}>Choose a plan</Btn>} /> : <>
      <Card><H2 right={<button className="min-h-10 text-sm font-semibold text-accent-text" onClick={() => go('/workout/plans')}>Change plan</button>}>{plan.name}</H2><WeekStrip plan={plan} doneDays={doneDays} /></Card>
      {!active && (doneToday ? <Hero tone={toneOf(doneWork(doneToday), exs)} work={doneWork(doneToday)} exs={exs} kicker="Done for today" title={doneToday.name} sub={<>{plural(workoutSets(doneToday), 'set')} in {clock(durationSec(doneToday))}.<br />Rest up and eat.</>} onClick={() => go(`/history/${doneToday.id}`)} />
        : day ? <><Hero tone={toneOf(planWork(day.items), exs)} work={planWork(day.items)} exs={exs} kicker="Today" title={day.name} sub={<>{plural(day.items.length, 'exercise')}<br />About {dayMinutes(day.items, exs)} min</>}><button className={HeroBtn} disabled={!day.items.length} onClick={() => setStart({ d: day })}><Play size={20} fill="currentColor" aria-hidden />Start workout</button></Hero>
          <Card><H2 right={<IconBtn icon={Pencil} label="Edit this day" className="-my-2 -mr-2" onClick={() => go(`/plan/${plan.id}/${day.id}`)} />}>Pick from these</H2><p className="-mt-2 mb-1 text-sm text-ink2">Do all of them or just some. You can switch versions once you start.</p><DayPreview day={day} /></Card></>
          : <Hero tone="rest" work={[]} exs={exs} kicker="Today" title="Rest day" sub="Nothing is scheduled. If you missed a session this week, you can do it now." />)}
      {!active && <Btn icon={CalendarDays} onClick={() => setPick(true)}>Start a different workout</Btn>}
      <VaryCard key={`v${plan.id}`} plan={plan} canHide /><ChangeCard key={plan.id} plan={plan} /></>}
    <Card className="py-1"><Row icon={ListChecks} title="My exercises" sub={picksText(profile)} to="/workout/picks" /></Card>
    {!plan && !active && <Btn icon={Plus} onClick={() => setStart({ d: null })}>Start an empty workout</Btn>}
    {workouts.length > 0 && <Card><H2 right={<button className="-mr-3 min-h-10 px-3 text-sm font-semibold text-accent-text" onClick={() => go('/history')}>All</button>}>Recent</H2><List>{workouts.slice(0, 3).map((w) => <WorkoutRow key={w.id} w={w} />)}</List></Card>}
    {pick && plan && <Sheet title="Start a workout" onClose={() => setPick(false)}><List>{plan.days.map((d) => { const l = workouts.find((w) => w.dayId === d.id); return <Row key={d.id} lead={<ToneDot tone={toneOf(planWork(d.items), exs)} />} title={d.name} sub={`${plural(d.items.length, 'exercise')}${l ? `, last done ${relDay(l.date, today).toLowerCase()}` : ''}`} onClick={() => { setPick(false); setStart({ d }) }} /> })}<Row title="Empty workout" sub="Add exercises as you go" onClick={() => { setPick(false); setStart({ d: null }) }} /></List></Sheet>}
    {start && <StartSheet day={start.d} onClose={() => setStart(null)} />}
  </Screen>
}
const ToneDot = ({ tone }: { tone: string }) => <span className="grid size-10 shrink-0 place-items-center rounded-2xl" style={{ background: `color-mix(in oklab, var(--m-${tone}) 20%, var(--surface))`, color: `var(--m-${tone})` }}><Dumbbell size={20} aria-hidden /></span>
const WorkoutRow = ({ w }: { w: Workout }) => { const { exs, today } = useData(); return <Row lead={<ToneDot tone={toneOf(doneWork(w), exs)} />} title={w.name} sub={`${relDay(w.date, today)}, ${plural(workoutSets(w), 'set')}, ${num(workoutVolume(w, exs))} kg${w.sample ? ', example' : ''}`} to={`/history/${w.id}`} /> }

export function HistoryPage() {
  const { workouts } = useData(), [n, setN] = useState(30), months = new Map<string, Workout[]>()
  for (const w of workouts.slice(0, n)) { const k = fmtDate(w.date, { month: 'long', year: 'numeric' }); months.set(k, [...(months.get(k) ?? []), w]) }
  return <Screen title="History" sub={plural(workouts.length, 'workout')} backTo="/workout" right={workouts.length > 0 && <IconBtn icon={Download} label="Export CSV" onClick={() => { download(`workouts-${dayKey()}.csv`, workoutsCsv(workouts), 'text/csv'); toast('CSV saved to your downloads') }} />}>
    {!workouts.length && <Empty title="No workouts yet" text="Finished workouts appear here with every set you logged." action={<Btn variant="primary" onClick={() => go('/workout')}>Go to Workout</Btn>} />}
    {[...months].map(([m, l]) => <Card key={m}><H2>{m}</H2><List>{l.map((w) => <WorkoutRow key={w.id} w={w} />)}</List></Card>)}
    {workouts.length > n && <Btn onClick={() => setN(n + 30)}>Show more</Btn>}</Screen>
}

export function WorkoutDetail({ id, isNew }: { id: string; isNew: boolean }) {
  const { workouts, exs, settings, today } = useData(), w = workouts.find((x) => x.id === id), [edit, setEdit] = useState<Workout | null>(null)
  if (!w) return <Screen title="Workout not found" backTo="/history"><Empty title="It may have been deleted" text="Check your history for other sessions." /></Screen>
  const prs = personalRecords(workouts, exs).filter((p) => p.workoutId === id), prev = workouts.find((x) => x.id !== id && x.startedAt < w.startedAt && (w.dayId ? x.dayId === w.dayId : x.name === w.name)), v = workoutVolume(w, exs), pv = prev && workoutVolume(prev, exs)
  const save = async () => { if (!edit) return; const c = { ...edit, exercises: edit.exercises.map((e) => ({ ...e, sets: e.sets.filter((s) => s.reps > 0) })).filter((e) => e.sets.length) }; if (!c.exercises.length) { toast('Keep at least one set, or delete the workout'); return } await db.workouts.put(c); setEdit(null); toast('Workout updated') }
  const setS = (ei: number, si: number, p: object | null) => setEdit((o) => o && { ...o, exercises: o.exercises.map((e, i) => (i !== ei ? e : { ...e, sets: p ? e.sets.map((s, n) => (n === si ? { ...s, ...p } : s)) : e.sets.filter((_, n) => n !== si) })) })
  return <Screen title={w.name} sub={`${fmtDate(w.date, { weekday: 'long', day: 'numeric', month: 'long' })}`} backTo={isNew ? '/' : '/history'} right={!edit && <><IconBtn icon={Pencil} label="Edit workout" onClick={() => setEdit(w)} /><IconBtn icon={Trash2} label="Delete workout" onClick={async () => { await db.workouts.delete(w.id); back('/history'); toast('Workout deleted', () => void db.workouts.put(w)) }} /></>}>
    {!edit && <Hero tone={toneOf(doneWork(w), exs)} work={doneWork(w)} exs={exs} kicker={isNew ? 'Workout saved' : 'You trained'} title={isNew ? (prs.length ? `Nice work. ${plural(prs.length, 'new record')}` : 'Nice work') : plural(w.exercises.length, 'exercise')} sub={isNew ? plural(w.exercises.length, 'exercise') : undefined} />}
    <Card className="grid grid-cols-3 gap-3"><Stat label="Time" value={clock(durationSec(w))} /><Stat label="Sets" value={workoutSets(w)} /><Stat label="Volume" value={num(v)} unit="kg" />{pv ? <p className="col-span-3 text-sm text-ink2">{v >= pv ? 'Up' : 'Down'} {num(Math.abs(v - pv))} kg from {w.name} on {fmtDate(prev.date)}</p> : null}</Card>
    {prs.length > 0 && <Card><H2>New records</H2><List>{prs.map((p, i) => <Row key={i} icon={Trophy} title={p.name} sub={prText(p, exs.get(p.exerciseId))} />)}</List></Card>}
    {edit ? <>{edit.exercises.map((e, ei) => <Card key={e.id}><H2>{e.name}</H2><div className="flex flex-col gap-2">{e.sets.map((s, si) => <div key={s.id} className="flex items-center gap-2"><span className="num w-6 text-ink2">{s.kind === 'warmup' ? 'W' : si + 1}</span><NumInput aria-label={`Set ${si + 1} weight`} value={s.kg} onChange={(n) => setS(ei, si, { kg: n ?? 0 })} /><span className="text-ink3">kg</span><NumInput aria-label={`Set ${si + 1} reps`} dp={0} value={s.reps} onChange={(n) => setS(ei, si, { reps: n ?? 0 })} /><IconBtn icon={Trash2} label="Delete set" onClick={() => setS(ei, si, null)} /></div>)}</div></Card>)}
      <Field label="Notes"><textarea rows={3} className={`${inputCls} h-auto py-3`} value={edit.notes} onChange={(x) => setEdit({ ...edit, notes: x.target.value })} /></Field><div className="flex gap-3"><Btn full onClick={() => setEdit(null)}>Cancel</Btn><Btn full variant="primary" onClick={save}>Save changes</Btn></div></>
    : <>{w.exercises.map((e) => { const ex = exs.get(e.exerciseId), h = ex && isNew ? exerciseHistory(ex.id, workouts, ex) : [], s = ex && isNew ? suggest(ex, e.target, h, settings.increments, { today }) : null; return <Card key={e.id}><H2 right={ex && <button className="min-h-10 text-sm font-semibold text-accent-text" onClick={() => go(`/exercise/${ex.id}`)}>History</button>}><span className="flex items-center gap-3"><MuscleThumb ex={ex} muscle={ex?.muscle} size={40} />{e.name}</span></H2>
        <div className="flex flex-wrap gap-2">{e.sets.map((x) => <span key={x.id} className={cx('num rounded-xl bg-raised px-3 py-1.5 text-lg', x.kind === 'warmup' && 'opacity-60')}>{x.kind === 'warmup' && 'W '}{x.kg || !(ex?.bwFactor || ex?.timed) ? `${kg(x.kg)} × ` : ''}{x.reps}{ex?.timed ? ` ${unitOf(ex)}` : ''}{x.rir !== null && <span className="ml-1.5 font-sans text-xs font-normal text-ink2">RIR {x.rir}</span>}</span>)}</div>
        {s && <p className="mt-3 text-sm">{!s.title.startsWith('Last time') && <span className="text-ink3">Next time: </span>}{s.title}</p>}{e.notes && <p className="mt-2 text-sm text-ink2">{e.notes}</p>}{!workSets(e).length && <p className="text-sm text-ink3">Warm-up only</p>}</Card> })}
      {w.notes && <Card><H2>Notes</H2><p className="whitespace-pre-wrap text-ink2">{w.notes}</p></Card>}{isNew && <Btn size="lg" variant="primary" onClick={() => go('/', true)}>Done</Btn>}</>}
  </Screen>
}

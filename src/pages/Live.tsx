import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Info, ListChecks, MoreHorizontal, Pause, Play, Plus, Timer, TrendingUp } from 'lucide-react'
import { db } from '../db/db'
import type { Exercise, SetEntry, Settings, Workout, WorkoutExercise } from '../db/types'
import { useData } from '../store'
import { buildWorkoutExercise, dayMinutes, durationSec, e1rm, exerciseHistory, exerciseVolume, incrementFor, load, newSet, suggest, unitOf, workoutVolume, workSets, type Session } from '../engine/training'
import { isDone, needs, started, tickAll, tickedTogether, untick } from '../engine/variants'
import { itemFor } from '../data/splits'
import { clock, kg, num, plural, relDay, round } from '../util'
import { back, go, openSheet } from '../router'
import { Btn, Confirm, cx, Field, Group, IconBtn, inputCls, List, Row, Screen, Seg, Sheet, Stepper, toast, Empty } from '../ui/kit'
import { ExercisePicker, HowTo } from './exercises'
import { MuscleThumb } from '../ui/body'
import { ExerciseCard, setsText } from './live-list'
import { SwapList } from './plans'
import { finishWorkout } from './workout-actions'

// ---- Rest timer: an absolute end time in localStorage, so it survives reloads and screen locks.
interface Rest { end: number; total: number }
const readRest = (): Rest | null => { try { const r = JSON.parse(localStorage.getItem('rest') ?? 'null') as Rest | null; return r && r.end > Date.now() - 6e5 ? r : null } catch { return null } }
let audio: AudioContext | null = null, osc: OscillatorNode[] = []
/** Scheduled on the audio clock up front: page timers get throttled when the screen is off. */
function scheduleBeep(sec: number) {
  osc.forEach((o) => { try { o.stop() } catch { /* already ended */ } }); osc = []
  if (sec <= 0) return
  try {
    audio ??= new AudioContext(); void audio.resume()
    for (const [at, f] of [[0, 740], [0.22, 740], [0.44, 988]]) { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + sec + at; o.frequency.value = f; g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.21); osc.push(o) }
  } catch { /* no audio available */ }
}
function useRest(s: Settings) {
  const [rest, setRest] = useState<Rest | null>(readRest), fired = useRef(!rest || rest.end < Date.now())
  const set = useCallback((r: Rest | null) => { r ? localStorage.setItem('rest', JSON.stringify(r)) : localStorage.removeItem('rest'); fired.current = false; setRest(r); scheduleBeep(r && s.sound ? (r.end - Date.now()) / 1000 : 0) }, [s.sound])
  useEffect(() => {
    if (!rest) return
    const i = setInterval(() => {
      if (Date.now() < rest.end || fired.current) return
      fired.current = true
      if (s.vibrate) navigator.vibrate?.([250, 120, 250])
      if (document.hidden && 'Notification' in window && Notification.permission === 'granted') void navigator.serviceWorker?.getRegistration().then((r) => r?.showNotification('Rest is over', { body: 'Time for your next set', tag: 'rest', icon: 'icons/icon-192.png' }))
    }, 300)
    return () => clearInterval(i)
  }, [rest, s.vibrate])
  return [rest, set] as const
}
function RestBar({ rest, set }: { rest: Rest; set: (r: Rest | null) => void }) {
  const [, tick] = useState(0); useEffect(() => { const i = setInterval(() => tick((n) => n + 1), 250); return () => clearInterval(i) }, [])
  const left = (rest.end - Date.now()) / 1000, over = left <= 0, adj = (n: number) => set({ end: Math.max(Date.now(), rest.end) + n * 1000, total: Math.max(1, rest.total + n) })
  return <div className="relative overflow-hidden rounded-xl bg-raised"><div className="absolute inset-y-0 left-0 bg-accent-soft" style={{ width: over ? '100%' : `${(left / rest.total) * 100}%` }} />
    <div className="relative flex items-center gap-1 px-2"><Timer size={18} className="ml-1 text-accent-text" aria-hidden /><span role="timer" className="num flex-1 px-2 text-2xl">{over ? `Go, rested ${clock(rest.total - left)}` : clock(Math.ceil(left))}</span>
      {!over && <><button className="min-h-11 px-3 text-sm font-semibold" onClick={() => adj(-15)}>-15</button><button className="min-h-11 px-3 text-sm font-semibold" onClick={() => adj(15)}>+15</button></>}<button className="min-h-11 px-3 text-sm font-semibold text-accent-text" onClick={() => set(null)}>{over ? 'Clear' : 'Skip'}</button></div></div>
}
function Elapsed({ w }: { w: Workout }) { const [, t] = useState(0); useEffect(() => { const i = setInterval(() => t((n) => n + 1), 1000); return () => clearInterval(i) }, []); return <>{clock(durationSec(w))}</> }
function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null, dead = false
    const get = () => { if (!document.hidden) navigator.wakeLock.request('screen').then((l) => { if (dead) void l.release(); else lock = l }).catch(() => {}) }
    get(); document.addEventListener('visibilitychange', get)
    return () => { dead = true; document.removeEventListener('visibilitychange', get); void lock?.release() }
  }, [on])
}

// ---- Plates in competition colours, so loading the bar is a glance and not arithmetic.
const PLATES: [number, string, number, string][] = [[25, '#c62f33', 44, '#fff'], [20, '#2c66c9', 44, '#fff'], [15, '#eab21f', 38, '#1d1303'], [10, '#2f8f51', 32, '#fff'], [5, '#e9e6ec', 26, '#1d1a20'], [2.5, '#55505d', 22, '#fff'], [1.25, '#9d97a6', 18, '#1d1a20']]
export function PlateGuide({ total, bar }: { total: number; bar: number }) {
  let left = round((total - bar) / 2, 3); if (left < 0) return <p className="text-center text-sm text-ink3">Lighter than your {kg(bar)} kg bar</p>
  const out: (typeof PLATES)[number][] = []; for (const p of PLATES) while (left >= p[0] - 0.001) { out.push(p); left = round(left - p[0], 3) }
  return <div className="flex h-11 items-center justify-center gap-[3px]" role="img" aria-label={out.length ? `Each side: ${out.map((p) => p[0]).join(', ')} kg` : 'Empty bar'}><span className="h-2 w-8 rounded-l bg-ink3" />{out.map((p, i) => <span key={i} className="num grid w-6 place-items-center rounded-[4px] text-[11px] leading-none" style={{ background: p[1], height: p[2], color: p[3] }}>{p[2] > 20 ? p[0] : ''}</span>)}<span className="h-2 w-3 rounded-r bg-ink3" /><span className="ml-2 text-sm text-ink2">{out.length ? `${out.map((p) => p[0]).join(' + ')} each side` : 'empty bar'}{left > 0 ? `, ${kg(left)} kg short` : ''}</span></div>
}

const fmtSet = (s: Pick<SetEntry, 'kg' | 'reps'>, ex?: Exercise) => (ex?.timed ? `${s.kg ? `${kg(s.kg)} kg, ` : ''}${s.reps} ${unitOf(ex)}` : s.kg || !(ex?.bwFactor || ex?.kind) ? `${kg(s.kg)} × ${s.reps}` : `${s.reps} reps`)
function delta(s: SetEntry, p?: SetEntry): { t: string; up: boolean } | null {
  if (!p || !s.done) return null
  const k = round(s.kg - p.kg, 2), r = s.reps - p.reps
  return k ? { t: `${k > 0 ? '+' : ''}${kg(k)} kg`, up: k > 0 } : r ? { t: `${r > 0 ? '+' : ''}${r}`, up: r > 0 } : { t: 'Same', up: false }
}

export default function Live() {
  // Latch the first workout seen: it can arrive a moment after navigation, and must not vanish while finishing.
  const { active } = useData(), latch = useRef(active), [late, setLate] = useState(false)
  if (!latch.current && active) latch.current = active
  useEffect(() => { const t = setTimeout(() => setLate(true), 600); return () => clearTimeout(t) }, [])
  const first = latch.current
  if (!first && !late) return null
  if (!first) return <Screen title="No workout open" backTo="/workout"><Empty title="Start one from the Workout tab" text="Your finished workouts are in History." action={<Btn variant="primary" onClick={() => go('/workout', true)}>Go to Workout</Btn>} /></Screen>
  return <Session0 key={first.id} initial={first} />
}

/** Puts the timer view on the Android back stack, so back returns to the checklist. */
function BackTo({ close }: { close: () => void }) { const cb = useRef(close); cb.current = close; useEffect(() => openSheet(() => cb.current()), []); return null }

function Session0({ initial }: { initial: Workout }) {
  const { settings, exs, workouts, today } = useData()
  const [w, setW] = useState(initial), [ei, setEi] = useState(() => Math.max(0, initial.exercises.findIndex((e) => !e.skipped && e.sets.some((s) => !s.done && !s.skipped)))), [sel, setSel] = useState<string | null>(null)
  const [sheet, setSheet] = useState<null | 'add' | 'menu' | 'swap' | 'info' | 'set' | 'finish' | 'discard'>(null), [rest, setRest] = useRest(settings)
  const [view, setView] = useState<'list' | 'focus'>('list'), [open, setOpen] = useState<string | null>(() => initial.exercises.find((e) => !e.skipped && !isDone(e))?.id ?? null), [mins, setMins] = useState<number | null>(null)
  useWakeLock(settings.keepAwake && w.status === 'active')

  useEffect(() => { document.getElementById(`chip-${ei}`)?.scrollIntoView({ block: 'nearest', inline: 'center' }) }, [ei])

  // Local state drives the screen; every change is written straight to the database.
  const skip = useRef(true), closed = useRef(false)
  useEffect(() => { if (skip.current) { skip.current = false; return } if (!closed.current) db.workouts.put(w).catch(() => toast('Could not save. Free up storage on your phone.', undefined, '', true)) }, [w])

  const we: WorkoutExercise | undefined = w.exercises[Math.min(ei, w.exercises.length - 1)], ex = we && exs.get(we.exerciseId)
  const hist = useMemo(() => (we ? exerciseHistory(we.exerciseId, workouts, ex) : []), [we?.exerciseId, workouts, ex]), last: Session | undefined = hist[hist.length - 1]
  const sug = useMemo(() => (we && ex ? suggest(ex, we.target, hist, settings.increments, { today, readiness: w.readiness?.score }) : null), [we?.exerciseId, hist, ex])
  const cur = we?.sets.find((s) => s.id === sel) ?? we?.sets.find((s) => !s.done && !s.skipped)
  const patchAt = (id: string | undefined, f: (e: WorkoutExercise) => WorkoutExercise) => setW((o) => ({ ...o, exercises: o.exercises.map((e) => (e.id === id ? f(e) : e)) })), patchEx = (f: (e: WorkoutExercise) => WorkoutExercise) => patchAt(we?.id, f)
  const patchSet = (id: string, p: Partial<SetEntry>) => patchEx((e) => ({ ...e, sets: e.sets.map((s) => (s.id === id ? { ...s, ...p } : s)) }))
  const jump = (i: number) => { setEi(i); setSel(null); document.getElementById('live-scroll')?.scrollTo(0, 0) }
  const prevFor = (s: SetEntry) => { if (!we || s.kind === 'warmup') return undefined; return last?.sets[we.sets.filter((x) => x.kind === 'work').indexOf(s)] }

  const gapAt = (now: number) => { const p = Math.max(0, ...w.exercises.flatMap((e) => e.sets.map((s) => s.doneAt ?? 0))); return p ? Math.round((now - p) / 1000) : 0 }
  const log = () => {
    if (!we || !cur) return
    if (cur.reps < 1) { toast(ex?.timed ? `Enter the ${ex.minutes ? 'minutes' : 'seconds'} first` : 'Enter your reps first'); return }
    if (cur.done) { setSel(null); toast('Set updated'); return }
    const now = Date.now(), gap = gapAt(now)
    patchEx((e) => { const i = e.sets.findIndex((s) => s.id === cur.id); return { ...e, skipped: false, sets: e.sets.map((s, n) => (n === i ? { ...s, done: true, skipped: false, doneAt: now, restSec: gap > 0 && gap < 1200 ? gap : null } : !last && n > i && !s.done && s.kind === cur.kind ? { ...s, reps: cur.reps } : s)) } })
    setSel(null); navigator.vibrate?.(30)
    if (settings.autoTimer && we.target.restSec > 0) setRest({ end: now + we.target.restSec * 1000, total: we.target.restSec })
  }
  /** A new weight carries over to the remaining sets that were planned at the old one. */
  const setKg = (v: number) => { if (!cur) return; const old = cur.kg, id = cur.id; patchEx((e) => { const i = e.sets.findIndex((s) => s.id === id); return { ...e, sets: e.sets.map((s, n) => (n === i || (n > i && !cur.done && !s.done && s.kind === cur.kind && s.kg === old) ? { ...s, kg: v } : s)) } }) }
  const addSet = (kind: SetEntry['kind']) => patchEx((e) => { const l = e.sets.filter((s) => s.kind === 'work').at(-1); const s = kind === 'warmup' ? newSet(round((l?.kg ?? 0) * 0.5 / 2.5) * 2.5, 8, 'warmup') : newSet(l?.kg ?? 0, l?.reps ?? e.target.repMin); const at = kind === 'warmup' ? e.sets.findIndex((x) => x.kind === 'work' || !x.done) : e.sets.length; const sets = [...e.sets]; sets.splice(at < 0 ? 0 : at, 0, s); return { ...e, sets } })
  const build = (e: Exercise, sets: number) => { const it = itemFor(e, sets, settings.lifts); return buildWorkoutExercise(e, it, suggest(e, it, exerciseHistory(e.id, workouts, e), settings.increments, { today, readiness: w.readiness?.score })) }
  const addExercise = (e: Exercise) => { const n = build(e, e.sets); setW((o) => ({ ...o, exercises: [...o.exercises, n] })); setEi(w.exercises.length); setOpen(n.id); setSel(null); setSheet(null); show(n.id) }
  /** Sets logged one at a time are kept beside the new exercise. Sets ticked in one go were a correction, so they are replaced. */
  const swap = (e: Exercise) => { if (we) swapAt(we, ei, e) }
  const swapAt = (we: WorkoutExercise, ei: number, e: Exercise) => {
    const old = w, n = { ...build(e, e.kind ? e.sets : we.target.sets), from: we.from ?? we.exerciseId }, kept = started(we) && !tickedTogether(we)
    if (n.from === e.id) delete (n as WorkoutExercise).from
    setW((o) => ({ ...o, exercises: o.exercises.flatMap((x) => (x.id === we.id ? (kept ? [{ ...x, sets: x.sets.filter((s) => s.done) }, n] : [n]) : [x])) }))
    if (kept) setEi(ei + 1); setOpen(n.id); setSel(null); setSheet(null); toast(kept ? `${e.name} added. Your ${we.name.toLowerCase()} sets are kept` : `Switched to ${e.name}`, () => { setW(old); setEi(ei); setOpen(we.id) })
  }
  const show = (id: string) => setTimeout(() => document.getElementById(`ex-${id}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 60)
  // Ticking in the checklist: the numbers on the card are what gets saved.
  const tick = (e: WorkoutExercise) => {
    if (isDone(e)) { const old = e; patchAt(e.id, untick); if (!tickedTogether(e)) toast('Marked as not done', () => patchAt(old.id, () => old)); return }
    const x = exs.get(e.exerciseId), miss = needs(e, x)
    if (miss) { setOpen(e.id); show(e.id); toast(miss === 'kg' ? 'Add the weight you used first' : `Add your ${unitOf(x) === 'reps' ? 'reps' : unitOf(x) === 'min' ? 'minutes' : 'seconds'} first`); setTimeout(() => document.querySelector<HTMLInputElement>(`#ex-${e.id} input[aria-label*="${miss === 'kg' ? 'weight' : unitOf(x)}"]`)?.focus(), 80); return }
    patchAt(e.id, (y) => tickAll(y)); navigator.vibrate?.(30); if (open === e.id) setOpen(null)
  }
  const tickSet = (e: WorkoutExercise, id: string) => {
    const s = e.sets.find((y) => y.id === id)!, now = Date.now(), gap = gapAt(now)
    if (s.done) { patchAt(e.id, (y) => ({ ...y, sets: y.sets.map((z) => (z.id === id ? { ...z, done: false, doneAt: null, restSec: null } : z)) })); return }
    const miss = needs({ ...e, sets: [{ ...s, kind: 'work', skipped: false }] }, exs.get(e.exerciseId)); if (miss) { toast(miss === 'kg' ? 'Add the weight you used first' : 'Enter a number for this set first'); return }
    patchAt(e.id, (y) => ({ ...y, skipped: false, sets: y.sets.map((z) => (z.id === id ? { ...z, done: true, skipped: false, doneAt: now, restSec: gap > 0 && gap < 1200 ? gap : null } : z)) })); navigator.vibrate?.(30)
    if (settings.autoTimer && e.target.restSec > 0 && e.sets.some((y) => y.id !== id && !y.done && !y.skipped)) setRest({ end: now + e.target.restSec * 1000, total: e.target.restSec })
  }
  const pause = () => setW((o) => ({ ...o, status: 'paused', pausedAt: Date.now() }))
  const resume = () => setW((o) => ({ ...o, status: 'active', pausedMs: o.pausedMs + (o.pausedAt ? Date.now() - o.pausedAt : 0), pausedAt: null }))
  const did = w.exercises.filter(started), left = w.exercises.filter((e) => !started(e)), doneN = w.exercises.filter(isDone).length
  // Ticked off after training: the clock says nothing useful, so ask how long it took.
  const guess = Math.max(5, Math.round(dayMinutes(did.map((e) => ({ id: e.id, exerciseId: e.exerciseId, ...e.target, sets: workSets(e).length })), exs) / 5) * 5), quick = did.length > 0 && durationSec(w) < Math.min(600, guess * 20)
  const finish = async () => { closed.current = true; setRest(null); const c = await finishWorkout(quick ? { ...w, startedAt: Date.now() - (mins ?? guess) * 60000, pausedMs: 0, pausedAt: null } : w); go(`/history/${c.id}?new`, true) }
  const discard = async () => { closed.current = true; setRest(null); await db.workouts.delete(w.id); go('/workout', true); toast('Workout discarded', () => { void db.workouts.put(w) }) }

  const done = w.exercises.reduce((a, e) => a + workSets(e).length, 0), planned = w.exercises.reduce((a, e) => a + e.sets.filter((s) => s.kind === 'work').length, 0)
  const nextI = w.exercises.findIndex((e, i) => i !== ei && !e.skipped && e.sets.some((s) => !s.done && !s.skipped)), vol = we ? round(exerciseVolume(we, ex, w.bodyweight)) : 0
  const step = ex ? Math.min(incrementFor(ex, settings.increments, 0), ex.equipment.includes('machine') || ex.equipment.includes('cable') ? 5 : 2.5) : 2.5, est = ex && cur && !ex.timed && !ex.noMax && !ex.kind ? e1rm(load(ex, cur, w.bodyweight), cur.reps) : null

  const actions = (e: WorkoutExercise, i: number) => ({
    toggle: () => { setOpen(open === e.id ? null : e.id); if (open !== e.id) show(e.id) }, tick: () => tick(e), tickSet: (id: string) => tickSet(e, id),
    patchSets: (ids: string[], p: Partial<SetEntry>) => patchAt(e.id, (x) => ({ ...x, sets: x.sets.map((s) => (ids.includes(s.id) ? { ...s, ...p } : s)) })),
    addSet: () => patchAt(e.id, (x) => { const l = x.sets.filter((s) => s.kind === 'work').at(-1); return { ...x, sets: [...x.sets, newSet(l?.kg ?? 0, l?.reps ?? x.target.repMin)] } }),
    dropSet: () => { const old = e; patchAt(e.id, (x) => ({ ...x, sets: x.sets.slice(0, -1) })); if (e.sets.at(-1)?.done) toast('Set removed', () => patchAt(old.id, () => old)) },
    pick: (x: Exercise) => { setEi(i); swapAt(e, i, x) }, other: () => { setEi(i); setSheet('swap') }, focus: () => { jump(i); setView('focus') }, menu: () => { setEi(i); setSheet('menu') },
  })
  const list = <div className="mx-auto flex h-dvh max-w-xl flex-col">
    <header className="px-2 pt-[max(env(safe-area-inset-top),0.5rem)] pb-3"><div className="flex items-center gap-1"><IconBtn icon={ChevronDown} label="Minimise workout" onClick={() => back('/workout')} />
      <div className="min-w-0 flex-1"><h1 className="title truncate text-2xl">{w.name}</h1><div className="text-sm text-ink2 tabular-nums">{doneN} of {w.exercises.length} done · <Elapsed w={w} /></div></div>
      <IconBtn icon={w.status === 'paused' ? Play : Pause} label={w.status === 'paused' ? 'Resume' : 'Pause'} onClick={w.status === 'paused' ? resume : pause} /></div>
      <div className="mt-2 flex gap-1 px-2" aria-hidden>{w.exercises.map((e) => <span key={e.id} className={cx('h-1.5 flex-1 rounded-full transition-colors', isDone(e) ? 'bg-good' : started(e) ? 'bg-accent' : 'bg-raised')} />)}</div></header>
    <div id="live-scroll" className="flex-1 overflow-y-auto px-3 pt-1 pb-6"><div className="flex flex-col gap-3">
      {w.exercises.length ? <p className="px-1 text-sm text-ink2">Tick what you did, in any order. Leave out the rest.</p> : <Empty title="No exercises yet" text="Add the first exercise, then tick it when you're done." />}
      {w.exercises.map((e, i) => <ExerciseCard key={e.id} we={e} w={w} open={open === e.id} act={actions(e, i)} />)}
      <Btn full icon={Plus} variant={w.exercises.length ? 'soft' : 'primary'} onClick={() => setSheet('add')}>Add exercise</Btn></div></div>
    <div className="flex flex-col gap-2.5 rounded-t-3xl bg-surface px-4 pt-3 pb-[max(env(safe-area-inset-bottom),0.75rem)] shadow-[0_-8px_24px_rgb(0_0_0/0.18)]">{rest && <RestBar rest={rest} set={setRest} />}
      {w.status === 'paused' ? <Btn size="lg" full variant="primary" icon={Play} onClick={resume}>Resume workout</Btn> : <Btn size="lg" full variant={did.length ? 'primary' : 'soft'} onClick={() => setSheet('finish')}>{did.length ? `Finish with ${plural(did.length, 'exercise')}` : 'Finish'}</Btn>}</div>
  </div>

  return <>{view === 'list' ? list : <div className="mx-auto flex h-dvh max-w-xl flex-col"><BackTo close={() => setView('list')} />
    <header className="flex items-center gap-1 border-b border-line px-2 pt-[max(env(safe-area-inset-top),0.25rem)] pb-1"><IconBtn icon={ListChecks} label="Back to the checklist" onClick={() => { if (we) setOpen(we.id); setView('list') }} />
      <div className="min-w-0 flex-1"><div className="truncate font-semibold">{w.name}</div><div className="text-sm text-ink2 tabular-nums"><Elapsed w={w} /> · {done}/{planned} sets · {num(workoutVolume(w, exs))} kg</div></div>
      <IconBtn icon={w.status === 'paused' ? Play : Pause} label={w.status === 'paused' ? 'Resume' : 'Pause'} onClick={w.status === 'paused' ? resume : pause} /><Btn size="sm" variant="primary" onClick={() => setSheet('finish')}>Finish</Btn></header>
    <nav aria-label="Exercises" className="scroll-x flex shrink-0 gap-2 px-4 py-2.5">{w.exercises.map((e, i) => { const all = e.sets.length > 0 && e.sets.every((s) => s.done || s.skipped); return <button key={e.id} id={`chip-${i}`} aria-current={i === ei} onClick={() => jump(i)} className={cx('flex min-h-10 max-w-44 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium', i === ei ? 'bg-ink text-bg' : 'bg-surface text-ink2', e.skipped && 'line-through')}>{all && !e.skipped && <Check size={15} className="shrink-0" aria-label="Done" />}<span className="truncate">{e.name}</span></button> })}<button aria-label="Add exercise" onClick={() => setSheet('add')} className="grid size-10 shrink-0 place-items-center rounded-full bg-surface"><Plus size={18} /></button></nav>

    {!we ? <div className="flex-1 p-4"><Empty title="No exercises yet" text="Add the first exercise and start logging." action={<Btn variant="primary" icon={Plus} onClick={() => setSheet('add')}>Add exercise</Btn>} /></div> : <>
      <div id="live-scroll" className="flex-1 overflow-y-auto px-4 pb-4">
        <div className="flex items-start gap-1"><div className="min-w-0 flex-1 py-1"><h1 className="num text-[1.625rem] leading-tight">{we.name}</h1><p className="text-sm text-ink2">{we.target.sets} × {we.target.repMin}-{we.target.repMax} {unitOf(ex)}{!ex?.kind && `, leave ${we.target.rir} in reserve`}</p></div>{ex && <IconBtn icon={Info} label="How to do it" onClick={() => setSheet('info')} />}<IconBtn icon={MoreHorizontal} label="Exercise options" onClick={() => setSheet('menu')} /></div>
        {sug && <div className={cx('mt-2 flex gap-3 rounded-xl p-3', sug.kind === 'increase' ? 'bg-accent-soft' : 'bg-surface')}><TrendingUp size={20} className="mt-0.5 shrink-0 text-accent-text" aria-hidden /><div><p className="font-semibold">{sug.title}</p><p className="text-sm text-ink2">{sug.why}</p></div></div>}
        <div className="mt-4 mb-1 flex text-sm text-ink3"><span className="w-10">Set</span><span className="flex-1">Today</span><span>{last ? `Last (${relDay(last.date, today).toLowerCase()})` : 'Last'}</span></div>
        <div className="flex flex-col gap-1.5">{we.sets.map((s, i) => { const p = prevFor(s), d = delta(s, p), on = s.id === cur?.id; return <button key={s.id} onClick={() => setSel(s.id)} aria-current={on} className={cx('flex min-h-13 w-full items-center rounded-xl px-3 text-left', on ? 'bg-raised ring-2 ring-accent ring-inset' : 'bg-surface')}>
          <span className="w-8 shrink-0">{s.done ? <span className="grid size-6 place-items-center rounded-full bg-accent text-on-accent"><Check size={15} aria-label="Logged" /></span> : <span className="num text-lg text-ink2">{s.kind === 'warmup' ? 'W' : we.sets.slice(0, i + 1).filter((x) => x.kind === 'work').length}</span>}</span>
          <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2"><span className={cx('num text-xl', !s.done && 'text-ink2')}>{s.skipped ? 'Skipped' : fmtSet(s, ex)}</span>{s.rir !== null && s.done && <span className="text-sm text-ink3">RIR {s.rir}</span>}{d && <span className={cx('text-sm font-semibold', d.up ? 'text-good' : 'text-ink3')}>{d.t}</span>}</span><span className="text-sm text-ink3 tabular-nums">{p ? fmtSet(p, ex) : '–'}</span></button> })}</div>
        <div className="mt-2 flex gap-2"><Btn size="sm" icon={Plus} onClick={() => addSet('work')}>Set</Btn><Btn size="sm" icon={Plus} onClick={() => addSet('warmup')}>Warm-up</Btn></div>
        {!ex?.timed && !ex?.kind && <p className="mt-3 text-sm text-ink2">Volume {num(vol)} kg{last ? `, last time ${num(last.volume)} kg` : ''}</p>}
        {we.notes && <p className="mt-2 rounded-xl bg-surface p-3 text-sm">{we.notes}</p>}{last?.notes && <p className="mt-2 text-sm text-ink3">Last note: {last.notes}</p>}
      </div>
      <div className="flex flex-col gap-2.5 rounded-t-3xl bg-surface px-4 pt-3 pb-[max(env(safe-area-inset-bottom),0.75rem)]">
        {rest && <RestBar rest={rest} set={setRest} />}
        {w.status === 'paused' ? <Btn size="lg" full variant="primary" icon={Play} onClick={resume}>Resume workout</Btn>
        : !cur ? <><p className="text-center text-ink2">All sets logged</p>{nextI >= 0 ? <Btn size="lg" full variant="primary" onClick={() => jump(nextI)}><span className="truncate">Next: {w.exercises[nextI].name}</span></Btn> : <Btn size="lg" full variant="primary" onClick={() => setSheet('finish')}>Finish workout</Btn>}</>
        : <>{ex?.equipment.includes('barbell') && cur.kg > 0 && <PlateGuide total={cur.kg} bar={settings.barKg} />}
          <div className={cx('grid gap-2', !ex?.kind && 'grid-cols-[1.35fr_1fr]')}>{!ex?.kind && <Stepper big label={ex?.bwFactor ? 'Added weight in kg' : 'Weight in kg'} unit={ex?.bwFactor ? 'kg added' : ex?.equipment.includes('dumbbell') ? 'kg each' : 'kg'} value={cur.kg} step={step} max={1000} onChange={setKg} />}<Stepper big dp={0} label={ex?.minutes ? 'Minutes' : ex?.timed ? 'Seconds' : 'Reps'} unit={ex?.minutes ? 'minutes' : ex?.timed ? 'seconds' : 'reps'} step={ex?.timed && !ex.minutes ? 5 : 1} value={cur.reps} max={999} onChange={(v) => patchSet(cur.id, { reps: v })} /></div>
          {cur.kind === 'work' && !ex?.kind && <div role="radiogroup" aria-label="Reps in reserve" className="flex items-center gap-1.5"><span className="w-14 shrink-0 text-xs leading-tight text-ink2">Reps in reserve</span>{[0, 1, 2, 3, 4].map((n) => <button key={n} role="radio" aria-checked={cur.rir === n} aria-label={`${n} in reserve, RPE ${10 - n}`} onClick={() => patchSet(cur.id, cur.rir === n ? { rir: null, rpe: null } : { rir: n, rpe: 10 - n })} className={cx('num h-11 flex-1 rounded-xl text-lg', cur.rir === n ? 'bg-ink text-bg' : 'bg-raised')}>{n}{n === 4 && '+'}</button>)}</div>}
          <div className="flex gap-2"><Btn size="lg" full variant="primary" icon={Check} onClick={log}>{cur.done ? 'Update set' : cur.kind === 'warmup' ? 'Log warm-up' : `Log set ${we.sets.filter((s) => s.kind === 'work').indexOf(cur) + 1}`}</Btn><Btn size="lg" aria-label="Set options" onClick={() => setSheet('set')}><MoreHorizontal size={22} /></Btn></div>{est && <p className="-mt-1 text-center text-xs text-ink3">About {kg(est)} kg estimated 1RM</p>}</>}
      </div></>}
    </div>}

    {sheet === 'add' && <ExercisePicker onClose={() => setSheet(null)} onPick={addExercise} />}
    {sheet === 'info' && ex && <Sheet title={ex.name} onClose={() => setSheet(null)}><HowTo ex={ex} /></Sheet>}
    {sheet === 'swap' && we && <SwapList exerciseId={we.exerciseId} exclude={w.exercises.map((e) => e.exerciseId)} onClose={() => setSheet(null)} onPick={swap} />}
    {sheet === 'menu' && we && <Sheet title={we.name} onClose={() => setSheet(null)}><div className="flex flex-col gap-5"><Field label="Notes"><textarea rows={2} className={`${inputCls} h-auto py-3`} value={we.notes} placeholder="Grip, seat height, how it felt" onChange={(e) => patchEx((x) => ({ ...x, notes: e.target.value }))} /></Field>
      <Group label="How was your form?" hint="If form broke down, the app won't suggest more weight."><Seg label="Form" value={we.formOk ? 'ok' : 'bad'} onChange={(v) => patchEx((x) => ({ ...x, formOk: v === 'ok' }))} options={[{ id: 'ok', label: 'Clean' }, { id: 'bad', label: 'Broke down' }]} /></Group>
      <Group label="Rest between sets (sec)"><Stepper label="Rest seconds" dp={0} step={15} max={600} value={we.target.restSec} onChange={(restSec) => patchEx((x) => ({ ...x, target: { ...x.target, restSec } }))} /></Group>
      <List><Row title="Swap for another exercise" onClick={() => setSheet('swap')} /><Row title={we.skipped ? 'Bring back this exercise' : 'Skip this exercise'} sub="Logged sets are kept" onClick={() => { patchEx((x) => ({ ...x, skipped: !x.skipped, sets: x.sets.map((s) => (s.done ? s : { ...s, skipped: !x.skipped })) })); setSheet(null); if (!we.skipped && nextI >= 0) jump(nextI) }} />
        <Row title={<span className="text-bad">Remove from this workout</span>} onClick={() => { const old = w; setW({ ...w, exercises: w.exercises.filter((e) => e.id !== we.id) }); setEi(Math.max(0, ei - 1)); setSheet(null); toast('Exercise removed', () => setW(old)) }} /></List></div></Sheet>}
    {sheet === 'set' && cur && <Sheet title="Set options" onClose={() => setSheet(null)}><div className="flex flex-col gap-5"><Group label="Type"><Seg label="Set type" value={cur.kind} onChange={(kind) => patchSet(cur.id, { kind })} options={[{ id: 'work', label: 'Working set' }, { id: 'warmup', label: 'Warm-up' }]} /></Group>
      <Group label="RPE (rate of perceived exertion)" hint={cur.rpe === null ? '10 means nothing left. 8 means about 2 reps left.' : `About ${kg(10 - cur.rpe)} reps left`}><Stepper label="RPE" value={cur.rpe ?? 8} step={0.5} min={1} max={10} onChange={(rpe) => patchSet(cur.id, { rpe, rir: round(10 - rpe, 1) })} /></Group>
      <Field label="Set note"><input className={inputCls} value={cur.note ?? ''} onChange={(e) => patchSet(cur.id, { note: e.target.value })} /></Field>
      <div className="flex gap-3">{!cur.done && <Btn full onClick={() => { patchSet(cur.id, { skipped: true }); setSel(null); setSheet(null) }}>Skip set</Btn>}{cur.done && <Btn full onClick={() => { patchSet(cur.id, { done: false, doneAt: null }); setSheet(null) }}>Mark not done</Btn>}<Btn full variant="danger" onClick={() => { const s = cur; patchEx((e) => ({ ...e, sets: e.sets.filter((x) => x.id !== s.id) })); setSel(null); setSheet(null); const id = we!.id; toast('Set deleted', () => setW((o) => ({ ...o, exercises: o.exercises.map((e) => (e.id === id ? { ...e, sets: [...e.sets, s] } : e)) }))) }}>Delete set</Btn></div></div></Sheet>}
    {sheet === 'finish' && <Sheet title={done ? 'Finish workout?' : 'Nothing ticked yet'} onClose={() => setSheet(null)} footer={<div className="grid gap-2">{done > 0 && <Btn size="lg" full variant="primary" onClick={finish}>Save workout</Btn>}<Btn full variant="ghost" onClick={() => setSheet('discard')}>Discard workout</Btn></div>}>
      {done ? <div className="flex flex-col gap-4"><List>{did.map((e) => <Row key={e.id} lead={<MuscleThumb ex={exs.get(e.exerciseId)} muscle={exs.get(e.exerciseId)?.muscle} size={40} />} title={e.name} sub={setsText(workSets(e), exs.get(e.exerciseId)) || 'Warm-up only'} />)}</List>
        {left.length > 0 && <p className="text-sm text-ink2">Not ticked, so not saved: {left.map((e) => e.name).join(', ')}. That's fine, your plan stays the same.</p>}
        {quick && <Group label="About how long did you train? (min)"><Stepper label="Minutes trained" dp={0} step={5} min={5} max={300} value={mins ?? guess} onChange={setMins} /></Group>}
        <Field label="Workout notes"><textarea rows={2} className={`${inputCls} h-auto py-3`} value={w.notes} onChange={(e) => setW({ ...w, notes: e.target.value })} /></Field></div> : <p className="text-ink2">Tick at least one exercise to save this workout, or discard it.</p>}</Sheet>}
    {sheet === 'discard' && <Confirm title="Discard this workout?" text={done ? `${plural(done, 'logged set')} will be removed from this phone.` : 'Nothing has been logged.'} yes="Discard" onClose={() => setSheet(null)} onYes={discard} />}
  </>
}

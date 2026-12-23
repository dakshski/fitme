import { useMemo, useRef } from 'react'
import { Check, MoreHorizontal, Minus, Plus, Timer, TrendingUp } from 'lucide-react'
import type { Exercise, SetEntry, Workout, WorkoutExercise } from '../db/types'
import { useData } from '../store'
import { exerciseHistory, suggest, unitOf } from '../engine/training'
import { followers, isDone, started, variants } from '../engine/variants'
import { kg, relDay } from '../util'
import { Btn, cx, NumInput } from '../ui/kit'
import { MuscleThumb } from '../ui/body'

/** "60 kg × 10, 9, 8", or "60 × 10, 65 × 8" when the weight changed between sets. */
export function setsText(sets: Pick<SetEntry, 'kg' | 'reps'>[], ex?: Exercise): string {
  if (!sets.length) return ''
  const reps = sets.map((s) => s.reps), unit = unitOf(ex), one = sets.every((s) => s.kg === sets[0].kg), same = reps.length > 1 && reps.every((r) => r === reps[0])
  const r = same ? `${reps.length} × ${reps[0]}` : reps.join(', ')
  if (one && !sets[0].kg) return `${r} ${unit}`
  return one ? `${kg(sets[0].kg)} kg, ${r}${ex?.timed ? ` ${unit}` : ''}` : sets.map((s) => `${kg(s.kg)} × ${s.reps}`).join(', ')
}

export interface CardActions {
  toggle: () => void; tick: () => void; tickSet: (id: string) => void; patchSets: (ids: string[], p: Partial<SetEntry>) => void
  addSet: () => void; dropSet: () => void; pick: (e: Exercise) => void; other: () => void; focus: () => void; menu: () => void
}
export function ExerciseCard({ we, w, open, act }: { we: WorkoutExercise; w: Workout; open: boolean; act: CardActions }) {
  const { exs, workouts, settings, today, profile } = useData(), ex = exs.get(we.exerciseId), done = isDone(we), begun = started(we)
  const hist = useMemo(() => exerciseHistory(we.exerciseId, workouts, ex), [we.exerciseId, workouts, ex]), last = hist[hist.length - 1]
  const sug = useMemo(() => (ex ? suggest(ex, we.target, hist, settings.increments, { today, readiness: w.readiness?.score }) : null), [ex, hist]) // eslint-disable-line
  const others = w.exercises.filter((e) => e.id !== we.id).map((e) => e.exerciseId), key = others.join()
  const alts = useMemo(() => (ex && open ? variants(ex, exs, profile, workouts, { exclude: others, from: we.from }) : []), [ex, open, key, workouts, profile, we.from]) // eslint-disable-line
  const work = we.sets.filter((s) => s.kind === 'work' && !s.skipped), blank = !last && !!ex && !ex.kind && !ex.timed && !ex.bwFactor && work.every((s) => !s.kg)
  const now = done || begun ? setsText(we.sets.filter((s) => s.done && s.kind === 'work'), ex) : blank ? `${we.target.sets} × ${we.target.repMin}-${we.target.repMax}, first time` : setsText(work, ex)
  const up = !done && sug?.kind === 'increase', hold = useRef<string[]>([]), noKg = !!ex?.kind
  const edit = (s: SetEntry, k: 'kg' | 'reps') => ({ onFocus: () => { hold.current = followers(we, s.id, k) }, set: (n: number | null) => { if (n !== null) act.patchSets(hold.current.includes(s.id) ? hold.current : [s.id], { [k]: n }) } })
  let n = 0
  return <section id={`ex-${we.id}`} aria-label={we.name} className={cx('card scroll-mt-3 rounded-3xl bg-surface transition-colors', done && !open && 'bg-raised/60', open && 'ring-2 ring-accent/70')}>
    <div className="flex items-center gap-3 p-3"><button className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-expanded={open} aria-label={`${we.name}, ${open ? 'close' : 'open to change weight and reps'}`} onClick={act.toggle}>
      <MuscleThumb ex={ex} muscle={ex?.muscle} size={52} className={cx(we.skipped && 'opacity-40')} />
      <span className="min-w-0 flex-1"><span className={cx('block leading-tight font-semibold', we.skipped && 'text-ink3 line-through')}>{we.name}</span>
        <span className={cx('num mt-0.5 block text-lg leading-tight', done || begun ? 'text-good' : up ? 'text-accent-text' : 'text-ink')}>{we.skipped ? 'Skipped' : now}{up && <TrendingUp size={16} className="ml-1 inline" aria-label="More than last time" />}</span>
        {last && !open && <span className="block truncate text-sm text-ink3">{relDay(last.date, today)}: {setsText(last.sets, ex)}</span>}</span></button>
      <button aria-pressed={done} aria-label={done ? `${we.name} done. Undo` : `I did ${we.name}`} onClick={act.tick} className={cx('grid size-13 shrink-0 place-items-center rounded-full', done ? 'pop bg-good text-[#06250f] light:text-white' : 'border-[2.5px] border-line text-ink3 active:bg-raised')}><Check size={26} strokeWidth={3} aria-hidden /></button></div>

    {open && <div className="border-t border-line px-3 pt-3 pb-3">
      <div role="group" aria-label="Switch to another version" className="mb-3"><p className="mb-1.5 text-sm text-ink2">Did another version? Switch to</p><div className="scroll-x -mx-3 flex gap-2 px-3">
        {alts.map((a) => <button key={a.id} onClick={() => act.pick(a)} aria-label={`Switch to ${a.name}`} className="min-h-10 shrink-0 rounded-full bg-accent-soft px-3.5 text-sm font-medium text-ink active:bg-line">{a.name}</button>)}<button onClick={act.other} className="min-h-10 shrink-0 rounded-full px-3.5 text-sm font-semibold text-accent-text ring-1 ring-line ring-inset">Something else</button></div></div>
      {sug && !done && <p className="mb-2 text-sm text-ink2"><b className="font-semibold text-ink">{sug.title}.</b> {last ? `${relDay(last.date, today)}: ${setsText(last.sets, ex)}.` : sug.why}</p>}
      <div className="flex items-center gap-2 pb-1 text-sm text-ink3"><span className="w-6 text-center">Set</span>{!noKg && <span className="flex-1 text-center">{ex?.bwFactor ? 'Added kg' : ex?.equipment.includes('dumbbell') ? 'kg each' : 'kg'}</span>}<span className="flex-1 text-center first-letter:uppercase">{ex?.minutes ? 'minutes' : ex?.timed ? 'seconds' : 'reps'}</span><span className="w-12 text-center">Done</span></div>
      <div className="flex flex-col gap-2">{we.sets.map((s) => { const no = s.kind === 'warmup' ? 'W' : ++n, k = edit(s, 'kg'), r = edit(s, 'reps'), box = cx('num h-12 w-full min-w-0 flex-1 rounded-2xl bg-raised text-center text-2xl text-ink focus:ring-2 focus:ring-accent focus:outline-none', s.skipped && 'opacity-40')
        return <div key={s.id} className="flex items-center gap-2"><span className="num w-6 text-center text-lg text-ink2">{no}</span>
          {!noKg && <NumInput aria-label={`Set ${no} weight in kg`} className={box} value={s.kg} max={1000} onFocusCapture={k.onFocus} onChange={k.set} />}
          <NumInput aria-label={`Set ${no} ${ex?.minutes ? 'minutes' : ex?.timed ? 'seconds' : 'reps'}`} dp={0} className={box} value={s.reps} max={999} onFocusCapture={r.onFocus} onChange={r.set} />
          <button aria-pressed={s.done} aria-label={`Set ${no} done`} onClick={() => act.tickSet(s.id)} className={cx('grid size-12 shrink-0 place-items-center rounded-2xl', s.done ? 'bg-good text-[#06250f] light:text-white' : 'bg-raised text-ink3')}><Check size={22} strokeWidth={3} aria-hidden /></button></div> })}</div>
      {we.sets.length > 1 && <p className="mt-2 text-xs text-ink3">Change one set and the matching sets below it follow.</p>}
      <div className="mt-3 flex gap-2"><Btn size="sm" aria-label="Remove last set" disabled={we.sets.length < 2} onClick={act.dropSet}><Minus size={17} aria-hidden />Set</Btn><Btn size="sm" aria-label="Add a set" onClick={act.addSet}><Plus size={17} aria-hidden />Set</Btn><div className="flex-1" /><Btn size="sm" aria-label="Timer view" onClick={act.focus}><Timer size={17} aria-hidden />Timer</Btn><Btn size="sm" aria-label={`Options for ${we.name}`} onClick={act.menu}><MoreHorizontal size={18} aria-hidden /></Btn></div>
      <Btn full size="lg" className="mt-3" variant={done ? 'soft' : 'primary'} icon={Check} onClick={done ? act.toggle : act.tick}>{done ? 'Looks right' : begun ? 'Mark the rest done' : 'I did this'}</Btn>
    </div>}
  </section>
}

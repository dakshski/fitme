import type { Equipment, Exercise, LiftPrefs, Plan, PlanDay, PlanItem, Workout, WorkoutExercise } from '../db/types'
import { siblings } from '../data/families'
import { canDo, choices, type Choices, itemFor, substitutes } from '../data/splits'
import { DOW_LONG, uid } from '../util'
import { type ExMap, workSets } from './training'

interface Me extends Choices { equipment: Equipment[] }

/**
 * One-tap alternatives for a slot: the planned exercise, then what this person has really done in its place
 * (most recent first), then other versions of the same movement they have the equipment for.
 */
export function variants(ex: Exercise, exs: ExMap, me: Me, workouts: Workout[], opts: { exclude?: string[]; from?: string; max?: number } = {}): Exercise[] {
  const { picks, skips } = choices(me), family = [...new Set([...siblings(ex.id), ...(opts.from ? siblings(opts.from) : [])])], used = new Map<string, number>()
  for (const w of workouts) for (const e of w.exercises) { const x = exs.get(e.exerciseId); if (x && workSets(e).length && (family.includes(x.id) || (x.muscle === ex.muscle && x.category === ex.category && x.kind === ex.kind))) used.set(x.id, Math.max(used.get(x.id) ?? 0, w.startedAt)) }
  const done = [...used].filter(([id]) => family.includes(id) || picks.has(id)).sort((a, b) => b[1] - a[1]).map(([id]) => id)
  const fresh = family.filter((id) => { const x = exs.get(id); return x && (picks.has(id) || canDo(x, me.equipment)) }).sort((a, b) => Number(picks.has(b)) - Number(picks.has(a)))
  const no = new Set([ex.id, ...(opts.exclude ?? [])])
  return [...new Set([...(opts.from ? [opts.from] : []), ...done, ...fresh])].filter((id) => !no.has(id) && (!skips.has(id) || id === opts.from)).map((id) => exs.get(id)).filter((x): x is Exercise => !!x && !x.hidden).slice(0, opts.max ?? 5)
}

/** Weekdays of every day that is scheduled more than once. */
export function repeats(plan: Plan): { day: PlanDay; on: number[] }[] {
  return plan.days.map((day) => ({ day, on: plan.schedule.flatMap((id, i) => (id === day.id ? [i] : [])) })).filter((r) => r.on.length > 1 && r.day.items.length > 0)
}
export const repeatText = (r: { day: PlanDay; on: number[] }) => `${r.day.name} on ${r.on.map((i) => DOW_LONG[i]).join(' and ')}`

/** A second take on a day: the same slots, with another version of each movement wherever there is one. */
function otherVersion(items: PlanItem[], exs: ExMap, me: Me, used: Set<string>, pref?: LiftPrefs): PlanItem[] {
  const { picks, skips } = choices(me), all = [...exs.values()], taken = new Set<string>()
  return items.map((it) => {
    const ex = exs.get(it.exerciseId); if (!ex || ex.kind) return { ...it, id: uid() }
    const free = (x: Exercise) => !x.hidden && !used.has(x.id) && !taken.has(x.id) && !skips.has(x.id)
    const near = siblings(ex.id).map((id) => exs.get(id)).filter((x): x is Exercise => !!x && free(x) && (picks.has(x.id) || canDo(x, me.equipment)) && !!x.timed === !!ex.timed)
    const subs = substitutes(ex, all, me.equipment, [...used, ...taken], me).filter((x) => x.category === ex.category && !!x.timed === !!ex.timed)
    // Someone who picked exercises for this muscle gets only those, even if it means repeating one.
    const mine = all.some((x) => x.muscle === ex.muscle && !x.kind && picks.has(x.id)), hard = (x: Exercise) => x.level === 'advanced' && ex.level !== 'advanced'
    const next = near.find((x) => picks.has(x.id)) ?? subs.find((x) => picks.has(x.id)) ?? (mine ? undefined : near.find((x) => !hard(x)) ?? subs.find((x) => !hard(x)))
    if (!next) return { ...it, id: uid() }
    taken.add(next.id)
    return itemFor(next, it.sets, pref)
  })
}
/** Turns "Push twice a week" into Push A and Push B. Day A keeps its id and exercises, so its history carries on. */
export function varyRepeats(plan: Plan, exs: ExMap, me: Me, pref?: LiftPrefs, only?: string): Plan {
  const days = [...plan.days], schedule = [...plan.schedule]
  for (const { day, on } of repeats(plan)) {
    if (only && day.id !== only) continue
    const tag = / [A-Z]$/.test(day.name) ? ['1', '2', '3', '4', '5', '6', '7'] : ['A', 'B', 'C', 'D', 'E', 'F', 'G'], used = new Set(day.items.map((i) => i.exerciseId)), made: PlanDay[] = [{ ...day, name: `${day.name} ${tag[0]}` }]
    for (let n = 1; n < on.length; n++) {
      const items = otherVersion(day.items, exs, me, used, pref); items.forEach((i) => used.add(i.exerciseId))
      const d: PlanDay = { id: uid(), name: `${day.name} ${tag[n]}`, items }; made.push(d); schedule[on[n]] = d.id
    }
    days.splice(days.findIndex((d) => d.id === day.id), 1, ...made)
  }
  return { ...plan, days, schedule }
}

// ---- Ticking exercises off
export const isDone = (e: WorkoutExercise) => { const w = e.sets.filter((s) => s.kind === 'work' && !s.skipped); return w.length > 0 && w.every((s) => s.done) }
export const started = (e: WorkoutExercise) => e.sets.some((s) => s.done)
/** Weighted lifts need a weight before they count; anything needs reps. */
export const needs = (e: WorkoutExercise, ex?: Exercise): 'kg' | 'reps' | null => {
  const w = e.sets.filter((s) => s.kind === 'work' && (e.skipped || !s.skipped))
  return w.some((s) => s.reps < 1) ? 'reps' : !ex?.kind && !ex?.timed && !ex?.bwFactor && !!ex && !ex.equipment.every((x) => x === 'bodyweight' || x === 'band') && w.some((s) => !s.kg && !s.done) ? 'kg' : null
}
/** Marks every set that is left as done with the numbers it holds. One shared time shows they were ticked together. */
export const tickAll = (e: WorkoutExercise, now = Date.now()): WorkoutExercise => ({ ...e, skipped: false, sets: e.sets.map((s) => (s.done || s.kind === 'warmup' || (s.skipped && !e.skipped) ? s : { ...s, done: true, skipped: false, doneAt: now, restSec: null })) })
export const untick = (e: WorkoutExercise): WorkoutExercise => ({ ...e, sets: e.sets.map((s) => ({ ...s, done: false, doneAt: null, restSec: null })) })
/** True when the sets were ticked in one go, not logged one by one. */
export const tickedTogether = (e: WorkoutExercise) => { const t = e.sets.filter((s) => s.done).map((s) => s.doneAt); return t.length > 0 && t.every((x) => x === t[0]) }
/** Later sets that still hold the same number as this one, so an edit can carry down to them. */
export function followers(e: WorkoutExercise, id: string, key: 'kg' | 'reps'): string[] {
  const i = e.sets.findIndex((s) => s.id === id), s = e.sets[i]; if (!s) return []
  const out = [id]
  for (const x of e.sets.slice(i + 1)) { if (x.kind !== s.kind || x[key] !== s[key] || x.done !== s.done || x.doneAt !== s.doneAt) break; out.push(x.id) }
  return out
}

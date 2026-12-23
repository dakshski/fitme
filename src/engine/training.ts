import type { Exercise, Muscle, Plan, PlanDay, PlanItem, SetEntry, Settings, Workout, WorkoutExercise } from '../db/types'
import { addDays, clamp, daysBetween, kg as fkg, mean, round, sum, uid, weekStart, weekday } from '../util'

export type ExMap = Map<string, Exercise>
/** What the reps field of a set holds. */
export const unitOf = (ex?: Pick<Exercise, 'timed' | 'minutes'>) => (!ex?.timed ? 'reps' : ex.minutes ? 'min' : 'sec')
export const finished = (w: Workout) => w.status === 'completed' || w.status === 'partial'
export const workSets = (we: WorkoutExercise) => we.sets.filter((s) => s.done && !s.skipped && s.kind === 'work' && s.reps > 0)
export const load = (ex: Exercise | undefined, s: Pick<SetEntry, 'kg'>, bw: number | null) => s.kg + (ex?.bwFactor ? ex.bwFactor * (bw ?? 0) : 0)
export const epley = (w: number, reps: number) => (reps <= 1 ? w : w * (1 + reps / 30))
/** Shown to the user only for 1-12 reps, where the formula is reasonable. */
export const e1rm = (w: number, reps: number): number | null => (w > 0 && reps >= 1 && reps <= 12 ? round(epley(w, reps), 1) : null)

export const exerciseVolume = (we: WorkoutExercise, ex: Exercise | undefined, bw: number | null) =>
  ex?.timed || ex?.kind ? 0 : sum(workSets(we).map((s) => load(ex, s, bw) * s.reps))
export const workoutVolume = (w: Workout, exs: ExMap) => round(sum(w.exercises.map((e) => exerciseVolume(e, exs.get(e.exerciseId), w.bodyweight))))
export const workoutSets = (w: Workout) => sum(w.exercises.map((e) => workSets(e).length))
export const durationSec = (w: Workout, now = Date.now()) =>
  Math.max(0, ((w.endedAt ?? w.pausedAt ?? now) - w.startedAt - w.pausedMs) / 1000)

export interface Session {
  workoutId: string; date: string; startedAt: number; sets: SetEntry[]; topKg: number; bestReps: number
  e1rm: number | null; score: number; volume: number; formOk: boolean; notes: string
}
export function exerciseHistory(id: string, workouts: Workout[], ex: Exercise | undefined, excludeWorkout?: string): Session[] {
  const out: Session[] = []
  for (const w of workouts) {
    if (!finished(w) || w.id === excludeWorkout) continue
    for (const we of w.exercises) {
      if (we.exerciseId !== id) continue
      const sets = workSets(we)
      if (!sets.length) continue
      const es = sets.map((s) => e1rm(load(ex, s, w.bodyweight), s.reps)).filter((x): x is number => x !== null)
      out.push({
        workoutId: w.id, date: w.date, startedAt: w.startedAt, sets, topKg: Math.max(...sets.map((s) => s.kg)),
        bestReps: Math.max(...sets.map((s) => s.reps)),
        e1rm: ex?.timed || ex?.noMax || ex?.kind || !es.length ? null : Math.max(...es),
        score: round(Math.max(...sets.map((s) => (ex?.timed ? s.reps : (epley(load(ex, s, w.bodyweight), s.reps) || s.reps)))), 1),
        volume: round(exerciseVolume(we, ex, w.bodyweight)), formOk: we.formOk !== false, notes: we.notes,
      })
    }
  }
  return out.sort((a, b) => a.startedAt - b.startedAt)
}

export interface PR { exerciseId: string; name: string; type: 'weight' | 'e1rm' | 'reps'; value: number; prev: number; date: string; workoutId: string }
export function personalRecords(workouts: Workout[], exs: ExMap): PR[] {
  const best = new Map<string, { kg: number; e: number; reps: number }>(), out: PR[] = []
  for (const w of workouts.filter(finished).sort((a, b) => a.startedAt - b.startedAt)) {
    for (const we of w.exercises) {
      const sets = workSets(we); if (!sets.length) continue
      const ex = exs.get(we.exerciseId), b = best.get(we.exerciseId)
      if (ex?.kind === 'mobility') continue
      const top = Math.max(...sets.map((s) => s.kg)), reps = Math.max(...sets.map((s) => s.reps))
      const e = ex?.timed || ex?.noMax || ex?.kind ? 0 : Math.max(0, ...sets.map((s) => e1rm(load(ex, s, w.bodyweight), s.reps) ?? 0))
      const base = { exerciseId: we.exerciseId, name: ex?.name ?? we.name, date: w.date, workoutId: w.id }
      if (b) {
        if (top > b.kg) out.push({ ...base, type: 'weight', value: top, prev: b.kg })
        else if (!ex?.bwFactor && e > b.e + 0.05 && b.e > 0) out.push({ ...base, type: 'e1rm', value: e, prev: b.e })
        else if ((ex?.bwFactor || ex?.timed) && top === b.kg && reps > b.reps) out.push({ ...base, type: 'reps', value: reps, prev: b.reps })
      }
      best.set(we.exerciseId, { kg: Math.max(top, b?.kg ?? 0), e: Math.max(e, b?.e ?? 0), reps: Math.max(reps, b?.reps ?? 0) })
    }
  }
  return out.reverse()
}
export const prText = (p: PR, ex?: Pick<Exercise, 'timed' | 'minutes'>) =>
  p.type === 'weight' ? `${fkg(p.value)} kg, up from ${fkg(p.prev)} kg` : p.type === 'e1rm' ? `${fkg(p.value)} kg est. 1RM, up from ${fkg(p.prev)}` : `${p.value} ${unitOf(ex)}, up from ${p.prev}`

export type SuggestionKind = 'start' | 'increase' | 'add_reps' | 'repeat' | 'reduce' | 'deload'
export interface Suggestion { kind: SuggestionKind; title: string; why: string; sets: { kg: number; reps: number }[]; increment: number }
type Target = Pick<PlanItem, 'sets' | 'repMin' | 'repMax'>

export function incrementFor(ex: Exercise, inc: Settings['increments'], currentKg: number): number {
  const eq = ex.equipment
  const base = eq.includes('barbell') || eq.includes('ez_bar') || eq.includes('smith') ? inc.barbell : eq.includes('dumbbell') || eq.includes('kettlebell') ? inc.dumbbell
    : eq.includes('machine') || eq.includes('cable') ? inc.machine : inc.bodyweight
  const bigLower = ex.category === 'compound' && (eq.includes('barbell') || eq.includes('smith')) && (['quads', 'hamstrings', 'glutes'].includes(ex.muscle) || ex.id === 'deadlift')
  return bigLower && currentKg >= 40 ? base * 2 : base
}

/** Double progression: earn every rep in the range with form and reserve, then add the smallest useful load. */
export function suggest(ex: Exercise, target: Target, hist: Session[], inc: Settings['increments'], ctx: { today: string; readiness?: number | null } ): Suggestion {
  const unit = unitOf(ex)
  const fill = (kg: number, reps: number) => Array.from({ length: target.sets }, () => ({ kg, reps }))
  const last = hist[hist.length - 1]
  // Cardio and stretching have no weight to progress, so just show last time.
  if (ex.kind) {
    const range = `${target.repMin}-${target.repMax} ${unit}`
    return { kind: last ? 'repeat' : 'start', increment: 0, title: last ? `Last time: ${last.sets.map((s) => s.reps).join(', ')} ${unit}` : `Aim for ${range}`,
      why: ex.kind === 'cardio' ? `${last ? `Aim for ${range}. ` : ''}Add a little time before you go faster.` : `${last ? `Aim for ${range}. ` : ''}Ease into it and keep breathing. It should never hurt.`,
      sets: Array.from({ length: target.sets }, (_, i) => ({ kg: 0, reps: last ? last.sets[Math.min(i, last.sets.length - 1)].reps : target.repMin })) }
  }
  if (!last) return {
    kind: 'start', title: ex.bwFactor || ex.timed ? `Aim for ${target.repMin}-${target.repMax} ${unit}` : 'Find your starting weight', increment: 0,
    why: ex.bwFactor || ex.timed ? 'First time logging this. Stop with 1-2 reps left.' : `Work up until ${target.repMin}-${target.repMax} reps leaves about 2 in reserve.`,
    sets: fill(0, target.repMin),
  }
  const step = incrementFor(ex, inc, last.topKg) || 2.5
  const snap = (n: number) => Math.max(0, Math.round(n / step) * step)
  const lastAt = (i: number) => last.sets[Math.min(i, last.sets.length - 1)]
  const same = (bump: boolean): { kg: number; reps: number }[] => {
    let used = !bump
    return Array.from({ length: target.sets }, (_, i) => {
      const s = lastAt(i); let reps = s.reps
      if (!used && reps < target.repMax) { reps += ex.timed ? 5 : 1; used = true }
      return { kg: s.kg, reps: clamp(reps, 1, Math.max(target.repMax, s.reps)) }
    })
  }
  const gap = daysBetween(last.date, ctx.today)
  if (gap > 21 && last.topKg > 0) return {
    kind: 'reduce', increment: 0, title: `Restart at ${fkg(snap(last.topKg * 0.9))} kg`, why: `It has been ${gap} days since you last did this. Start about 10% lighter and build back.`,
    sets: fill(snap(last.topKg * 0.9), target.repMin),
  }
  const enough = last.sets.length >= target.sets
  const allTop = enough && last.sets.every((s) => s.reps >= target.repMax)
  const rirs = last.sets.map((s) => s.rir ?? (s.rpe !== null ? 10 - s.rpe : null)).filter((r): r is number => r !== null)
  const lowReady = ctx.readiness != null && ctx.readiness <= 2

  if (allTop) {
    const hit = `You hit ${target.repMax} ${unit} on all ${last.sets.length} sets`
    if (!last.formOk) return { kind: 'repeat', increment: 0, title: 'Same weight, cleaner form', why: `${hit}, but marked that form broke down. Own this weight first.`, sets: same(false) }
    if (rirs.length && mean(rirs) < 1) return { kind: 'repeat', increment: 0, title: 'Repeat this weight', why: `${hit}, but with almost nothing in reserve. Repeat until it leaves about 1-2 reps.`, sets: same(false) }
    if (lowReady) return { kind: 'repeat', increment: 0, title: 'Hold the weight today', why: `${hit} and earned an increase, but you reported low recovery. Take it next session.`, sets: same(false) }
    if (ex.timed) return { kind: 'add_reps', increment: 0, title: 'Hold longer or add load', why: `${hit}.`, sets: last.sets.map((s) => ({ kg: s.kg, reps: s.reps + 5 })) }
    const total = load(ex, { kg: last.topKg }, 0)
    if (!ex.bwFactor && total > 0 && step / total > 0.12 && Math.min(...last.sets.map((s) => s.reps)) < target.repMax + 2)
      return { kind: 'add_reps', increment: 0, title: `Stay at ${fkg(last.topKg)} kg, aim for ${target.repMax + 2}`, why: `${hit}. The next weight up is a ${round((step / total) * 100)}% jump, so earn 2 extra reps first.`, sets: last.sets.map((s) => ({ kg: s.kg, reps: target.repMax + 2 })) }
    return {
      kind: 'increase', increment: step, title: ex.bwFactor && last.topKg === 0 ? `Add ${fkg(step)} kg, or 2 more reps` : `Increase to ${fkg(last.topKg + step)} kg`,
      why: `${hit}${rirs.length ? ` with about ${round(mean(rirs), 1)} in reserve` : ''}. Expect fewer reps at first.${rirs.length ? '' : ' Log RIR to make this more certain.'}`,
      sets: Array.from({ length: target.sets }, (_, i) => ({ kg: round(lastAt(i).kg + step, 2), reps: target.repMin })),
    }
  }
  const short = (s: Session) => s.topKg > 0 && mean(s.sets.slice(0, 2).map((x) => x.reps)) < target.repMin
  const prev = hist[hist.length - 2]
  if (short(last) && prev && short(prev) && prev.topKg <= last.topKg) return {
    kind: 'reduce', increment: 0, title: `Drop to ${fkg(snap(last.topKg * 0.92))} kg`, why: `Two sessions in a row under ${target.repMin} ${unit}. A lighter weight will build more quality reps.`,
    sets: fill(snap(last.topKg * 0.92), target.repMin),
  }
  const recent = hist.slice(-4)
  if (recent.length === 4 && Math.max(...recent.slice(1).map((s) => s.score)) <= recent[0].score && daysBetween(recent[0].date, last.date) >= 14 && last.topKg > 0) return {
    kind: 'deload', increment: 0, title: `Reset to ${fkg(snap(last.topKg * 0.9))} kg`, why: `No progress in your last 3 sessions. Go 10% lighter for one session, then build back up. Check sleep and food too.`,
    sets: fill(snap(last.topKg * 0.9), target.repMax),
  }
  if (lowReady) return { kind: 'repeat', increment: 0, title: 'Match last time', why: 'You reported low recovery, so matching last session is a good result today.', sets: same(false) }
  return { kind: 'add_reps', increment: 0, title: `Stay at ${fkg(last.topKg)} kg, add a rep`, why: `Last time: ${last.sets.map((s) => s.reps).join(', ')}. Reach ${target.repMax} on all ${target.sets} sets before adding weight.`, sets: same(true) }
}

export function weeklyMuscleSets(workouts: Workout[], exs: ExMap, week: string): Record<Muscle, { sets: number; direct: number; days: number }> {
  const out = {} as Record<Muscle, { sets: number; direct: number; days: number }>, days = {} as Record<string, Set<string>>
  const add = (m: Muscle, n: number, direct: boolean, date: string) => {
    out[m] ??= { sets: 0, direct: 0, days: 0 }; out[m].sets += n
    if (direct) { out[m].direct += n; (days[m] ??= new Set()).add(date) }
  }
  const end = addDays(week, 7)
  for (const w of workouts) {
    if (!finished(w) || w.date < week || w.date >= end) continue
    for (const we of w.exercises) {
      const ex = exs.get(we.exerciseId), n = workSets(we).length
      if (!ex || ex.kind || !n) continue
      add(ex.muscle, n, true, w.date); for (const s of ex.secondary) add(s, n * 0.5, false, w.date)
    }
  }
  for (const m in out) out[m as Muscle].days = days[m]?.size ?? 0
  return out
}
/** Working weekly range by experience; a guide, not a rule. */
export const volumeRange = (exp: 'beginner' | 'intermediate' | 'advanced'): [number, number] =>
  exp === 'beginner' ? [6, 14] : exp === 'intermediate' ? [8, 18] : [10, 22]

export interface WeekLoad { week: string; sessions: number; sets: number; volume: number; minutes: number; load: number | null }
export function weeklyLoad(workouts: Workout[], exs: ExMap, today: string, weeks = 8): WeekLoad[] {
  const cur = weekStart(today)
  return Array.from({ length: weeks }, (_, i) => addDays(cur, -7 * (weeks - 1 - i))).map((week) => {
    const ws = workouts.filter((w) => finished(w) && w.date >= week && w.date < addDays(week, 7))
    let l = 0, has = false
    for (const w of ws) {
      const r = w.exercises.flatMap(workSets).map((s) => s.rpe ?? (s.rir !== null ? 10 - s.rir : null)).filter((x): x is number => x !== null)
      if (r.length) { has = true; l += mean(r) * (durationSec(w) / 60) }
    }
    return { week, sessions: new Set(ws.map((w) => w.date)).size, sets: sum(ws.map(workoutSets)), volume: sum(ws.map((w) => workoutVolume(w, exs))), minutes: round(sum(ws.map((w) => durationSec(w) / 60))), load: has ? round(l) : null }
  })
}

export const plannedPerWeek = (plan: Plan | null | undefined, fallback: number) => plan?.schedule.filter(Boolean).length || fallback
/** Weeks in a row that met the plan. A daily streak would punish rest days. */
export function weekStreak(workouts: Workout[], today: string, perWeek: number): number {
  const c = new Map<string, Set<string>>()
  for (const w of workouts) if (finished(w)) { const k = weekStart(w.date); (c.get(k) ?? c.set(k, new Set()).get(k)!).add(w.date) }
  let wk = weekStart(today), n = 0
  if ((c.get(wk)?.size ?? 0) >= perWeek) n++
  for (wk = addDays(wk, -7); (c.get(wk)?.size ?? 0) >= perWeek; wk = addDays(wk, -7)) n++
  return n
}
export const planDayFor = (plan: Plan | null | undefined, date: string): PlanDay | null =>
  plan?.days.find((d) => d.id === plan.schedule[weekday(date)]) ?? null

export type TrendKind = 'time' | 'reps' | 'weight' | 'e1rm' | 'score'
/** One measure per exercise, so every screen quotes the same numbers. A 1RM is only claimed when every session has a 1-12 rep set. */
export function strengthTrend(h: Session[], ex: Exercise): { sessions: Session[]; values: number[]; label: string; unit: string; kind: TrendKind } {
  if (ex.timed) return { sessions: h, values: h.map((s) => s.bestReps), label: `Longest set (${unitOf(ex)})`, unit: unitOf(ex), kind: 'time' }
  if (ex.noMax && h.some((s) => s.topKg > 0)) { const w = h.filter((s) => s.topKg > 0); return { sessions: w, values: w.map((s) => s.topKg), label: 'Heaviest set (kg)', unit: 'kg', kind: 'weight' } }
  const loaded = ex.noMax ? [] : h.filter((s) => s.volume > 0)
  if (!loaded.length) return { sessions: h, values: h.map((s) => s.bestReps), label: 'Best set (reps)', unit: 'reps', kind: 'reps' }
  if (loaded.every((s) => s.e1rm !== null)) return { sessions: loaded, values: loaded.map((s) => s.e1rm!), label: 'Estimated 1RM (kg)', unit: 'kg est. 1RM', kind: 'e1rm' }
  return { sessions: loaded, values: loaded.map((s) => s.score), label: 'Strength score', unit: 'strength score', kind: 'score' }
}
export const trendNote = (k: TrendKind) => k === 'e1rm' ? 'Estimated with the Epley formula from sets of 1-12 reps. Not a tested max.'
  : k === 'score' ? 'Combines weight and reps with the Epley formula. Some sets went above 12 reps, too many to estimate a 1RM from.' : ''

export interface Progress { exerciseId: string; name: string; from: number; to: number; pct: number; sessions: number; unit: string }
export function strengthProgress(workouts: Workout[], exs: ExMap, since: string): Progress[] {
  const ids = new Set(workouts.filter((w) => finished(w) && w.date >= since).flatMap((w) => w.exercises.map((e) => e.exerciseId)))
  const out: Progress[] = []
  for (const id of ids) {
    const ex = exs.get(id); if (!ex || ex.kind) continue
    const h = exerciseHistory(id, workouts, ex).filter((s) => s.date >= since)
    if (h.length < 2) continue
    const { values, unit } = strengthTrend(h, ex)
    if (values.length < 2) continue
    const from = values[0], to = Math.max(...values.slice(1).slice(-3))
    if (from > 0) out.push({ exerciseId: id, name: ex.name, from, to, pct: round(((to - from) / from) * 100, 1), sessions: values.length, unit })
  }
  return out.sort((a, b) => b.pct - a.pct)
}

/** Rough length of a planned day. A set takes about 45 seconds, cardio takes its own time. */
export const dayMinutes = (items: PlanItem[], exs: ExMap) => Math.round(sum(items.map((i) => i.sets * (i.restSec + (exs.get(i.exerciseId)?.minutes ? i.repMin * 60 : 45)))) / 60)

export const newSet = (kg: number, reps: number, kind: SetEntry['kind'] = 'work'): SetEntry =>
  ({ id: uid(), kg, reps, rir: null, rpe: null, kind, done: false, restSec: null, doneAt: null })
export function buildWorkoutExercise(ex: Exercise, item: Omit<PlanItem, 'id' | 'exerciseId'>, s: Suggestion): WorkoutExercise {
  return {
    id: uid(), exerciseId: ex.id, name: ex.name, notes: '', formOk: true,
    target: { sets: item.sets, repMin: item.repMin, repMax: item.repMax, restSec: item.restSec, rir: item.rir },
    sets: Array.from({ length: item.sets }, (_, i) => { const x = s.sets[Math.min(i, s.sets.length - 1)]; return newSet(x.kg, x.reps) }),
  }
}
/** Drops unlogged sets. Leaving out whole exercises is normal; only one that was started and cut short makes it partial. */
export function closeWorkout(w: Workout, now = Date.now()): Workout {
  const missed = w.exercises.some((e) => e.sets.some((s) => s.done) && e.sets.some((s) => s.kind === 'work' && !s.done && !s.skipped))
  const pausedMs = w.pausedMs + (w.pausedAt ? now - w.pausedAt : 0)
  return { ...w, status: missed ? 'partial' : 'completed', endedAt: now, pausedAt: null, pausedMs, exercises: w.exercises.map((e) => ({ ...e, sets: e.sets.filter((s) => s.done) })).filter((e) => e.sets.length) }
}

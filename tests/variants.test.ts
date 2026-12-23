import { describe, expect, it } from 'vitest'
import { EXERCISES } from '../src/data/exercises'
import { familyIds } from '../src/data/families'
import { planFromTemplate, SPLITS } from '../src/data/splits'
import type { Exercise, Profile, Workout } from '../src/db/types'
import { buildWorkoutExercise, closeWorkout, newSet, suggest, workSets } from '../src/engine/training'
import { followers, isDone, needs, repeats, tickAll, tickedTogether, untick, variants, varyRepeats } from '../src/engine/variants'

const exs = new Map<string, Exercise>(EXERCISES.map((e) => [e.id, e])), GYM = ['barbell', 'dumbbell', 'bench', 'machine', 'cable', 'pullup_bar', 'ez_bar', 'smith'] as Profile['equipment']
const me = (p: Partial<Profile> = {}) => ({ equipment: GYM, experience: 'intermediate' as const, trainingDays: 6, ...p })
const inc = { barbell: 2.5, dumbbell: 2, machine: 5, bodyweight: 1 } as never
const slot = (id: string, kg = 0, sets = 3) => { const ex = exs.get(id)!, t = { sets, repMin: 8, repMax: 10, restSec: 90, rir: 2 }, e = buildWorkoutExercise(ex, t, suggest(ex, t, [], inc, { today: '2026-12-23' })); return { ...e, sets: e.sets.map((s) => ({ ...s, kg })) } }
const wk = (id: string, at: number, ...es: ReturnType<typeof slot>[]): Workout => ({ id, name: 'Push', planId: null, dayId: null, date: '2026-12-20', startedAt: at, endedAt: at + 1, status: 'completed', pausedMs: 0, pausedAt: null, exercises: es, notes: '', bodyweight: 60, readiness: null })
const names = (l: Exercise[]) => l.map((e) => e.id)

describe('switching version', () => {
  it('families hold only real exercises of one kind, without repeats', () => {
    for (const f of familyIds) { expect(new Set(f).size).toBe(f.length); for (const id of f) { expect(exs.has(id), id).toBe(true); expect(exs.get(id)!.kind).toBeUndefined() } }
  })
  it('offers dumbbell bench for barbell bench and the other way round', () => {
    expect(names(variants(exs.get('bench')!, exs, me(), []))[0]).toBe('db_bench'); expect(names(variants(exs.get('db_bench')!, exs, me(), []))[0]).toBe('bench')
  })
  it('puts what was done most recently first, and the planned one before that', () => {
    const h = [wk('1', 1, tickAll(slot('machine_press', 40))), wk('2', 2, tickAll(slot('smith_bench', 40)))]
    expect(names(variants(exs.get('bench')!, exs, me(), h)).slice(0, 3)).toEqual(['smith_bench', 'machine_press', 'db_bench'])
    expect(names(variants(exs.get('db_bench')!, exs, me(), h, { from: 'bench' }))[0]).toBe('bench')
  })
  it('respects equipment, "never suggest" and what is already in the workout', () => {
    expect(names(variants(exs.get('bench')!, exs, me({ equipment: ['dumbbell', 'bench'] }), []))).toEqual(['db_bench', 'pushup'])
    expect(names(variants(exs.get('bench')!, exs, me({ skips: ['db_bench'] }), [], { exclude: ['machine_press'] }))[0]).toBe('smith_bench')
  })
})
describe('different versions of a repeated day', () => {
  const ppl = planFromTemplate(SPLITS.find((s) => s.id === 'ppl')!, me(), EXERCISES)
  it('makes A and B without touching the original plan', () => {
    const before = JSON.stringify(ppl), v = varyRepeats(ppl, exs, me()), at = (i: number) => v.days.find((d) => d.id === v.schedule[i])
    expect(JSON.stringify(ppl)).toBe(before); expect(repeats(ppl)).toHaveLength(3); expect(repeats(v)).toHaveLength(0)
    expect(v.schedule.map((_, i) => at(i)?.name)).toEqual(['Push A', 'Pull A', 'Legs A', undefined, 'Push B', 'Pull B', 'Legs B'])
    expect(at(0)!.id).toBe(ppl.days[0].id); expect(at(0)!.items).toEqual(ppl.days[0].items)
    for (const [a, b] of [[0, 4], [1, 5], [2, 6]]) { const x = at(a)!.items, y = at(b)!.items; expect(y).toHaveLength(x.length); expect(y.map((i) => i.sets)).toEqual(x.map((i) => i.sets)); y.forEach((i, n) => { expect(x.some((o) => o.exerciseId === i.exerciseId), i.exerciseId).toBe(false); expect(exs.get(i.exerciseId)!.muscle).toBe(exs.get(x[n].exerciseId)!.muscle) }) }
    expect(at(4)!.items[0].exerciseId).toBe('db_bench')
  })
  it('can change just one day, and handles three repeats and names that already end in a letter', () => {
    expect(varyRepeats(ppl, exs, me(), undefined, ppl.days[0].id).days.map((d) => d.name)).toEqual(['Push A', 'Push B', 'Pull', 'Legs'])
    const d = { ...ppl.days[0], name: 'Upper A' }, p = { ...ppl, days: [d], schedule: [d.id, null, d.id, null, d.id, null, null] }
    expect(varyRepeats(p, exs, me()).days.map((x) => x.name)).toEqual(['Upper A 1', 'Upper A 2', 'Upper A 3'])
  })
  it('keeps to the exercises someone picked, never uses skipped ones, and works for every split and equipment', () => {
    const p = me({ picks: ['bench'], skips: ['seated_row'] }), a = planFromTemplate(SPLITS.find((s) => s.id === 'ppl')!, p, EXERCISES), chest = varyRepeats(a, exs, p).days.flatMap((d) => d.items.map((i) => i.exerciseId)).filter((id) => exs.get(id)!.muscle === 'chest')
    expect(new Set(chest)).toEqual(new Set(['bench']))
    for (const s of SPLITS) for (const equipment of [GYM, ['dumbbell'], []] as Profile['equipment'][]) { const q = me({ equipment, skips: ['db_bench', 'plank'] }), v = varyRepeats(planFromTemplate(s, q, EXERCISES), exs, q)
      for (const d of v.days) { const ids = d.items.map((i) => i.exerciseId); expect(new Set(ids).size).toBe(ids.length); expect(ids).not.toContain('db_bench'); expect(v.schedule.every((x) => x === null || v.days.some((y) => y.id === x))).toBe(true) } }
  })
})
describe('ticking off', () => {
  it('marks every set done and can be undone', () => {
    const e = slot('bench', 50), t = tickAll(e, 5); expect(isDone(e)).toBe(false); expect(isDone(t)).toBe(true); expect(workSets(t)).toHaveLength(3); expect(tickedTogether(t)).toBe(true); const u = untick(t); expect(workSets(u)).toHaveLength(0); expect(u.sets.map((s) => [s.id, s.kg, s.reps])).toEqual(e.sets.map((s) => [s.id, s.kg, s.reps]))
  })
  it('keeps sets that were logged one by one and leaves warm-ups alone', () => {
    const e = slot('bench', 50); e.sets[0] = { ...e.sets[0], done: true, doneAt: 1 }; e.sets.unshift(newSet(20, 8, 'warmup')); const t = tickAll(e, 9)
    expect(t.sets.map((s) => s.doneAt)).toEqual([null, 1, 9, 9]); expect(tickedTogether(t)).toBe(false); expect(isDone(t)).toBe(true)
  })
  it('leaves a set that was skipped on purpose, but brings back a skipped exercise', () => {
    const e = slot('bench', 50); e.sets[2].skipped = true; expect(workSets(tickAll(e))).toHaveLength(2); expect(isDone(tickAll(e))).toBe(true)
    expect(workSets(tickAll({ ...e, skipped: true, sets: e.sets.map((s) => ({ ...s, skipped: true })) }))).toHaveLength(3)
  })
  it('asks for a weight only where there is one', () => {
    expect(needs(slot('bench'), exs.get('bench'))).toBe('kg'); expect(needs(slot('bench', 40), exs.get('bench'))).toBeNull(); expect(needs(slot('pushup'), exs.get('pushup'))).toBeNull(); expect(needs(slot('plank'), exs.get('plank'))).toBeNull(); expect(needs(slot('treadmill_run'), exs.get('treadmill_run'))).toBeNull()
  })
  it('carries an edit down only to the sets below that match', () => {
    const e = slot('bench', 50, 4); e.sets[2].reps = 6
    expect(followers(e, e.sets[0].id, 'kg')).toHaveLength(4); expect(followers(e, e.sets[0].id, 'reps')).toHaveLength(2); expect(followers(e, e.sets[3].id, 'kg')).toHaveLength(1)
    e.sets[0] = { ...e.sets[0], done: true, doneAt: 1 }; expect(followers(e, e.sets[0].id, 'kg')).toHaveLength(1)
  })
  it('does not call a workout partial because some exercises were left out', () => {
    const c = closeWorkout({ ...wk('x', 1, tickAll(slot('bench', 50)), slot('db_ohp')), status: 'active', endedAt: null }); expect(c.status).toBe('completed'); expect(c.exercises.map((e) => e.exerciseId)).toEqual(['bench'])
  })
})

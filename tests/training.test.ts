import { describe, expect, it } from 'vitest'
import { closeWorkout, e1rm, exerciseHistory, personalRecords, suggest, weekStreak, weeklyMuscleSets, workoutVolume, durationSec, newSet } from '../src/engine/training'
import { exs, inc, wk } from './helpers'
import { EXERCISES, MUSCLES } from '../src/data/exercises'
import { SPLITS, planFromTemplate, canDo } from '../src/data/splits'

const T = { sets: 3, repMin: 8, repMax: 12 }, today = '2026-06-10', bench = exs.get('bench')!
const s = (ws: ReturnType<typeof wk>[], ctx = {}, ex = bench, t = T) => suggest(ex, t, exerciseHistory(ex.id, ws, ex), inc, { today, ...ctx })

describe('progression', () => {
  it('starts without inventing a weight', () => expect(s([])).toMatchObject({ kind: 'start', sets: [{ kg: 0 }, {}, {}] }))
  it('increases after 12,12,12 with reserve', () => {
    const r = s([wk('2026-06-07', { bench: [[35, 12, 2], [35, 12, 2], [35, 12, 1]] })])
    expect(r.kind).toBe('increase'); expect(r.sets).toEqual([{ kg: 37.5, reps: 8 }, { kg: 37.5, reps: 8 }, { kg: 37.5, reps: 8 }])
  })
  it('does not increase on 30x12, 35x10, 35x8, and asks for one more rep', () => {
    const r = s([wk('2026-06-07', { bench: [[30, 12], [35, 10], [35, 8]] })])
    expect(r.kind).toBe('add_reps'); expect(r.sets).toEqual([{ kg: 30, reps: 12 }, { kg: 35, reps: 11 }, { kg: 35, reps: 8 }])
  })
  it('holds when reps were all-out, form broke, a set was missing, or readiness is low', () => {
    expect(s([wk('2026-06-07', { bench: [[35, 12, 0], [35, 12, 0], [35, 12, 0]] })]).kind).toBe('repeat')
    const w = wk('2026-06-07', { bench: [[35, 12, 2], [35, 12, 2], [35, 12, 2]] }); w.exercises[0].formOk = false
    expect(s([w]).kind).toBe('repeat')
    expect(s([wk('2026-06-07', { bench: [[35, 12, 2], [35, 12, 2]] })]).kind).not.toBe('increase')
    expect(s([wk('2026-06-07', { bench: [[35, 12, 2], [35, 12, 2], [35, 12, 2]] })], { readiness: 2 }).kind).toBe('repeat')
  })
  it('earns extra reps first when the next dumbbell is a big jump', () => {
    const r = s([wk('2026-06-07', { lat_raise: [[5, 20, 2], [5, 20, 2], [5, 20, 2]] })], {}, exs.get('lat_raise')!, { sets: 3, repMin: 12, repMax: 20 })
    expect(r.kind).toBe('add_reps'); expect(r.sets[0]).toEqual({ kg: 5, reps: 22 })
  })
  it('reduces after two short sessions and after a long break', () => {
    expect(s([wk('2026-06-04', { bench: [[50, 6], [50, 5], [50, 5]] }), wk('2026-06-07', { bench: [[50, 6], [50, 6], [50, 5]] })])).toMatchObject({ kind: 'reduce', sets: [{ kg: 45 }, {}, {}] })
    expect(s([wk('2026-05-01', { bench: [[50, 10], [50, 10], [50, 10]] })])).toMatchObject({ kind: 'reduce', sets: [{ kg: 45 }, {}, {}] })
  })
  it('suggests a deload after a real plateau', () =>
    expect(s(['2026-05-18', '2026-05-25', '2026-06-01', '2026-06-08'].map((d) => wk(d, { bench: [[50, 10], [50, 9], [50, 9]] }))).kind).toBe('deload'))
})
describe('metrics', () => {
  it('estimates 1RM only for 1-12 reps', () => { expect(e1rm(100, 10)).toBeCloseTo(133.3, 1); expect(e1rm(100, 1)).toBe(100); expect(e1rm(50, 15)).toBeNull() })
  it('sums volume, counting body weight and ignoring undone sets', () => {
    const w = wk('2026-06-07', { bench: [[30, 12], [35, 10], [35, 8]], pullup: [[0, 5]] }); w.exercises[0].sets.push(newSet(100, 10))
    expect(workoutVolume(w, exs)).toBe(990 + 300)
  })
  it('finds PRs but not on the first session', () => {
    const p = personalRecords([wk('2026-06-01', { bench: [[30, 10]] }), wk('2026-06-03', { bench: [[30, 11]] }), wk('2026-06-05', { bench: [[35, 8]] })], exs)
    expect(p.map((x) => x.type)).toEqual(['weight', 'e1rm'])
  })
  it('credits secondary muscles half a set', () => {
    const m = weeklyMuscleSets([wk('2026-06-08', { bench: [[30, 10], [30, 10]] })], exs, '2026-06-08')
    expect(m.chest).toEqual({ sets: 2, direct: 2, days: 1 }); expect(m.triceps.sets).toBe(1)
  })
  it('counts week streaks and tolerates the current week being unfinished', () => {
    const w = ['2026-05-25', '2026-05-27', '2026-06-01', '2026-06-03', '2026-06-08'].map((d) => wk(d, { bench: [[30, 10]] }))
    expect(weekStreak(w, today, 2)).toBe(2)
  })
  it('closes partial workouts and excludes paused time', () => {
    const w = wk('2026-06-07', { bench: [[30, 10]] }, { startedAt: 0, endedAt: null, status: 'paused', pausedAt: 600_000, pausedMs: 60_000 }); w.exercises[0].sets.push(newSet(30, 10))
    const c = closeWorkout(w, 900_000); expect(c.status).toBe('partial'); expect(c.exercises[0].sets).toHaveLength(1); expect(durationSec(c)).toBe(540)
  })
})
describe('library and plans', () => {
  it('covers every muscle with complete entries', () => {
    expect(new Set(EXERCISES.map((e) => e.id)).size).toBe(EXERCISES.length)
    for (const m of MUSCLES) expect(EXERCISES.filter((e) => e.muscle === m.id).length, m.id).toBeGreaterThanOrEqual(4)
    for (const e of EXERCISES) { expect(e.steps.length, e.id).toBeGreaterThan(1); expect(e.mistakes.length, e.id).toBeGreaterThan(1); expect(e.repMax, e.id).toBeGreaterThan(e.repMin); expect(e.secondary.every(Boolean) && e.equipment.every(Boolean), e.id).toBe(true) }
  })
  it('builds every split for full gym, dumbbells only and no equipment', () => {
    for (const t of SPLITS) for (const equipment of [['barbell', 'dumbbell', 'bench', 'machine', 'cable', 'pullup_bar', 'ez_bar'], ['dumbbell'], []] as never[][]) {
      t.days.flatMap((d) => d[1]).forEach((id) => expect(exs.has(id), id).toBe(true))
      const p = planFromTemplate(t, { equipment, experience: 'beginner', trainingDays: 4 }, EXERCISES)
      expect(p.schedule).toHaveLength(7); expect(p.schedule.filter(Boolean).length).toBeLessThanOrEqual(4)
      for (const d of p.days) { expect(d.items.length, `${t.id} ${d.name}`).toBeGreaterThanOrEqual(2); d.items.forEach((i) => expect(canDo(exs.get(i.exerciseId)!, equipment)).toBe(true)) }
    }
  })
})

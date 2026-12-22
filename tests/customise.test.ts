import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, getSettings, saveSettings, setChoice } from '../src/db/db'
import { buildBackup, parseBackup, restoreBackup } from '../src/db/backup'
import { DEFAULT_SETTINGS, type LiftPrefs, type Muscle, type Plan } from '../src/db/types'
import { computeTargets, energyStatus, kcalBand, paceRange, suggestBuffer } from '../src/engine/nutrition'
import { ask, EXAMPLES, findExercise, insights, type CoachCtx } from '../src/engine/coach'
import { e1rm, exerciseHistory, personalRecords, strengthProgress, strengthTrend, suggest, unitOf, weeklyMuscleSets, workoutVolume, dayMinutes } from '../src/engine/training'
import { EQUIPMENT, EXERCISES, MUSCLES, searchScore } from '../src/data/exercises'
import { canDo, itemFor, leftOut, MAX_ITEMS, planFromTemplate, SPLITS, substitutes } from '../src/data/splits'
import { addDays, dayKey } from '../src/util'
import { exs, food, foods, inc, profile, wk } from './helpers'

const today = dayKey(), ORIGINAL = `bench incline_bench db_bench db_incline machine_press pushup incline_pushup chest_dip cable_fly pec_deck db_fly deadlift bb_row db_row seated_row machine_row lat_pulldown pullup chinup inverted_row backpack_row table_row prone_w backpack_curl towel_curl pullover towel_row ohp db_ohp machine_ohp lat_raise cable_lat_raise rear_fly face_pull reverse_pec pike_pushup arnold_press bb_curl ez_curl db_curl incline_curl hammer_curl cable_curl preacher_curl band_curl pushdown overhead_ext cable_overhead skullcrusher close_bench bench_dip diamond_pushup wrist_curl reverse_curl farmer_carry dead_hang squat front_squat goblet_squat leg_press hack_squat leg_ext lunge split_squat bw_squat rdl db_rdl lying_curl seated_curl nordic sl_hinge hip_thrust glute_bridge kickback step_up abductor standing_calf seated_calf db_calf bw_calf plank side_plank crunch cable_crunch leg_raise dead_bug mountain_climber bb_shrug db_shrug upright_row neck_flexion neck_extension`.split(' ')
const ctx = (o: Partial<CoachCtx> = {}): CoachCtx => ({ today, hour: 13, profile: profile(), calc: computeTargets(profile(), 60), workouts: [], foodLogs: [], body: [], recovery: [], plan: null, exs, foods, settings: DEFAULT_SETTINGS, ...o })
const logs = (n: number, kcal: number, p = 110, from = 1) => Array.from({ length: n }, (_, i) => food(addDays(today, -i - from), kcal, p))

describe('safety buffer', () => {
  const plain = computeTargets(profile(), 60), buf = computeTargets(profile({ kcalBuffer: 300 }), 60)
  it('raises the shown target and leaves the goal alone', () => {
    expect(plain).toMatchObject({ buffer: 0, goalKcal: plain.targets.kcal }); expect(buf.goalKcal).toBe(plain.goalKcal); expect(buf.targets.kcal).toBe(plain.targets.kcal + 300)
    expect(buf.targets.protein).toBe(plain.targets.protein); expect(buf.surplus).toBe(plain.surplus); expect(buf.weeklyKg).toBe(plain.weeklyKg)
    const t = buf.targets; expect(Math.abs(t.protein * 4 + t.carbs * 4 + t.fat * 9 - t.kcal)).toBeLessThan(10)
  })
  it('is limited to 0-1000 and ignores damaged values', () => {
    for (const [v, want] of [[5000, 1000], [-200, 0], [NaN, 0], ['x', 0], [null, 0]] as [never, number][]) expect(computeTargets(profile({ kcalBuffer: v }), 60).buffer).toBe(want)
  })
  it('is off for weight loss and for calories set by hand', () => {
    expect(computeTargets(profile({ kcalBuffer: 300, targetWeightKg: 75 }), 90)).toMatchObject({ mode: 'lose', buffer: 0, noBuffer: 'lose' })
    const m = computeTargets(profile({ kcalBuffer: 300, overrides: { kcal: 3000 } }), 60); expect(m).toMatchObject({ buffer: 0, noBuffer: 'manual', goalKcal: 3000 }); expect(m.targets.kcal).toBe(3000)
  })
  it('never calls missing only the buffer undereating', () => {
    const c = computeTargets(profile({ kcalBuffer: 800 }), 60), G = c.goalKcal, get = (k: number) => insights(ctx({ calc: c, foodLogs: logs(6, k) })).filter((i) => i.area === 'nutrition').map((i) => i.id)
    expect(G / c.targets.kcal).toBeLessThan(0.8)
    expect(get(G)).toEqual(['food_ok']); expect(get(c.targets.kcal)).toEqual(['food_ok']); expect(get(G * 0.8)).toContain('kcal'); expect(get(c.targets.kcal * 1.2)).toContain('kcal')
    const b = kcalBand(c); expect(G).toBeGreaterThan(b.lo); expect(c.targets.kcal).toBeLessThan(b.hi); expect(kcalBand(plain).hi).toBeCloseTo(plain.goalKcal * 1.1)
    expect(ask('what should i eat now', ctx({ calc: c, foodLogs: [food(today, G + 20, 200)] })).text).toContain('buffer')
  })
  it('says how far today is from surplus', () => {
    const m = buf.maintenance
    expect(energyStatus(m - 400, buf)).toMatchObject({ reached: false, text: expect.stringContaining('401 kcal to go') }); expect(energyStatus(m + 1, buf).reached).toBe(true)
    expect(energyStatus(buf.goalKcal, buf).text).toContain('the rest is buffer'); expect(energyStatus(m - 1, computeTargets(profile({ targetWeightKg: 75 }), 90)).text).not.toContain('surplus')
  })
  it('suggests a buffer from the usual shortfall, only with 5 full days', () => {
    const G = plain.goalKcal, s = suggestBuffer(logs(5, G - 260), plain, today)!
    expect(s).toMatchObject({ kcal: 250, shortfall: 260, days: 5 }); expect(suggestBuffer(logs(4, G - 260), plain, today)).toBeNull(); expect(suggestBuffer(logs(8, G), plain, today)).toBeNull()
    expect(suggestBuffer([...logs(4, G - 260), food(addDays(today, -6), 300), food(today, G - 900)], plain, today)).toBeNull()
    // After accepting it, the same old days must not push it higher.
    const c = computeTargets(profile({ kcalBuffer: 250 }), 60); expect(suggestBuffer(logs(5, G - 260), c, today, today)).toBeNull(); expect(suggestBuffer(logs(6, G - 10), c, today, addDays(today, -6))).toBeNull()
    expect(suggestBuffer(logs(6, c.targets.kcal), c, today, addDays(today, -6))!.kcal).toBe(0)
    expect(suggestBuffer(logs(6, 1500), computeTargets(profile({ overrides: { kcal: 3000 } }), 60), today)).toBeNull()
  })
  it('warns about fast fat gain at the full target', () => {
    expect(plain.fastGain).toBe(false); const c = computeTargets(profile({ kcalBuffer: 600 }), 60); expect(c.fastGain).toBe(true); expect(c.warnings.join()).toContain('fat')
    expect(computeTargets(profile({ kcalBuffer: 100 }), 60).fastGain).toBe(false)
  })
})
describe('pace and protein', () => {
  it('uses the chosen pace within safe caps', () => {
    const c = computeTargets(profile({ weeklyPace: 0.3 }), 60); expect(c.weeklyKg).toBe(0.3); expect(c.surplus).toBe(330)
    expect(computeTargets(profile({ weeklyPace: 5 }), 60).weeklyKg).toBe(paceRange(60, 'gain')[1]); expect(paceRange(60, 'gain')).toEqual([0.1, 0.45]); expect(paceRange(120, 'gain')[1]).toBe(0.5); expect(paceRange(200, 'lose')[1]).toBe(0.75)
    const l = computeTargets(profile({ weeklyPace: 0.4, targetWeightKg: 75 }), 90); expect(l.weeklyKg).toBe(-0.4); expect(l.surplus).toBe(-440)
  })
  it('never takes a chosen pace below resting burn, and ignores it at maintenance', () => {
    const c = computeTargets(profile({ weeklyPace: 0.75, targetWeightKg: 80, gender: 'female', activity: 'sedentary', steps: 2000, age: 50 }), 110)
    expect(c.goalKcal).toBeGreaterThanOrEqual(c.bmr - 10); expect(Math.abs(c.weeklyKg)).toBeLessThan(0.75); expect(c.warnings.join()).toContain('resting burn')
    expect(computeTargets(profile({ weeklyPace: 0.4, targetWeightKg: 60 }), 60).surplus).toBe(0); expect(computeTargets(profile({ weeklyPace: 0.4, age: 16, targetWeightKg: 50 }), 70).mode).toBe('maintain')
  })
  it('scales protein, with limits, and grams set by hand still win', () => {
    expect(computeTargets(profile({ proteinPerKg: 2.2 }), 60).targets.protein).toBe(132); expect(computeTargets(profile({ proteinPerKg: 9 }), 60).perKg).toBe(2.4)
    expect(computeTargets(profile({ proteinPerKg: 2.2, overrides: { protein: 100 } }), 60).targets.protein).toBe(100)
  })
})

const GYM = ['barbell', 'dumbbell', 'bench', 'machine', 'cable', 'pullup_bar', 'ez_bar'] as never[]
const ids = (p: Plan) => p.days.flatMap((d) => d.items.map((i) => i.exerciseId)), muscle = (id: string) => exs.get(id)!.muscle
describe('my exercises', () => {
  const picks = ['smith_bench', 'cable_fly', 'pushup', 'close_pulldown', 'tbar_row', 'hack_squat', 'farmer_carry'], skips = ['squat', 'rdl', 'db_ohp', 'plank', 'pushdown']
  for (const t of SPLITS) for (const equipment of [GYM, []]) for (const trainingDays of [2, 4, 6]) it(`${t.name}, ${equipment.length ? 'gym' : 'no equipment'}, ${trainingDays} days`, () => {
    const me = { equipment, experience: 'beginner' as const, trainingDays, picks, skips }, p = planFromTemplate(t, me, EXERCISES), all = ids(p)
    for (const id of picks) expect(all, id).toContain(id)
    expect(leftOut(p, me, EXERCISES)).toEqual([])
    const with_ = new Set(picks.map(muscle))
    for (const id of all) { expect(skips).not.toContain(id); if (with_.has(muscle(id))) expect(picks, id).toContain(id); else expect(canDo(exs.get(id)!, equipment), id).toBe(true) }
    for (const d of p.days) { expect(d.items.length).toBeGreaterThan(0); expect(d.items.length).toBeLessThanOrEqual(MAX_ITEMS); expect(new Set(d.items.map((i) => i.exerciseId)).size).toBe(d.items.length); for (const i of d.items) expect(i.sets).toBeLessThanOrEqual(5) }
    expect(p.schedule.filter(Boolean).length).toBeLessThanOrEqual(trainingDays)
  })
  it('keeps the original plans when nothing is picked', () => {
    for (const t of SPLITS) { const p = planFromTemplate(t, profile({ experience: 'intermediate', trainingDays: 6 }), EXERCISES); expect(p.days.map((d) => d.items.map((i) => i.exerciseId))).toEqual(t.days.map((d) => d[1])) }
  })
  it('copes with one pick, too many picks, cardio picks and unknown ids', () => {
    const one = planFromTemplate(SPLITS[4], profile({ trainingDays: 5, picks: ['bench'] }), EXERCISES).days[0].items; expect(one.map((i) => i.exerciseId)).toEqual(['bench']); expect(one[0].sets).toBe(5)
    const many = EXERCISES.filter((e) => e.muscle === 'chest' && !e.kind).map((e) => e.id), me = profile({ picks: many }), p = planFromTemplate(SPLITS[0], me, EXERCISES)
    for (const d of p.days) expect(d.items.length).toBeLessThanOrEqual(MAX_ITEMS); expect(leftOut(p, me, EXERCISES).length).toBeGreaterThan(0)
    const c = planFromTemplate(SPLITS[1], profile({ picks: ['treadmill_run', 'pigeon', 'gone'] }), EXERCISES), run = c.days.flatMap((d) => d.items).find((i) => i.exerciseId === 'treadmill_run')!
    expect(ids(c)).toContain('pigeon'); expect(ids(c)).toContain('squat'); expect(run).toMatchObject({ sets: 1, repMin: 15, repMax: 40, restSec: 0, rir: 0 })
  })
  it('puts picks first in swap lists and drops skipped ones, even without the equipment', () => {
    const s = substitutes(exs.get('bench')!, EXERCISES, GYM, [], { picks: ['smith_bench', 'cable_fly', 'squat'], skips: ['db_bench'] }).map((e) => e.id)
    expect(new Set(s.slice(0, 2))).toEqual(new Set(['smith_bench', 'cable_fly'])); expect(s).not.toContain('db_bench'); expect(s).not.toContain('squat')
    expect(s.every((id) => !exs.get(id)!.kind)).toBe(true); expect(substitutes(exs.get('treadmill_run')!, EXERCISES, ['cardio']).every((e) => e.kind === 'cardio')).toBe(true)
  })
  it('applies default rest and reps only where they make sense', () => {
    const pref: LiftPrefs = { restCompound: 180, restIsolation: 60, repsCompound: [4, 6], repsIsolation: null }, it_ = (id: string) => itemFor(exs.get(id)!, 3, pref)
    expect(it_('bench')).toMatchObject({ repMin: 4, repMax: 6, restSec: 180 }); expect(it_('lat_raise')).toMatchObject({ repMin: 12, repMax: 20, restSec: 60 })
    expect(it_('pushup')).toMatchObject({ repMin: 8, repMax: 20 }); expect(it_('plank')).toMatchObject({ repMin: 30, repMax: 60 }); expect(it_('treadmill_run').restSec).toBe(0)
    expect(planFromTemplate(SPLITS[1], profile(), EXERCISES, pref).days[0].items[0]).toMatchObject({ exerciseId: 'bench', repMin: 4, repMax: 6, restSec: 180 })
  })
})

describe('older installs and backups', () => {
  beforeEach(async () => { for (const t of db.tables) await t.clear() })
  it('opens an old profile with the same targets and plans as before', async () => {
    const old = profile(); for (const k of ['kcalBuffer', 'bufferSince', 'weeklyPace', 'proteinPerKg', 'picks', 'skips']) expect(old).not.toHaveProperty(k)
    expect(computeTargets(old, 60).targets).toEqual({ kcal: 2460, protein: 108, fat: 68, carbs: 354, fibre: 34, water: 2400 })
    await db.kv.put({ key: 'settings', value: { activePlanId: 'p1', theme: 'light', barKg: 15 } }); expect(await getSettings()).toEqual({ ...DEFAULT_SETTINGS, activePlanId: 'p1', theme: 'light', barKg: 15 })
  })
  it('restores a backup made before these options, then keeps new choices in the next one', async () => {
    const w = wk('2026-06-01', { bench: [[30, 12, 2]] }), file = { app: 'fitme', schema: 1, exportedAt: '2026-06-01T00:00:00Z', tables: { profile: [profile()], workouts: [w], kv: [{ key: 'settings', value: { theme: 'light', barKg: 15 } }] } }
    await restoreBackup(parseBackup(JSON.stringify(file)), 'replace'); expect(await db.workouts.toArray()).toEqual([w]); expect(await db.profile.get('me')).toEqual(profile()); expect((await getSettings()).homeHidden).toEqual([])
    await setChoice('bench', 'pick'); await setChoice('squat', 'skip'); await setChoice('bench', 'skip'); await setChoice('rdl', 'pick'); await setChoice('squat', null); await saveSettings({ homeHidden: ['weight'] })
    expect(await db.profile.get('me')).toMatchObject({ picks: ['rdl'], skips: ['bench'] })
    const b = await buildBackup(false); for (const t of db.tables) await t.clear(); await restoreBackup(parseBackup(JSON.stringify(b)), 'replace')
    expect(await db.profile.get('me')).toMatchObject({ picks: ['rdl'], skips: ['bench'] }); expect((await getSettings()).homeHidden).toEqual(['weight'])
  })
  it('survives damaged choices', () => { expect(() => planFromTemplate(SPLITS[0], profile({ picks: 'x' as never, skips: null as never }), EXERCISES)).not.toThrow() })
})

describe('exercise library', () => {
  it('keeps every original id and has no duplicates', () => {
    expect(ORIGINAL).toHaveLength(92); for (const id of ORIGINAL) expect(exs.has(id), id).toBe(true)
    expect(EXERCISES.length).toBeGreaterThanOrEqual(400); expect(new Set(EXERCISES.map((e) => e.id)).size).toBe(EXERCISES.length)
    const key = EXERCISES.map((e) => e.name.toLowerCase().replace(/[^a-z0-9]/g, '')); expect(key.filter((k, i) => key.indexOf(k) !== i)).toEqual([])
    const steps = EXERCISES.map((e) => e.steps.join()); expect(steps.filter((k, i) => steps.indexOf(k) !== i)).toEqual([])
  })
  it('has valid muscles, equipment and complete entries', () => {
    const M = new Set<string>(MUSCLES.map((m) => m.id)), E = new Set<string>(EQUIPMENT.map((e) => e.id))
    for (const e of EXERCISES) {
      expect(M.has(e.muscle), e.id).toBe(true); expect(e.secondary.every((m) => M.has(m) && m !== e.muscle), e.id).toBe(true); expect(new Set(e.secondary).size, e.id).toBe(e.secondary.length)
      expect(e.equipment.length > 0 && e.equipment.every((x) => E.has(x)), e.id).toBe(true); expect(['compound', 'isolation'], e.id).toContain(e.category); expect(e.level, e.id).toBeTruthy()
      expect(e.sets >= 1 && e.sets <= 6 && e.repMin >= 1 && e.repMax > e.repMin && e.repMax <= 90, e.id).toBe(true)
      expect(e.steps.length, e.id).toBeGreaterThanOrEqual(2); expect(e.mistakes.length, e.id).toBeGreaterThanOrEqual(2); expect([...e.steps, ...e.mistakes].every((s) => s.trim().length > 3 && !s.includes("|")), e.id).toBe(true)
      if (e.bwFactor !== undefined) expect(e.bwFactor > 0.2 && e.bwFactor <= 1, e.id).toBe(true); if (e.minutes) expect(e.timed).toBe(true); if (e.kind === 'cardio') expect(e.timed, e.id).toBe(true)
    }
    for (const m of M) expect(EXERCISES.filter((e) => e.muscle === m && !e.kind).length, m).toBeGreaterThanOrEqual(10); for (const q of E) expect(EXERCISES.filter((e) => e.equipment.includes(q as never)).length, q).toBeGreaterThanOrEqual(5)
  })
  it('finds exercises by common names, spellings and shorthand', () => {
    const top = (q: string, n = 8) => EXERCISES.map((e) => ({ e, s: searchScore(e, q) })).filter((x) => x.s).sort((a, b) => b.s - a.s).slice(0, n).map((x) => x.e.id)
    for (const [q, id] of [['pull ups', 'pullup'], ['pullup', 'pullup'], ['push-ups', 'pushup'], ['press up', 'pushup'], ['military press', 'ohp'], ['rdl', 'rdl'], ['db bench', 'db_bench'], ['kb swing', 'kb_swing'], ['skipping', 'jump_rope'], ['running', 'treadmill_run'], ['farmers walk', 'farmer_carry'], ['hex bar', 'trap_bar_deadlift'], ['side delt', 'lat_raise'], ['tbar row', 'tbar_row'], ['hyperextension', 'back_extension'], ['french press', 'overhead_ext'], ['glutes band', 'band_walk'], ['child pose', 'child_pose'], ['smith squat', 'smith_squat']] as const) expect(top(q), q).toContain(id)
    expect(top('bench press', 1)[0]).toMatch(/bench/); expect(top('zzz')).toEqual([])
  })
  it('keeps cardio and stretches out of muscle sets, volume, strength and 1RM', () => {
    const ws = ['2026-06-01', '2026-06-03'].map((d, i) => wk(d, { treadmill_run: [[0, 20 + i * 5]], cat_cow: [[0, 10 + i]], hamstring_stretch: [[0, 30 + i]], bench: [[40, 8]] }))
    const m = weeklyMuscleSets(ws, exs, '2026-06-01'); expect(Object.keys(m).sort()).toEqual(['chest', 'shoulders', 'triceps'] as Muscle[]); expect(workoutVolume(ws[0], exs)).toBe(320)
    expect(strengthProgress(ws, exs, '2026-05-01').map((p) => p.exerciseId)).toEqual(['bench']); expect(personalRecords(ws, exs).map((p) => p.exerciseId)).toEqual(['treadmill_run'])
    const run = exs.get('treadmill_run')!, h = exerciseHistory(run.id, ws, run); expect(h[1].e1rm).toBeNull(); expect(strengthTrend(h, run)).toMatchObject({ kind: 'time', unit: 'min', values: [20, 25] })
    expect(suggest(run, run, h, inc, { today: '2026-06-20' })).toMatchObject({ kind: 'repeat', sets: [{ kg: 0, reps: 25 }] }); expect(unitOf(run)).toBe('min'); expect(dayMinutes([itemFor(run)], exs)).toBe(15)
  })
  it('claims no 1RM for explosive lifts but tracks their weight', () => {
    const ws = [wk('2026-06-01', { power_clean: [[40, 3]] }), wk('2026-06-05', { power_clean: [[45, 3]] })], ex = exs.get('power_clean')!, h = exerciseHistory(ex.id, ws, ex)
    expect(e1rm(40, 3)).not.toBeNull(); expect(h.every((s) => s.e1rm === null)).toBe(true); expect(strengthTrend(h, ex)).toMatchObject({ kind: 'weight', values: [40, 45] })
  })
  it('still understands coach questions with the bigger library', () => {
    const c = ctx({ workouts: [wk(addDays(today, -2), { bench: [[30, 12]] })] })
    for (const q of EXAMPLES.filter((q) => !q.includes('bench'))) expect(findExercise(q, c)?.id, q).toBeUndefined()
    expect(findExercise('last bench press', c)!.id).toBe('bench'); expect(findExercise('should I increase my squat', c)!.id).toMatch(/squat/)
  })
})

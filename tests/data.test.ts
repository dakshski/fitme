import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, getSettings, saveSettings, upsertDay } from '../src/db/db'
import { buildBackup, parseBackup, restoreBackup, snapDb, takeSnapshot, workoutsCsv, wipeAll } from '../src/db/backup'
import { loadDemo, removeDemo } from '../src/db/demo'
import { computeTargets } from '../src/engine/nutrition'
import { ask, EXAMPLES, findExercise, insights, type CoachCtx } from '../src/engine/coach'
import { planFromTemplate, SPLITS } from '../src/data/splits'
import { EXERCISES } from '../src/data/exercises'
import { DEFAULT_SETTINGS } from '../src/db/types'
import { addDays, dayKey } from '../src/util'
import { body, exs, food, foods, profile, wk } from './helpers'

beforeEach(async () => { for (const t of db.tables) await t.clear(); await snapDb.snaps.clear() })
const plan = planFromTemplate(SPLITS[1], profile(), EXERCISES), today = dayKey()
const ctx = (o: Partial<CoachCtx> = {}): CoachCtx => ({ today, hour: 13, profile: profile(), calc: computeTargets(profile(), 60), workouts: [], foodLogs: [], body: [], recovery: [], plan, exs, foods, settings: DEFAULT_SETTINGS, ...o })

describe('storage', () => {
  it('round-trips a backup exactly', async () => {
    await db.profile.put(profile()); await db.workouts.put(wk('2026-06-01', { bench: [[30, 12, 2]] })); await db.foodLogs.put(food('2026-06-01', 500)); await saveSettings({ barKg: 15 })
    const a = await buildBackup(false); await wipeAll(); expect(await db.workouts.count()).toBe(0)
    await restoreBackup(parseBackup(JSON.stringify(a)), 'replace'); expect((await buildBackup(false)).tables).toEqual(a.tables); expect((await getSettings()).barKg).toBe(15)
  })
  it('rejects bad files without touching data, and skips broken rows', async () => {
    await db.profile.put(profile())
    for (const bad of ['nope', '{}', '{"app":"fitme","schema":99,"tables":{}}', '{"app":"fitme","schema":1,"tables":{}}']) expect(() => parseBackup(bad)).toThrow()
    const b = await buildBackup(false); b.tables.workouts = [wk('2026-06-01', { bench: [[30, 12]] }), { id: 'x', date: 'garbage' }]
    expect(parseBackup(JSON.stringify(b))).toMatchObject({ skipped: 1, counts: { workouts: 1 } }); expect(await db.profile.count()).toBe(1)
  })
  it('merge keeps local rows', async () => {
    await db.bodyLogs.put(body('2026-06-01', 60)); await db.profile.put(profile()); const b = await buildBackup(false)
    await db.bodyLogs.put(body('2026-06-01', 61)); b.tables.bodyLogs.push(body('2026-06-02', 62)); await restoreBackup(parseBackup(JSON.stringify(b)), 'merge')
    expect((await db.bodyLogs.toArray()).map((x) => x.weight)).toEqual([61, 62])
  })
  it('keeps only the newest snapshots', async () => { await db.profile.put(profile()); for (let i = 0; i < 9; i++) await takeSnapshot('t'); expect(await snapDb.snaps.count()).toBe(7) })
  it('merges partial day entries', async () => { await upsertDay(db.bodyLogs, '2026-06-01', { weight: 60 }); await upsertDay(db.bodyLogs, '2026-06-01', { waist: 78 }); expect(await db.bodyLogs.get('2026-06-01')).toMatchObject({ weight: 60, waist: 78 }) })
  it('escapes CSV', () => { const w = wk('2026-06-01', { bench: [[30, 12, 2]] }); w.name = 'Push, "A"'; w.exercises[0].notes = '=1+1'; const c = workoutsCsv([w]); expect(c).toContain('"Push, ""A"""'); expect(c).toContain("'=1+1") })
  it('adds demo data without overwriting yours, and removes only demo data', async () => {
    const mine = addDays(today, -10); await db.bodyLogs.put(body(mine, 99)); await db.workouts.put(wk(mine, { bench: [[30, 12]] }))
    await loadDemo({ profile: profile(), plan, targets: ctx().calc.targets, exs, foods, settings: DEFAULT_SETTINGS })
    expect(await db.workouts.count()).toBeGreaterThan(15); expect((await db.bodyLogs.get(mine))!.weight).toBe(99)
    await removeDemo(); expect(await db.workouts.count()).toBe(1); expect(await db.bodyLogs.count()).toBe(1); expect(await db.foodLogs.count()).toBe(0)
  })
})
describe('coach', () => {
  const days = (n: number, f: (d: string, i: number) => unknown) => Array.from({ length: n }, (_, i) => f(addDays(today, -i - 1), i))
  it('says nothing alarming with no data and answers every example', () => {
    expect(insights(ctx())).toEqual([]); for (const q of EXAMPLES) expect(ask(q, ctx()).text.length, q).toBeGreaterThan(10)
  })
  it('detects low calories and protein', () => { const ids = insights(ctx({ foodLogs: days(6, (d) => food(d, 1700, 60)) as never })).map((i) => i.id); expect(ids).toContain('kcal'); expect(ids).toContain('protein') })
  it('detects plateau, chest/back imbalance and poor sleep', () => {
    const workouts = days(12, (_, i) => wk(addDays(today, -i * 3 - 1), { bench: [[50, 10], [50, 10], [50, 9]], db_incline: [[20, 10], [20, 10]] })) as never
    const ids = insights(ctx({ workouts, recovery: days(5, (d) => ({ date: d, sleepHours: 5 })) as never })).map((i) => i.id)
    expect(ids).toEqual(expect.arrayContaining(['plateau_bench', 'pushpull', 'recovery']))
  })
  it('treats pain as pain and respects a price limit', () => {
    const c = ctx({ foodLogs: [food(today, 1000, 40)] })
    expect(ask('my shoulder hurts', c).text).toContain('cannot diagnose'); expect(ask('chest pain when I bench', c).text).toContain('medical help')
    expect(ask('what number of sets for chest', c).text).not.toContain('diagnose')
    const a = ask('cheap high protein dinner under 30 rupees', c), prices = a.bullets!.map((b) => Number(b.match(/₹(\d+)/)![1]))
    expect(a.text).toContain('dinner'); expect(prices.length).toBeGreaterThan(1); expect(Math.max(...prices)).toBeLessThanOrEqual(30)
    expect(ask('quick lunch ideas', c).text).toContain('lunch')
  })
  it('answers from stored data', () => {
    const c = ctx({ workouts: [wk(addDays(today, -2), { bench: [[30, 12], [35, 10]], lat_pulldown: [[40, 10]] })], foodLogs: [food(today, 1000, 40)] })
    expect(ask('What did I lift during my last chest workout?', c).bullets![0]).toContain('30 kg × 12, 35 kg × 10')
    expect(ask('How much protein do I still need today?', c).text).toContain('68 g'); expect(ask('last bench press', c).text).toContain('35 kg × 10')
    expect(ask('what should i eat now', c).bullets!.length).toBeGreaterThan(1); expect(findExercise('should i increase my bench press', c)!.id).toBe('bench')
    expect(ask('what did I lift for pulldowns', c).text).toContain('Lat pulldown')
  })
})

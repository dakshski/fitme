import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { command, COMMAND_EXAMPLES, type Change, type CommandResult } from '../src/engine/command'
import { ask, EXAMPLES } from '../src/engine/coach'
import { computeTargets } from '../src/engine/nutrition'
import { DEFAULT_SETTINGS, type Plan } from '../src/db/types'
import { planFromTemplate, SPLITS } from '../src/data/splits'
import { DOW } from '../src/util'
import { exs, foods, profile } from './helpers'

const make = (id: string, days = 4) => planFromTemplate(SPLITS.find((s) => s.id === id)!, profile({ trainingDays: days }), [...exs.values()])
const ul = make('ul'), ppl = make('ppl', 6), today = '2026-12-23' // a Wednesday
const run = (q: string, plan: Plan | null = ul, p = {}) => command(q, { plan, exs, profile: profile(p), today })
const week = (p: Plan) => p.schedule.map((s, i) => `${DOW[i]}:${p.days.find((d) => d.id === s)?.name ?? '-'}`).filter((x) => !x.endsWith('-')).join(' ')
const ok = (r: CommandResult | null): Change => { if (r?.kind !== 'change') throw new Error(JSON.stringify(r)); return r }
const day = (r: Change, name: string) => r.plan.days.find((d) => d.name === name)!.items.map((i) => i.exerciseId)
const item = (r: Change, id: string) => r.plan.days.flatMap((d) => d.items).find((i) => i.exerciseId === id)!

describe('changing the week', () => {
  it.each([
    ['Move Monday to Saturday', 'Tue:Lower A Thu:Upper B Fri:Lower B Sat:Upper A'],
    ['can you please move my monday workout to sunday?', 'Tue:Lower A Thu:Upper B Fri:Lower B Sun:Upper A'],
    ['move Lower A to wednesday', 'Mon:Upper A Wed:Lower A Thu:Upper B Fri:Lower B'],
    ['move thrusday to satuday', 'Mon:Upper A Tue:Lower A Fri:Lower B Sat:Upper B'],
    ['move tomorrow to sunday', 'Mon:Upper A Tue:Lower A Fri:Lower B Sun:Upper B'],
    ['swap monday and thursday', 'Mon:Upper B Tue:Lower A Thu:Upper A Fri:Lower B'],
    ['Swap Upper A with Lower B', 'Mon:Lower B Tue:Lower A Thu:Upper B Fri:Upper A'],
    ['make friday a rest day', 'Mon:Upper A Tue:Lower A Thu:Upper B'], ['take friday off', 'Mon:Upper A Tue:Lower A Thu:Upper B'], ['remove lower b', 'Mon:Upper A Tue:Lower A Thu:Upper B'], ['swap friday with rest', 'Mon:Upper A Tue:Lower A Thu:Upper B'],
    ["I can't train on Tuesday", 'Mon:Upper A Wed:Lower A Thu:Upper B Fri:Lower B'], ['i have an exam on friday', 'Mon:Upper A Tue:Lower A Thu:Upper B Sat:Lower B'],
    ['I can only train Mon, Wed and Fri', 'Mon:Upper A Wed:Lower A Fri:Upper B'], ['train 3 days a week', 'Mon:Upper A Wed:Lower A Fri:Upper B'],
    ['train monday to friday', 'Mon:Upper A Tue:Lower A Wed:Upper B Thu:Lower B Fri:Upper A'], ['only train on weekends', 'Sat:Upper A Sun:Lower A'],
    ['set saturday to Lower A', 'Mon:Upper A Tue:Lower A Thu:Upper B Fri:Lower B Sat:Lower A'], ['push everything back by one day', 'Tue:Upper A Wed:Lower A Fri:Upper B Sat:Lower B'],
  ])('%s', (q, want) => { const r = ok(run(q)); expect(week(r.plan)).toBe(want); expect(r.plan.days).toEqual(ul.days) })
  it('says when a workout drops out of the week', () => { expect(ok(run('make friday a rest day')).notes.join()).toContain('Lower B is no longer in your week'); expect(ok(run('train 3 days a week')).notes.join()).toContain('Lower B no longer fits') })
  it('asks when a name fits more than one day, and each option works', () => {
    const r = run('move leg day to saturday'); if (r?.kind !== 'question') throw new Error('no question'); expect(r.options.map((o) => o.label)).toEqual(['Lower A (Tuesday)', 'Lower B (Friday)'])
    expect(week(ok(run(r.options[1].say)).plan)).toBe('Mon:Upper A Tue:Lower A Thu:Upper B Sat:Lower B')
    const p = run('move push to thursday', ppl); if (p?.kind !== 'question') throw new Error('no question'); expect(week(ok(run(p.options[1].say, ppl)).plan)).toBe('Mon:Push Tue:Pull Wed:Legs Thu:Push Sat:Pull Sun:Legs')
  })
})
describe('changing exercises', () => {
  it('adds with sets, to the day named', () => {
    expect(day(ok(run('add plank to thursday')), 'Upper B')).toContain('plank'); expect(day(ok(run('add curls to thursday')), 'Upper B')).toContain('db_curl')
    const r = ok(run('Add 4 sets of 12-15 face pulls to Monday')); expect(item(r, 'face_pull')).toMatchObject({ sets: 4, repMin: 12, repMax: 15 })
    const two = ok(run('add squat to monday and thursday')); expect(day(two, 'Upper A')).toContain('squat'); expect(day(two, 'Upper B')).toContain('squat')
    expect(week(ok(run('add cardio on sunday')).plan)).toBe('Mon:Upper A Tue:Lower A Thu:Upper B Fri:Lower B Sun:Cardio')
  })
  it('chooses a pick, and never a skipped one, when only a muscle is named', () => {
    expect(day(ok(run('add biceps on thursday', ul, { picks: ['cable_curl'] })), 'Upper B')).toContain('cable_curl')
    const r = ok(run('add biceps on thursday', ul, { skips: ['bb_curl'] })); expect(day(r, 'Upper B')).not.toContain('bb_curl')
  })
  it('removes, swaps, moves and reorders', () => {
    expect(day(ok(run('Remove plank')), 'Lower A')).not.toContain('plank'); expect(day(ok(run('remove bench')), 'Upper A')).toEqual(['bb_row', 'db_ohp', 'lat_pulldown', 'db_curl', 'pushdown'])
    expect(day(ok(run('Swap bench press for dumbbell press')), 'Upper A')[0]).toBe('db_bench'); expect(day(ok(run('do dips instead of pushdown')), 'Upper A')).toContain('chest_dip')
    const a = ok(run('replace barbell row with something else')); expect(day(a, 'Upper A')).not.toContain('bb_row'); expect(day(a, 'Upper A')).toHaveLength(6)
    const m = ok(run('move plank to thursday')); expect(day(m, 'Lower A')).not.toContain('plank'); expect(day(m, 'Upper B')).toContain('plank'); expect(day(ok(run('put rdl first')), 'Lower A')[0]).toBe('rdl')
  })
  it('sets sets, reps and rest', () => {
    expect(item(ok(run('Make squats 4 sets of 6-8')), 'squat')).toMatchObject({ sets: 4, repMin: 6, repMax: 8, restSec: 150 }); expect(item(ok(run('bench 5x5')), 'bench')).toMatchObject({ sets: 5, repMin: 5, repMax: 5 })
    expect(item(ok(run('rest 2 minutes for squats')), 'squat')).toMatchObject({ sets: 3, restSec: 120 }); expect(item(ok(run('add one more set to squats')), 'squat').sets).toBe(4)
    expect(item(ok(run('make squats 4x8 and rest 90 seconds')), 'squat')).toMatchObject({ sets: 4, repMin: 8, restSec: 90 }); expect(ok(run('set everything on monday to 4 sets')).lines).toHaveLength(6)
  })
  it('does several things at once, or none of them', () => {
    const r = ok(run('move monday to saturday, then add plank to thursday')); expect(week(r.plan)).toContain('Sat:Upper A'); expect(day(r, 'Upper B')).toContain('plank')
    const bad = run('remove plank and add blorbo to monday'); expect(bad).toMatchObject({ kind: 'problem' }); expect((bad as { text: string }).text).toContain('Nothing was changed')
  })
})
describe('limits', () => {
  it('leaves questions, chest pain and small talk to the coach', () => { for (const q of [...EXAMPLES, 'hello', 'my knee hurts', 'chest pain remove squats', 'tell me my last bench press', '', '   ']) expect(run(q), q).toBeNull() })
  it('explains instead of guessing', () => {
    for (const q of ['delete everything', 'bench 100 sets', 'add 5 kg to bench', 'remove xyzzy', 'make me strong', 'change upper a to push', 'replace upper a with cardio', 'make legs 2 times a week', 'train 9 days a week', 'move wednesday to friday', 'increase calories by 200']) expect(run(q)?.kind, q).toBe('problem')
    expect(run('remove plank', null)).toMatchObject({ kind: 'problem' }); expect(ok(run('my knee hurts, remove squats')).notes.join()).toContain('doctor')
  })
  it('every example shown in the app works', () => { for (const q of COMMAND_EXAMPLES) { const r = run(q); expect(r && (r.kind === 'change' || /already/.test((r as { text: string }).text)), q).toBe(true) } })
  it('never crashes, touches the saved plan or produces a broken one', () => {
    const before = JSON.stringify([ul, ppl]); let seed = 7; const rnd = (n: number) => { seed = (seed * 16807) % 2147483647; return seed % n }
    const W = 'move swap add remove make set put rest train only replace change more fewer first last on to for with and from of instead not monday tue wednesday friday sat today tomorrow upper lower a b push pull leg day week every everything 3 5x5 10-12 sets reps 90 sec min bench squat curls plank cardio chest abs row press , ; . \' - ( [ \\ * $& week busy off'.split(' ')
    for (let i = 0; i < 4000; i++) {
      const plan = i % 2 ? ul : ppl, q = Array.from({ length: 1 + rnd(9) }, () => W[rnd(W.length)]).join(' '), r = run(q, plan); if (r?.kind !== 'change') continue
      const ids = new Set(r.plan.days.map((d) => d.id)); expect(r.plan.schedule, q).toHaveLength(7); expect(r.plan.schedule.every((s) => s === null || ids.has(s)), q).toBe(true); expect(r.plan.id).toBe(plan.id)
      for (const d of r.plan.days) { expect(new Set(d.items.map((x) => x.exerciseId)).size, q).toBe(d.items.length); for (const x of d.items) expect(exs.has(x.exerciseId) && x.sets >= 1 && x.sets <= 12 && x.repMin >= 1 && x.repMin <= x.repMax && x.repMax <= 300 && x.restSec >= 0 && x.restSec <= 600, q).toBe(true) }
    }
    expect(JSON.stringify([ul, ppl])).toBe(before)
  })
  it('the coach still answers its own questions', () => { const c = { today, hour: 13, profile: profile(), calc: computeTargets(profile(), 60), workouts: [], foodLogs: [], body: [], recovery: [], plan: ul, exs, foods, settings: DEFAULT_SETTINGS }; expect(ask('What should I train today?', c).text).toContain('rest day') })
  it('puts one kind of workout on named days, with different exercises when asked', () => {
    const three = make('ppl', 3), before = JSON.stringify(three), w = (t: string, p = three) => ok(run(t, p)) // Mon Push, Wed Pull, Fri Legs
    for (const t of ['different push on thursday', 'I will do a different push on monday then on thursday', 'push on monday and a different push on thursday', 'do a different push on Monday and Thursday']) {
      const r = w(t), day = (i: number) => r.plan.days.find((d) => d.id === r.plan.schedule[i])!
      expect(week(r.plan), t).toBe('Mon:Push A Wed:Pull Thu:Push B Fri:Legs'); expect(day(0).items).toEqual(three.days[0].items); expect(day(3).items[0].exerciseId).not.toBe(day(0).items[0].exerciseId)
    }
    expect(week(w('push on thursday').plan)).toBe('Mon:Push Wed:Pull Thu:Push Fri:Legs'); expect(week(w('do push on monday and thursday').plan)).toBe('Mon:Push Wed:Pull Thu:Push Fri:Legs')
    expect(week(w('different push on friday').plan)).toBe('Mon:Push A Wed:Pull Fri:Push B'); expect(w('different push on friday').notes.join()).toContain('Legs is no longer in your week')
    expect(week(w('different push on thursday', make('ppl', 5)).plan)).toBe('Mon:Push A Tue:Pull Wed:Legs Thu:Push B Sat:Pull'); expect(JSON.stringify(three)).toBe(before)
    expect(run('should i do push on monday and thursday', three)).toBeNull()
  })
})

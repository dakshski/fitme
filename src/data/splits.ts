import type { Equipment, Exercise, LiftPrefs, Muscle, Plan, PlanDay, PlanItem, Profile } from '../db/types'
import { uid } from '../util'

export interface SplitTemplate { id: string; name: string; blurb: string; perWeek: string; days: [string, string[]][]; week: (number | null)[] }
export const SPLITS: SplitTemplate[] = [
  { id: 'full', name: 'Full Body', perWeek: '3 days', blurb: 'Each muscle three times a week. The best start for beginners and busy weeks.',
    days: [['Full Body A', ['squat', 'bench', 'seated_row', 'lat_raise', 'lying_curl', 'plank']],
      ['Full Body B', ['rdl', 'db_ohp', 'lat_pulldown', 'leg_press', 'db_curl', 'pushdown']],
      ['Full Body C', ['goblet_squat', 'db_incline', 'db_row', 'hip_thrust', 'standing_calf', 'cable_crunch']]],
    week: [0, null, 1, null, 2, null, null] },
  { id: 'ul', name: 'Upper Lower', perWeek: '4 days', blurb: 'Each muscle twice a week with three rest days. A strong default for growth.',
    days: [['Upper A', ['bench', 'bb_row', 'db_ohp', 'lat_pulldown', 'db_curl', 'pushdown']],
      ['Lower A', ['squat', 'rdl', 'leg_press', 'lying_curl', 'standing_calf', 'plank']],
      ['Upper B', ['db_incline', 'seated_row', 'lat_raise', 'pullup', 'hammer_curl', 'overhead_ext']],
      ['Lower B', ['leg_press', 'hip_thrust', 'split_squat', 'seated_curl', 'seated_calf', 'cable_crunch']]],
    week: [0, 1, null, 2, 3, null, null] },
  { id: 'ppl', name: 'Push Pull Legs', perWeek: '3 to 6 days', blurb: 'Groups muscles that work together. Run it once or twice a week.',
    days: [['Push', ['bench', 'db_incline', 'db_ohp', 'lat_raise', 'pushdown', 'overhead_ext']],
      ['Pull', ['lat_pulldown', 'bb_row', 'seated_row', 'face_pull', 'db_curl', 'hammer_curl']],
      ['Legs', ['squat', 'rdl', 'leg_press', 'lying_curl', 'standing_calf', 'cable_crunch']]],
    week: [0, 1, 2, null, 0, 1, 2] },
  { id: 'arnold', name: 'Arnold Split', perWeek: '6 days', blurb: 'Chest with back, then shoulders with arms, then legs. High volume, for experienced lifters.',
    days: [['Chest & Back', ['bench', 'db_incline', 'pullup', 'bb_row', 'cable_fly', 'pullover']],
      ['Shoulders & Arms', ['ohp', 'lat_raise', 'bb_curl', 'skullcrusher', 'incline_curl', 'pushdown']],
      ['Legs', ['squat', 'rdl', 'leg_press', 'lying_curl', 'standing_calf', 'leg_raise']]],
    week: [0, 1, 2, 0, 1, 2, null] },
  { id: 'bro', name: 'Bro Split', perWeek: '5 days', blurb: 'One main muscle a day. Simple, but each muscle is trained directly only once a week.',
    days: [['Chest', ['bench', 'db_incline', 'pec_deck', 'cable_fly', 'pushup']],
      ['Back', ['lat_pulldown', 'bb_row', 'seated_row', 'pullover', 'db_shrug']],
      ['Shoulders', ['db_ohp', 'lat_raise', 'rear_fly', 'face_pull', 'plank']],
      ['Legs', ['squat', 'leg_press', 'rdl', 'lying_curl', 'standing_calf']],
      ['Arms', ['bb_curl', 'pushdown', 'hammer_curl', 'overhead_ext', 'wrist_curl', 'cable_crunch']]],
    week: [0, 1, 2, 3, 4, null, null] },
]

export const canDo = (ex: Exercise, have: Equipment[]) =>
  ex.equipment.every((e) => e === 'bodyweight' || have.includes(e))

export type Choices = Pick<Profile, 'picks' | 'skips'>
/** Tolerates profiles from before these fields existed, or with damaged ones. */
export const choices = (p: Choices) => { const set = (x: unknown) => new Set<string>(Array.isArray(x) ? x : []), skips = set(p.skips), picks = set(p.picks); for (const s of skips) picks.delete(s); return { picks, skips } }

/** Same muscle, picks first, then same category and simpler lifts. A picked exercise is offered whatever the equipment list says. */
export function substitutes(ex: Exercise, all: Exercise[], have: Equipment[], exclude: string[] = [], mine: Choices = {}): Exercise[] {
  const { picks, skips } = choices(mine)
  return all
    .filter((x) => !x.hidden && x.id !== ex.id && x.kind === ex.kind && (x.muscle === ex.muscle || ex.kind === 'cardio') && (picks.has(x.id) || canDo(x, have)) && !skips.has(x.id) && !exclude.includes(x.id))
    .map((x) => ({ x, s: (picks.has(x.id) ? -20 : 0) + (x.category === ex.category ? 0 : 3) + (x.level === 'advanced' ? 2 : 0) + (!!x.timed === !!ex.timed ? 0 : 2) + (!!x.noMax === !!ex.noMax ? 0 : 3) + (x.bwFactor && !ex.bwFactor ? 1 : 0) }))
    .sort((a, b) => a.s - b.s).map((r) => r.x)
}

export const restFor = (ex: Exercise, pref?: LiftPrefs) =>
  ex.kind ? (ex.kind === 'cardio' && ex.sets < 2 ? 0 : 30)
    : (ex.category === 'compound' ? pref?.restCompound : pref?.restIsolation) ?? (ex.category === 'compound' ? (ex.repMax <= 10 ? 150 : 120) : ex.timed ? 60 : 75)
/** Your rep range applies only where you can pick the weight: not to holds, cardio, explosive or bodyweight moves. */
export const repsFor = (ex: Exercise, pref?: LiftPrefs): [number, number] =>
  (ex.kind || ex.timed || ex.noMax || ex.bwFactor || ex.equipment.every((e) => e === 'bodyweight') ? null : ex.category === 'compound' ? pref?.repsCompound : pref?.repsIsolation) ?? [ex.repMin, ex.repMax]
export const itemFor = (ex: Exercise, sets = ex.sets, pref?: LiftPrefs): PlanItem => {
  const [repMin, repMax] = repsFor(ex, pref)
  return { id: uid(), exerciseId: ex.id, sets, repMin, repMax, restSec: restFor(ex, pref), rir: ex.kind ? 0 : ex.category === 'compound' ? 2 : 1 }
}

/** Where a pick can go when no day of the split trains its muscle directly. */
const NEAR: Record<Muscle, Muscle[]> = {
  chest: ['shoulders', 'triceps'], back: ['biceps', 'shoulders'], shoulders: ['chest', 'triceps', 'back'], biceps: ['back'], triceps: ['chest', 'shoulders'], forearms: ['biceps', 'back'],
  quads: ['hamstrings', 'glutes'], hamstrings: ['quads', 'glutes'], glutes: ['hamstrings', 'quads'], calves: ['quads', 'hamstrings'], abs: ['quads', 'back'], neck_traps: ['back', 'shoulders'],
}
/** Longest day a plan is filled to with your picks. Cardio and stretching can add two more. */
export const MAX_ITEMS = 8

export function planFromTemplate(t: SplitTemplate, profile: Pick<Profile, 'equipment' | 'experience' | 'trainingDays'> & Choices, all: Exercise[], pref?: LiftPrefs): Plan {
  const byId = new Map(all.map((e) => [e.id, e])), { picks, skips } = choices(profile)
  // Trim the template week to the number of days the user can actually train.
  let left = Math.max(1, profile.trainingDays)
  const week = (t.id === 'ppl' && profile.trainingDays <= 3 ? [0, null, 1, null, 2, null, null]
    : t.id === 'ppl' && profile.trainingDays === 5 ? [0, 1, 2, null, 0, 1, null] : t.week).map((i) => (i === null || left-- <= 0 ? null : i))
  const trained = (d: number) => week.includes(d)

  const mine = new Map<Muscle, Exercise[]>(), extras: Exercise[] = []
  for (const id of picks) { const e = byId.get(id); if (!e || e.hidden) continue; if (e.kind) extras.push(e); else mine.set(e.muscle, [...(mine.get(e.muscle) ?? []), e]) }

  // Muscles with picks: every slot goes to a pick, unused ones first, starting with the days that are actually scheduled.
  const slots = t.days.flatMap(([, ids], day) => ids.map((id, at) => ({ day, at, ex: byId.get(id) })))
  const chosen = new Map<string, Exercise>(), bonus = new Map<string, number>(), dayIds = t.days.map(() => new Set<string>())
  for (const [m, list] of mine) {
    const own = slots.filter((s) => s.ex?.muscle === m).sort((a, b) => Number(trained(b.day)) - Number(trained(a.day))), used = new Map<string, number>()
    const place = (s: (typeof own)[number], e: Exercise) => { chosen.set(`${s.day}:${s.at}`, e); dayIds[s.day].add(e.id); used.set(e.id, (used.get(e.id) ?? 0) + 1) }
    for (const s of own) if (s.ex && picks.has(s.ex.id)) place(s, s.ex)
    for (const s of own) {
      if (chosen.has(`${s.day}:${s.at}`)) continue
      const best = list.filter((e) => !dayIds[s.day].has(e.id)).map((e) => ({ e, s: (used.get(e.id) ?? 0) * 10 + (e.category === s.ex!.category ? 0 : 1) })).sort((a, b) => a.s - b.s)[0]
      if (best) place(s, best.e)
      else bonus.set(`${s.day}:${m}`, (bonus.get(`${s.day}:${m}`) ?? 0) + 1) // fewer picks than slots: more sets of what you do
    }
  }

  const lists = t.days.map(([, ids], day) => {
    const out: string[] = []
    ids.forEach((id, at) => {
      const ex = byId.get(id); if (!ex) return
      let pick: Exercise | undefined = chosen.get(`${day}:${at}`)
      if (!pick && !mine.has(ex.muscle)) {
        const tooHard = profile.experience === 'beginner' && ex.level === 'advanced'
        pick = canDo(ex, profile.equipment) && !tooHard && !skips.has(id) && !ex.hidden ? ex : substitutes(ex, all, profile.equipment, [...out, ...ids], profile)[0]
      }
      if (pick && !out.includes(pick.id)) out.push(pick.id)
    })
    return out
  })
  // Picks that found no slot join the shortest day that trains the same muscle, or a related one.
  const hits = (d: number, ms: Muscle[]) => lists[d].some((id) => ms.includes(byId.get(id)!.muscle))
  for (const [m, list] of mine) for (const e of list) {
    if (lists.some((l) => l.includes(e.id))) continue
    const room = lists.map((_, d) => d).filter((d) => lists[d].length < MAX_ITEMS), live = room.filter(trained)
    const pool = [live.filter((d) => hits(d, [m])), room.filter((d) => hits(d, [m])), live.filter((d) => hits(d, NEAR[m])), room.filter((d) => hits(d, NEAR[m])), live].find((x) => x.length)
    const d = pool?.sort((a, b) => lists[a].length - lists[b].length)[0]
    if (d === undefined) continue
    const at = lists[d].findLastIndex((id) => byId.get(id)!.muscle === m)
    lists[d].splice(at < 0 ? lists[d].length : at + 1, 0, e.id)
  }
  // Cardio and stretching go last, spread over the week.
  for (const e of extras) {
    const n = (d: number) => lists[d].filter((id) => byId.get(id)!.kind).length, d = lists.map((_, i) => i).filter((i) => trained(i) && n(i) < 2).sort((a, b) => n(a) - n(b))[0]
    if (d !== undefined) lists[d].push(e.id)
  }

  const days: PlanDay[] = t.days.map(([name], day) => ({ id: uid(), name, items: lists[day].map((id, i) => {
    const ex = byId.get(id)!
    if (ex.kind) return itemFor(ex, ex.sets, pref)
    const extra = profile.experience !== 'beginner' && i < 2 && ex.category === 'compound' ? 1 : 0, key = `${day}:${ex.muscle}`, more = Math.min(bonus.get(key) ?? 0, 2)
    if (more) bonus.set(key, bonus.get(key)! - more)
    return itemFor(ex, Math.max(ex.sets, Math.min(5, ex.sets + extra + more)), pref)
  }) }))
  const schedule = week.map((i) => (i === null ? null : days[i].id)), now = Date.now()
  return { id: uid(), name: t.name, split: t.id, days, schedule, createdAt: now, updatedAt: now }
}
/** Picks that a plan has no room for. */
export const leftOut = (plan: Plan, profile: Choices, all: Exercise[]) => { const { picks } = choices(profile), inPlan = new Set(plan.days.flatMap((d) => d.items.map((i) => i.exerciseId))); return all.filter((e) => picks.has(e.id) && !e.hidden && !inPlan.has(e.id)) }

export const recommendSplit = (days: number, exp: Profile['experience']): string =>
  days <= 3 ? 'full' : days === 4 ? 'ul' : exp === 'beginner' ? 'ul' : 'ppl'

import type { Equipment, Exercise, Plan, PlanDay, PlanItem, Profile } from '../db/types'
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

/** Same muscle, prefer same category, prefer simpler lifts for beginners. */
export function substitutes(ex: Exercise, all: Exercise[], have: Equipment[], exclude: string[] = []): Exercise[] {
  return all
    .filter((x) => !x.hidden && x.id !== ex.id && x.muscle === ex.muscle && canDo(x, have) && !exclude.includes(x.id))
    .map((x) => ({ x, s: (x.category === ex.category ? 0 : 3) + (x.level === 'advanced' ? 2 : 0) + (!!x.timed === !!ex.timed ? 0 : 2) + (x.bwFactor && !ex.bwFactor ? 1 : 0) }))
    .sort((a, b) => a.s - b.s).map((r) => r.x)
}

export const restFor = (ex: Exercise) => (ex.category === 'compound' ? (ex.repMax <= 10 ? 150 : 120) : ex.timed ? 60 : 75)
export const itemFor = (ex: Exercise, sets = ex.sets): PlanItem => ({
  id: uid(), exerciseId: ex.id, sets, repMin: ex.repMin, repMax: ex.repMax, restSec: restFor(ex), rir: ex.category === 'compound' ? 2 : 1,
})

export function planFromTemplate(t: SplitTemplate, profile: Pick<Profile, 'equipment' | 'experience' | 'trainingDays'>, all: Exercise[]): Plan {
  const byId = new Map(all.map((e) => [e.id, e]))
  const days: PlanDay[] = t.days.map(([name, ids]) => {
    const used: string[] = []
    for (const id of ids) {
      const ex = byId.get(id)
      if (!ex) continue
      const tooHard = profile.experience === 'beginner' && ex.level === 'advanced'
      const pick = canDo(ex, profile.equipment) && !tooHard ? ex : substitutes(ex, all, profile.equipment, [...used, ...ids])[0]
      if (pick && !used.includes(pick.id)) used.push(pick.id)
    }
    return { id: uid(), name, items: used.map((id, i) => {
      const ex = byId.get(id)!
      const extra = profile.experience !== 'beginner' && i < 2 && ex.category === 'compound' ? 1 : 0
      return itemFor(ex, ex.sets + extra)
    }) }
  })
  // Trim the template week to the number of days the user can actually train.
  let left = Math.max(1, profile.trainingDays)
  const week = t.id === 'ppl' && profile.trainingDays <= 3 ? [0, null, 1, null, 2, null, null]
    : t.id === 'ppl' && profile.trainingDays === 5 ? [0, 1, 2, null, 0, 1, null] : t.week
  const schedule = week.map((i) => (i === null || left-- <= 0 ? null : days[i].id))
  const now = Date.now()
  return { id: uid(), name: t.name, split: t.id, days, schedule, createdAt: now, updatedAt: now }
}

export const recommendSplit = (days: number, exp: Profile['experience']): string =>
  days <= 3 ? 'full' : days === 4 ? 'ul' : exp === 'beginner' ? 'ul' : 'ppl'

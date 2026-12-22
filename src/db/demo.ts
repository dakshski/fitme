import type { BodyLog, FoodLog, Plan, Profile, RecoveryLog, Workout } from './types'
import { db } from './db'
import { RECIPES } from '../data/recipes'
import { addDays, dayKey, fromKey, round, uid } from '../util'
import { buildWorkoutExercise, closeWorkout, exerciseHistory, planDayFor, suggest, type ExMap } from '../engine/training'
import { mealName, resolveMeal, generateMealPlan, type FoodMap } from '../engine/planner'
import type { Targets, Settings } from './types'

/** Eight weeks of clearly flagged example data. Never overwrites a day you logged yourself. */
export async function loadDemo(a: { profile: Profile; plan: Plan; targets: Targets; exs: ExMap; foods: FoodMap; settings: Settings }) {
  const today = dayKey(), start = addDays(today, -56), rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647) })()
  const workouts: Workout[] = [], body: BodyLog[] = [], rec: RecoveryLog[] = [], food: FoodLog[] = []
  const w0 = a.profile.weightKg - 2.2
  const meals = generateMealPlan({ profile: a.profile, targets: a.targets, foods: a.foods, start, days: 7, budgetPerDay: a.profile.monthlyBudget / 30, seed: 3 })
  for (let i = 0; i < 56; i++) {
    const date = addDays(start, i), day = planDayFor(a.plan, date)
    if (day && rnd() > 0.12) {
      const t0 = fromKey(date).getTime() + 6 * 36e5
      const w: Workout = { id: uid(), name: day.name, planId: a.plan.id, dayId: day.id, date, startedAt: t0, endedAt: null, status: 'active', pausedMs: 0, pausedAt: null, notes: '', bodyweight: round(w0 + i * 0.04, 1), readiness: { sleep: 4, energy: 4, soreness: 2, score: 4 }, sample: true, exercises: [] }
      let t = t0
      w.exercises = day.items.flatMap((it) => {
        const ex = a.exs.get(it.exerciseId); if (!ex) return []
        const h = exerciseHistory(ex.id, workouts, ex), s = suggest(ex, it, h, a.settings.increments, { today: date })
        const we = buildWorkoutExercise(ex, it, s), first = ex.bwFactor || ex.timed || ex.kind ? 0 : ex.category === 'compound' ? (ex.equipment.includes('dumbbell') ? 12.5 : 35) : ex.equipment.includes('dumbbell') ? 7.5 : 20
        we.sets = we.sets.map((x, n) => { t += 150000; return { ...x, kg: h.length ? x.kg : first, reps: Math.max(1, (h.length ? x.reps : it.repMin + 1) - (n > 1 && rnd() > 0.7 ? 1 : 0) + (rnd() > 0.55 ? 1 : 0)), rir: 2, rpe: 8, done: true, restSec: it.restSec, doneAt: t } })
        return [we]
      })
      workouts.push(closeWorkout(w, t + 60000))
    }
    if (rnd() > 0.3) body.push({ date, weight: round(w0 + i * 0.04 + (rnd() - 0.5) * 0.9, 1), ...(i % 14 === 0 ? { waist: round(78 + i * 0.01, 1), chest: round(92 + i * 0.03, 1), arms: round(30 + i * 0.012, 1), thighs: round(52 + i * 0.02, 1) } : {}), sample: true })
    rec.push({ date, sleepHours: round(6.4 + rnd() * 1.8, 1), sleepQuality: 3 + Math.round(rnd() * 2), waterMl: 2000 + Math.round(rnd() * 5) * 250, steps: 5000 + Math.round(rnd() * 5000), soreness: 1 + Math.round(rnd() * 2), energy: 3 + Math.round(rnd()), readiness: 3 + Math.round(rnd()), sample: true })
    for (const m of meals.days[i % 7]?.meals ?? []) {
      if (rnd() < 0.08) continue
      const r = RECIPES.find((x) => x.id === m.recipeId)!, x = resolveMeal(r, m.scale, m.swaps, a.foods)
      food.push({ id: uid(), date, slot: m.slot, name: mealName(r, m.swaps, a.foods), foodId: null, recipeId: r.id, grams: x.grams, label: `${m.scale}× portion`, ...x.macros, cost: x.cost, at: fromKey(date).getTime(), sample: true })
    }
  }
  await db.transaction('rw', [db.workouts, db.bodyLogs, db.recovery, db.foodLogs], async () => {
    const real = new Set((await db.foodLogs.toArray()).map((f) => f.date)), realW = new Set((await db.workouts.toArray()).map((w) => w.date))
    const b = new Set(await db.bodyLogs.toCollection().primaryKeys()), r = new Set(await db.recovery.toCollection().primaryKeys())
    await db.workouts.bulkAdd(workouts.filter((w) => !realW.has(w.date))); await db.foodLogs.bulkAdd(food.filter((f) => !real.has(f.date)))
    await db.bodyLogs.bulkAdd(body.filter((x) => !b.has(x.date))); await db.recovery.bulkAdd(rec.filter((x) => !r.has(x.date)))
  })
}
export const removeDemo = () => db.transaction('rw', [db.workouts, db.bodyLogs, db.recovery, db.foodLogs], async () => {
  for (const t of [db.workouts, db.bodyLogs, db.recovery, db.foodLogs]) await (t as typeof db.workouts).filter((x) => !!x.sample).delete()
})
export const demoCount = async () => (await db.workouts.filter((w) => !!w.sample).count()) + (await db.foodLogs.filter((w) => !!w.sample).count())

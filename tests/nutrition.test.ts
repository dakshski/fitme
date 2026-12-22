import { describe, expect, it } from 'vitest'
import { computeTargets, measuredMaintenance } from '../src/engine/nutrition'
import { currentWeight, gainRate, reviewTrend, weeklyAverages } from '../src/engine/body'
import { adapt, alternatives, dayPlanTotals, foodOk, generateMealPlan, groceryList, mealName, resolveMeal, slotsFor } from '../src/engine/planner'
import { RECIPES, SWAPS } from '../src/data/recipes'
import { FOODS } from '../src/data/foods'
import { addDays } from '../src/util'
import { body, food, foods, profile } from './helpers'

describe('targets', () => {
  it('follows Mifflin-St Jeor and gains slowly', () => {
    const c = computeTargets(profile(), 60)
    expect(c.bmr).toBe(Math.round(600 + 1093.75 - 100 + 5)); expect(c.mode).toBe('gain')
    expect(c.surplus).toBeGreaterThanOrEqual(150); expect(c.surplus).toBeLessThanOrEqual(450)
    expect(c.targets.protein).toBe(108); const t = c.targets
    expect(Math.abs(t.protein * 4 + t.carbs * 4 + t.fat * 9 - t.kcal)).toBeLessThan(10)
  })
  it('respects overrides and moves with body weight', () => {
    expect(computeTargets(profile({ overrides: { kcal: 3000, protein: 120 } }), 60).targets).toMatchObject({ kcal: 3000, protein: 120 })
    expect(computeTargets(profile(), 66).targets.kcal).toBeGreaterThan(computeTargets(profile(), 60).targets.kcal)
  })
  it('never prescribes a deficit to minors or lean users', () => {
    expect(computeTargets(profile({ age: 16, targetWeightKg: 50 }), 70).mode).toBe('maintain')
    expect(computeTargets(profile({ targetWeightKg: 50 }), 60).mode).toBe('maintain')
    expect(computeTargets(profile({ targetWeightKg: 75 }), 90).mode).toBe('lose')
  })
  it('measures maintenance only with enough data', () => {
    const t = '2026-06-30', f = Array.from({ length: 20 }, (_, i) => food(addDays(t, -i - 1), 2600)), b = Array.from({ length: 10 }, (_, i) => body(addDays(t, -i * 2), 62 - (i * 2 * 0.25) / 7))
    expect(measuredMaintenance(f, b, t)!.kcal).toBeCloseTo(2325, -1); expect(measuredMaintenance(f.slice(0, 5), b, t)).toBeNull()
  })
})
describe('body trend', () => {
  const t = '2026-06-30', line = (r: number) => Array.from({ length: 14 }, (_, i) => body(addDays(t, -i * 2), 62 - (i * 2 * r) / 7))
  it('uses averages and regression', () => {
    expect(currentWeight([body('2026-06-01', 50), body('2026-06-29', 61), body('2026-06-30', 62)], 1)).toBe(61.5)
    expect(weeklyAverages([body('2026-06-29', 61), body('2026-06-30', 62)])).toEqual([{ week: '2026-06-29', avg: 61.5, n: 2 }])
    expect(gainRate(line(0.25), t)!.perWeek).toBeCloseTo(0.25, 1); expect(gainRate(line(0.25).slice(0, 3), t)).toBeNull()
  })
  it('flags slow, fast, wrong-way and on-track', () => {
    expect(reviewTrend(line(0.05), t, 0.25)).toMatchObject({ status: 'slow', kcalChange: 150 }); expect(reviewTrend(line(0.6), t, 0.25).status).toBe('fast')
    expect(reviewTrend(line(-0.2), t, 0.25).status).toBe('wrongway'); expect(reviewTrend(line(0.24), t, 0.25).status).toBe('ontrack'); expect(reviewTrend([], t, 0.25).status).toBe('nodata')
  })
})
describe('food data', () => {
  it('has unique ids, sane macros and valid references', () => {
    expect(new Set(FOODS.map((f) => f.id)).size).toBe(FOODS.length)
    for (const f of FOODS) {
      if (f.id === 'cocoa') continue // USDA uses cocoa-specific energy factors
      // Atwater check: energy should roughly match macros (fibre and cocoa/coffee make this loose).
      const k = f.p * 4 + f.c * 4 + f.f * 9; expect(f.kcal / k, `${f.id} ${f.kcal} vs ${k}`).toBeGreaterThan(0.7); expect(f.kcal / k, f.id).toBeLessThan(1.3)
      expect(f.servings.every((s) => s.g > 0), f.id).toBe(true)
    }
    for (const r of RECIPES) { expect(r.slots.every(Boolean), r.id).toBe(true); for (const i of r.ingredients) expect(foods.has(i.foodId), `${r.id}:${i.foodId}`).toBe(true) }
    for (const [k, v] of Object.entries(SWAPS)) { expect(foods.has(k), k).toBe(true); v.forEach((s) => expect(foods.has(s.to), s.to).toBe(true)) }
  })
})
describe('planner', () => {
  const run = (p = profile(), budgetPerDay = 200) => { const targets = computeTargets(p, p.weightKg).targets; return { targets, plan: generateMealPlan({ profile: p, targets, foods, start: '2026-06-01', budgetPerDay }) } }
  it('hits calories and protein within budget', () => {
    const { plan, targets } = run()
    expect(plan.days).toHaveLength(7)
    for (const d of plan.days) { const t = dayPlanTotals(d.meals, foods); expect(Math.abs(t.macros.kcal - targets.kcal) / targets.kcal).toBeLessThan(0.08); expect(t.macros.p).toBeGreaterThan(targets.protein * 0.9); expect(t.cost).toBeLessThanOrEqual(205) }
  })
  it('never breaks diet or allergy rules', () => {
    for (const p of [profile({ diet: 'vegan' }), profile({ allergies: ['peanut', 'gluten'] }), profile({ allergies: ['milk'], diet: 'eggetarian' }), profile({ allergies: ['soy'], dislikes: ['paneer'] })])
      for (const d of run(p).plan.days) for (const m of d.meals) for (const i of resolveMeal(RECIPES.find((r) => r.id === m.recipeId)!, m.scale, m.swaps, foods).ingredients) expect(foodOk(i.food, p), `${m.recipeId}: ${i.food.name}`).toBe(true)
  })
  it('works for a hostel with no kitchen, and admits when the budget is impossible', () => {
    const { plan } = run(profile({ facilities: ['mess'], prepMinutes: 10 })); expect(plan.days[0].meals.length).toBeGreaterThanOrEqual(4)
    expect(run(profile(), 40).plan.notes.join()).toMatch(/budget/)
  })
  it('offers alternatives for every slot, and swaps recompute', () => {
    for (const s of slotsFor(7)) expect(alternatives(s, { kcal: 500, p: 20 }, profile(), foods).length, s).toBeGreaterThanOrEqual(3)
    const r = RECIPES.find((x) => x.id === 'paneer_roti')!; expect(resolveMeal(r, 1, { paneer: 'soya' }, foods).cost).toBeLessThan(resolveMeal(r, 1, {}, foods).cost)
    expect(adapt(r, profile({ diet: 'vegan' }), foods)).toBeNull()
    for (const x of RECIPES.filter((q) => /chicken|egg|fish|omelette/i.test(q.name))) expect(adapt(x, profile(), foods), x.id).toBeNull()
    const d = RECIPES.find((x) => x.id === 'dal_rice')!, sw = adapt(d, profile({ diet: 'vegan' }), foods)!
    expect(mealName(d, sw, foods)).toBe('Dal chawal with curd (cooking oil for ghee, soy milk for curd)')
    for (const o of [{}, { diet: 'vegan' as const }, { facilities: ['none' as const] }, { facilities: ['kettle' as const], diet: 'eggetarian' as const }]) for (const s of slotsFor(5)) expect(alternatives(s, { kcal: 500, p: 20 }, profile(o), foods).length, JSON.stringify(o) + s).toBeGreaterThan(0)
  })
  it('totals groceries into whole packs', () => { const g = groceryList(run().plan, foods); expect(g.length).toBeGreaterThan(4); for (const i of g) expect(i.buy).toBeGreaterThanOrEqual(i.need) })
})

import type { Food, Macros, MealPlan, MealPlanDay, PlannedMeal, Profile, Slot, Targets } from '../db/types'
import { RECIPES, SWAPS, type Ingredient, type Recipe } from '../data/recipes'
import { addDays, clamp, mean, round, sum, uid } from '../util'
import { addMacros, scaleMacros, ZERO } from './nutrition'

export type FoodMap = Map<string, Food>
export const SCALES = [0.75, 1, 1.25, 1.5, 1.75, 2]
type Prefs = Pick<Profile, 'diet' | 'allergies' | 'dislikes' | 'facilities' | 'prepMinutes'>

export const dietOk = (f: Food, diet: Profile['diet']) =>
  diet === 'nonveg' || f.diet === 'vegan' || (f.diet === 'veg' && diet !== 'vegan') || (f.diet === 'egg' && diet === 'eggetarian')
const disliked = (f: Food, list: string[]) =>
  list.some((d) => { const q = d.trim().toLowerCase(); return q.length > 2 && `${f.name} ${f.alt ?? ''}`.toLowerCase().includes(q) })
export const foodOk = (f: Food | undefined, p: Pick<Prefs, 'diet' | 'allergies' | 'dislikes'>): f is Food =>
  !!f && !f.hidden && dietOk(f, p.diet) && !f.allergens.some((a) => p.allergies.includes(a)) && !disliked(f, p.dislikes)

export function canCook(r: Recipe, have: Profile['facilities']): boolean {
  const h = new Set(have)
  if (h.has('cooker')) h.add('stove')
  if (h.has('stove')) h.add('kettle')
  return r.needs.every((g) => g.some((x) => h.has(x)))
}
export const swapOptions = (foodId: string, p: Prefs, foods: FoodMap) => (SWAPS[foodId] ?? []).filter((s) => foodOk(foods.get(s.to), p))

/** The protein a dish is built around. Swapping it silently would give a vegetarian "Chicken curry" made of soya. */
const MAIN = new Set(['chicken_raw', 'fish_raw', 'egg', 'paneer', 'tofu', 'soya'])
const short = (f?: Food) => (f?.name ?? '').replace(/ *[(,].*/, '').toLowerCase()
export const mealName = (r: Recipe, swaps: Record<string, string>, foods: FoodMap) => {
  const s = Object.entries(swaps).filter(([a]) => r.ingredients.some((i) => i.foodId === a))
  return s.length ? `${r.name} (${s.map(([a, b]) => `${short(foods.get(b))} for ${short(foods.get(a))}`).join(', ')})` : r.name
}
/** Returns the swaps needed to make a recipe fit diet, allergies and dislikes, or null if it can't. */
export function adapt(r: Recipe, p: Prefs, foods: FoodMap): Record<string, string> | null {
  const swaps: Record<string, string> = {}
  for (const i of r.ingredients) {
    if (foodOk(foods.get(i.foodId), p)) continue
    if (MAIN.has(i.foodId)) return null
    const s = swapOptions(i.foodId, p, foods)[0]
    if (!s) return null
    swaps[i.foodId] = s.to
  }
  return swaps
}

export interface Resolved { macros: Macros; cost: number; unpriced: string[]; ingredients: (Ingredient & { food: Food; from?: string })[]; grams: number }
export function resolveMeal(r: Recipe, scale: number, swaps: Record<string, string>, foods: FoodMap): Resolved {
  let macros = ZERO, cost = 0, grams = 0
  const unpriced: string[] = [], ingredients: Resolved['ingredients'] = []
  for (const i of r.ingredients) {
    const to = swaps[i.foodId], rule = to ? SWAPS[i.foodId]?.find((s) => s.to === to) : undefined
    const food = foods.get(rule ? rule.to : i.foodId)
    if (!food) continue
    const raw = i.g * (rule?.ratio ?? 1) * scale, g = raw < 20 ? round(raw) : round(raw / 5) * 5
    macros = addMacros(macros, scaleMacros(food, g / 100)); grams += g
    if (food.price === null) unpriced.push(food.name); else cost += (food.price * g) / 100
    ingredients.push({ foodId: food.id, g, food, from: rule ? i.foodId : undefined })
  }
  return { macros, cost: round(cost, 1), unpriced, ingredients, grams }
}

export function slotsFor(n: number): Slot[] {
  const order: Slot[] = ['breakfast', 'midmorning', 'lunch', 'preworkout', 'postworkout', 'dinner', 'bedtime']
  const by: Record<number, Slot[]> = {
    3: ['breakfast', 'lunch', 'dinner'], 4: ['breakfast', 'lunch', 'preworkout', 'dinner'],
    5: ['breakfast', 'lunch', 'preworkout', 'dinner', 'bedtime'], 6: ['breakfast', 'midmorning', 'lunch', 'preworkout', 'dinner', 'bedtime'],
  }
  return by[clamp(n, 3, 7)] ?? order
}

interface Option { recipe: Recipe; scale: number; swaps: Record<string, string>; m: Macros; cost: number; foods: string[] }
export function optionsFor(slot: Slot, p: Prefs, foods: FoodMap): { options: Option[]; relaxed: boolean } {
  const all = RECIPES.filter((r) => r.slots.includes(slot) && canCook(r, p.facilities))
    .map((recipe) => ({ recipe, swaps: adapt(recipe, p, foods) })).filter((x): x is { recipe: Recipe; swaps: Record<string, string> } => x.swaps !== null)
  const quick = all.filter((x) => x.recipe.minutes <= p.prepMinutes)
  const pick = quick.length ? quick : all
  return {
    relaxed: !quick.length && all.length > 0,
    options: pick.flatMap(({ recipe, swaps }) => SCALES.map((scale) => {
      const r = resolveMeal(recipe, scale, swaps, foods)
      return { recipe, scale, swaps, m: r.macros, cost: r.cost, foods: r.ingredients.map((i) => i.foodId) }
    })),
  }
}

function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }

export interface PlanInput { profile: Profile; targets: Targets; foods: FoodMap; start: string; days?: number; budgetPerDay: number; seed?: number }
export function generateMealPlan({ profile, targets, foods, start, days = 7, budgetPerDay, seed = 1 }: PlanInput): MealPlan {
  const rand = rng(seed), notes: string[] = []
  const pools = slotsFor(profile.mealsPerDay).map((slot) => ({ slot, ...optionsFor(slot, profile, foods) }))
  const empty = pools.filter((p) => !p.options.length), use = pools.filter((p) => p.options.length)
  if (empty.length) notes.push(`No recipe fits ${empty.map((e) => e.slot).join(', ')} with your current diet, allergies and cooking setup.`)
  if (use.some((p) => p.relaxed)) notes.push('Some meals take longer than your preparation time because nothing quicker fits.')
  const uses = new Map<string, number>(), pantry = new Set<string>(), out: MealPlanDay[] = []
  let yesterday = new Set<string>()
  // Buying a whole pack for one spoonful is waste, so a new ingredient costs more the pricier its pack.
  const packCost = new Map(use.flatMap((p) => p.options.flatMap((o) => o.foods)).map((id) => { const f = foods.get(id); return [id, 1.5 + ((f?.price ?? 0) * (f?.packG ?? 0)) / 100 / 18] as const }))
  const budget = budgetPerDay > 0 ? budgetPerDay : Infinity

  const score = (d: Option[]) => {
    let k = 0, p = 0, f = 0, cost = 0, extra = 0
    const seen = new Set<string>(), fresh = new Set<string>()
    for (const o of d) {
      k += o.m.kcal; p += o.m.p; f += o.m.f; cost += o.cost
      if (seen.has(o.recipe.id)) extra += 60
      seen.add(o.recipe.id)
      if (yesterday.has(o.recipe.id)) extra += 5
      extra += Math.max(0, (uses.get(o.recipe.id) ?? 0) - 2) * 6
      if (o.scale > 1.5) extra += 2
      for (const id of o.foods) if (!pantry.has(id)) fresh.add(id)
    }
    const kErr = Math.abs(k - targets.kcal) / targets.kcal, pGap = (targets.protein - p) / targets.protein, fOver = f / targets.fat - 1.25
    return kErr * 160 + (pGap > 0 ? pGap * 220 : -pGap > 0.35 ? (-pGap - 0.35) * 40 : 0) + (fOver > 0 ? fOver * 60 : 0)
      + (cost > budget ? ((cost - budget) / budget) * 320 : 0) + (Number.isFinite(budget) ? (cost / budget) * 6 : 0) + [...fresh].reduce((a, id) => a + (packCost.get(id) ?? 1), 0) + extra
  }

  for (let i = 0; i < days && use.length; i++) {
    let best: Option[] = [], bestS = Infinity
    for (let r = 0; r < 4; r++) {
      let cur = use.map((p) => p.options[Math.floor(rand() * p.options.length)]), s = score(cur)
      for (let n = 0; n < 700; n++) {
        const j = Math.floor(rand() * use.length), next = [...cur]
        next[j] = use[j].options[Math.floor(rand() * use[j].options.length)]
        const ns = score(next); if (ns < s) { cur = next; s = ns }
      }
      if (s < bestS) { best = cur; bestS = s }
    }
    for (const o of best) { uses.set(o.recipe.id, (uses.get(o.recipe.id) ?? 0) + 1); o.foods.forEach((f) => pantry.add(f)) }
    yesterday = new Set(best.map((o) => o.recipe.id))
    out.push({ date: addDays(start, i), meals: best.map((o, j) => ({ slot: use[j].slot, recipeId: o.recipe.id, scale: o.scale, swaps: o.swaps })) })
  }
  const t = out.map((d) => dayPlanTotals(d.meals, foods))
  if (t.length) {
    const cost = mean(t.map((x) => x.cost)), k = mean(t.map((x) => x.macros.kcal)), p = mean(t.map((x) => x.macros.p))
    if (cost > budget * 1.02) notes.push(`Hitting your targets costs about ₹${round(cost)} a day, over your ₹${round(budget)} budget. Raise the budget or lower the calorie target.`)
    if (k < targets.kcal * 0.94) notes.push(`Averages ${round(k)} kcal, under your ${targets.kcal} target. More meals a day or a higher budget would help.`)
    if (p < targets.protein * 0.93) notes.push(`Averages ${round(p)} g protein, under your ${targets.protein} g target. Add soya chunks, curd or milk.`)
  }
  return { id: uid(), days: out, budgetPerDay, notes, createdAt: Date.now() }
}

export const recipeById = (id: string) => RECIPES.find((r) => r.id === id)
export function dayPlanTotals(meals: PlannedMeal[], foods: FoodMap): { macros: Macros; cost: number } {
  let macros = ZERO, cost = 0
  for (const m of meals) { const r = recipeById(m.recipeId); if (!r) continue; const x = resolveMeal(r, m.scale, m.swaps, foods); macros = addMacros(macros, x.macros); cost += x.cost }
  return { macros, cost }
}

/** Closest replacements for one meal, best portion for each recipe. */
export function alternatives(slot: Slot, like: { kcal: number; p: number; cost?: number; maxCost?: number }, p: Prefs, foods: FoodMap, exclude: string[] = [], n = 8): Option[] {
  const best = new Map<string, { o: Option; s: number }>()
  for (const o of optionsFor(slot, p, foods).options) {
    if (exclude.includes(o.recipe.id) || (like.maxCost && o.cost > like.maxCost)) continue
    const s = Math.abs(o.m.kcal - like.kcal) / Math.max(like.kcal, 150) + Math.max(0, like.p - o.m.p) / Math.max(like.p, 8) + (like.cost ? Math.max(0, o.cost - like.cost) / like.cost * 0.5 : o.cost / 200)
    const b = best.get(o.recipe.id); if (!b || s < b.s) best.set(o.recipe.id, { o, s })
  }
  return [...best.values()].sort((a, b) => a.s - b.s).slice(0, n).map((x) => x.o)
}

export interface GroceryItem { food: Food; need: number; buy: number; packs: number; cost: number | null; perishable: boolean }
export function groceryList(plan: MealPlan, foods: FoodMap, from?: string): GroceryItem[] {
  const need = new Map<string, number>()
  for (const d of plan.days) {
    if (from && d.date < from) continue
    for (const m of d.meals) { const r = recipeById(m.recipeId); if (r) for (const i of resolveMeal(r, m.scale, m.swaps, foods).ingredients) need.set(i.foodId, (need.get(i.foodId) ?? 0) + i.g) }
  }
  return [...need].map(([id, g]) => {
    const food = foods.get(id)!, pack = food.packG ?? 0, packs = pack ? Math.ceil(g / pack) : 0, buy = pack ? packs * pack : g
    return { food, need: round(g), buy, packs, cost: food.price === null ? null : round((food.price * buy) / 100), perishable: ['Dairy', 'Fruit', 'Vegetables', 'Eggs & meat'].includes(food.cat) && !['ghee', 'butter', 'milk_powder', 'potato', 'onion', 'dates', 'raisins'].includes(id) }
  }).filter((x) => x.food.id !== 'mess_thali').sort((a, b) => a.food.cat.localeCompare(b.food.cat) || a.food.name.localeCompare(b.food.name))
}
export const groceryUsed = (items: GroceryItem[]) => sum(items.map((i) => ((i.food.price ?? 0) * i.need) / 100))
export const groceryCost = (items: GroceryItem[]) => sum(items.map((i) => i.cost ?? 0))

import type { BodyLog, FoodLog, Macros, Profile, Targets } from '../db/types'
import { addDays, clamp, mean, round, sum } from '../util'
import { gainRate } from './body'

export const ZERO: Macros = { kcal: 0, p: 0, c: 0, f: 0, fi: 0 }
export const addMacros = (a: Macros, b: Macros): Macros => ({ kcal: a.kcal + b.kcal, p: a.p + b.p, c: a.c + b.c, f: a.f + b.f, fi: a.fi + b.fi })
export const scaleMacros = (m: Macros, k: number): Macros => ({ kcal: m.kcal * k, p: m.p * k, c: m.c * k, f: m.f * k, fi: m.fi * k })
export const totals = (l: Macros[]): Macros => l.reduce(addMacros, ZERO)

const FACTOR = { sedentary: 1.2, light: 1.375, moderate: 1.55, very: 1.725 } as const
export const KCAL_PER_KG = 7700

/** Intake minus the energy stored in weight change. Needs consistent logs, otherwise null. */
export function measuredMaintenance(food: FoodLog[], body: BodyLog[], today: string): { kcal: number; days: number } | null {
  const from = addDays(today, -28), byDay = new Map<string, number>()
  for (const f of food) if (f.date >= from && f.date < today) byDay.set(f.date, (byDay.get(f.date) ?? 0) + f.kcal)
  const full = [...byDay.values()].filter((k) => k >= 1000)
  const rate = gainRate(body, today)
  if (full.length < 12 || !rate) return null
  return { kcal: round(mean(full) - (rate.perWeek * KCAL_PER_KG) / 7), days: full.length }
}

export interface TargetCalc {
  targets: Targets; auto: Targets
  mode: 'gain' | 'maintain' | 'lose'
  bmr: number; factor: number; formulaMaintenance: number; measured: { kcal: number; days: number } | null
  maintenance: number; surplus: number; weeklyKg: number
  assumptions: string[]; warnings: string[]
}

export function computeTargets(p: Profile, weight: number, measured: { kcal: number; days: number } | null = null): TargetCalc {
  const sex = p.gender === 'male' ? 5 : p.gender === 'female' ? -161 : -78
  const bmr = 10 * weight + 6.25 * p.heightCm - 5 * p.age + sex
  const stepAdj = p.steps >= 12000 ? 0.05 : p.steps > 0 && p.steps < 4000 ? -0.05 : 0
  const factor = round(clamp(FACTOR[p.activity] + stepAdj, 1.2, 1.9), 3)
  const formula = bmr * factor
  const maintenance = measured ? (formula + clamp(measured.kcal, formula * 0.8, formula * 1.2)) / 2 : formula

  const bmi = (kg: number) => kg / (p.heightCm / 100) ** 2
  const diff = p.targetWeightKg - weight
  let mode: TargetCalc['mode'] = diff > 0.5 ? 'gain' : diff < -0.5 ? 'lose' : 'maintain'
  const warnings: string[] = []
  if (mode === 'lose' && (p.age < 18 || bmi(weight) < 20)) {
    mode = 'maintain'
    warnings.push('Your target is below your current weight, but a calorie deficit is not suggested at your age or current weight. Targets are set to maintain.')
  }
  if (bmi(p.targetWeightKg) < 18.5) warnings.push('Your target weight is under a healthy range for your height.')
  if (p.age < 18) warnings.push('These formulas are built for adults. While you are still growing, treat them as a rough guide and check with a parent, doctor or dietitian.')

  const pct = mode === 'gain' ? { beginner: 0.4, intermediate: 0.3, advanced: 0.2 }[p.experience] + (p.physique === 'lean' ? -0.05 : p.physique === 'mass' ? 0.05 : 0) : mode === 'lose' ? -0.5 : 0
  const weeklyKg = round((weight * pct) / 100, 2)
  const surplus = mode === 'maintain' ? 0 : round(clamp((weeklyKg * KCAL_PER_KG) / 7, mode === 'gain' ? 150 : -500, mode === 'gain' ? 450 : -200) / 10) * 10
  const kcal = round((maintenance + surplus + (p.kcalAdjust || 0)) / 10) * 10

  // Protein scales with body weight, capped at the weight for BMI 27 so it isn't inflated by body fat.
  const refKg = Math.min(weight, 27 * (p.heightCm / 100) ** 2)
  const perKg = mode === 'lose' ? 2 : 1.8
  const o = p.overrides
  const finalKcal = o.kcal ?? kcal
  const protein = round(refKg * perKg)
  const fat = round(Math.max((finalKcal * 0.25) / 9, weight * 0.6))
  const carbsOf = (k: number, pr: number, f: number) => Math.max(0, round((k - pr * 4 - f * 9) / 4))
  const water = round((weight * 35 + (p.trainingDays / 7) * 500) / 100) * 100
  const auto: Targets = { kcal, protein, fat, carbs: carbsOf(finalKcal, o.protein ?? protein, o.fat ?? fat), fibre: round((finalKcal / 1000) * 14), water }
  const targets: Targets = { ...auto, ...Object.fromEntries(Object.entries(o).filter(([, v]) => typeof v === 'number' && v > 0)) }

  const assumptions = [
    `Resting burn: Mifflin-St Jeor with ${round(weight, 1)} kg, ${p.heightCm} cm, age ${p.age} = ${round(bmr)} kcal.${p.gender === 'other' ? ' Uses the midpoint of the male and female constants.' : ''}`,
    `Activity multiplier ${factor}${stepAdj ? ` (adjusted for ${p.steps.toLocaleString('en-IN')} daily steps)` : ''}. Formula maintenance ${round(formula)} kcal. Individual error of 10% or more is normal.`,
    measured ? `Your logs from ${measured.days} days suggest maintenance near ${measured.kcal} kcal. The app uses the average of both.` : 'After about 12 fully logged days and regular weigh-ins, your own data will refine maintenance.',
    mode === 'gain' ? `Planned gain of ${weeklyKg} kg a week (${round(pct, 2)}% of body weight), a pace that favours muscle over fat for a ${p.experience}.` : mode === 'lose' ? `Planned loss of ${Math.abs(weeklyKg)} kg a week (0.5% of body weight) to protect muscle.` : 'No surplus: calories match maintenance.',
    `Weight change converted at ${KCAL_PER_KG.toLocaleString('en-IN')} kcal per kg, a standard approximation.`,
    `Protein ${perKg} g per kg, within the 1.6-2.2 g range supported for muscle gain. Fat 25% of calories. Carbs fill the rest.`,
    'Fibre 14 g per 1,000 kcal. Water 35 ml per kg plus 500 ml per training day; drink more in heat.',
  ]
  if (p.kcalAdjust) assumptions.push(`Includes your ${p.kcalAdjust > 0 ? '+' : ''}${p.kcalAdjust} kcal adjustment from weight reviews.`)
  return { targets, auto, mode, bmr: round(bmr), factor, formulaMaintenance: round(formula), measured, maintenance: round(maintenance), surplus, weeklyKg: mode === 'maintain' ? 0 : weeklyKg, assumptions, warnings }
}

export interface DayTotal extends Macros { date: string; cost: number }
export function dailyTotals(logs: FoodLog[]): DayTotal[] {
  const m = new Map<string, FoodLog[]>()
  for (const l of logs) { const a = m.get(l.date); if (a) a.push(l); else m.set(l.date, [l]) }
  return [...m].map(([date, l]) => ({ date, ...totals(l), cost: sum(l.map((x) => x.cost ?? 0)) })).sort((a, b) => a.date.localeCompare(b.date))
}

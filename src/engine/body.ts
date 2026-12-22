import type { BodyLog } from '../db/types'
import { addDays, daysBetween, mean, round, weekStart } from '../util'

export interface WeekAvg { week: string; avg: number; n: number }
const weights = (logs: BodyLog[]) => logs.filter((l) => typeof l.weight === 'number').sort((a, b) => a.date.localeCompare(b.date)) as (BodyLog & { weight: number })[]

export function weeklyAverages(logs: BodyLog[]): WeekAvg[] {
  const m = new Map<string, number[]>()
  for (const l of weights(logs)) { const w = weekStart(l.date); m.set(w, [...(m.get(w) ?? []), l.weight]) }
  return [...m].map(([week, v]) => ({ week, avg: round(mean(v), 2), n: v.length }))
}

/** Average of the 7 days ending at the latest weigh-in: one salty dinner should not move it. */
export function currentWeight(logs: BodyLog[], fallback: number): number {
  const w = weights(logs)
  if (!w.length) return fallback
  const last = w[w.length - 1].date
  return round(mean(w.filter((l) => daysBetween(l.date, last) < 7).map((l) => l.weight)), 1)
}

/** kg per week from a least-squares line; null until there is enough data to mean anything. */
export function gainRate(logs: BodyLog[], today: string, windowDays = 28): { perWeek: number; n: number; span: number } | null {
  const w = weights(logs).filter((l) => l.date > addDays(today, -windowDays) && l.date <= today)
  if (w.length < 4) return null
  const span = daysBetween(w[0].date, w[w.length - 1].date)
  if (span < 10) return null
  const xs = w.map((l) => daysBetween(w[0].date, l.date)), ys = w.map((l) => l.weight)
  const mx = mean(xs), my = mean(ys)
  const den = xs.reduce((a, x) => a + (x - mx) ** 2, 0)
  const slope = den ? xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0) / den : 0
  return { perWeek: round(slope * 7, 3), n: w.length, span }
}

export type TrendStatus = 'nodata' | 'slow' | 'fast' | 'ontrack' | 'wrongway'
export interface TrendReview { status: TrendStatus; rate: number | null; target: number; text: string; kcalChange: number }

export function reviewTrend(logs: BodyLog[], today: string, targetPerWeek: number): TrendReview {
  const r = gainRate(logs, today)
  const base = { target: targetPerWeek, kcalChange: 0 }
  if (!r) return { ...base, status: 'nodata', rate: null, text: 'Log your weight at least 4 times over 10 or more days to see your real rate of change.' }
  const rate = r.perWeek, show = `${rate > 0 ? '+' : ''}${round(rate, 2)} kg a week`
  const goal = `${targetPerWeek > 0 ? '+' : ''}${round(targetPerWeek, 2)} kg`
  if (Math.abs(targetPerWeek) < 0.01) {
    if (Math.abs(rate) <= 0.15) return { ...base, status: 'ontrack', rate, text: `Your weight is steady (${show}).` }
    return { ...base, status: rate > 0 ? 'fast' : 'slow', rate, kcalChange: rate > 0 ? -100 : 100, text: `Your weight is moving ${show} while your goal is to maintain. Review your calorie intake.` }
  }
  const p = rate / targetPerWeek
  const up = targetPerWeek > 0
  if (p < 0) return { ...base, status: 'wrongway', rate, kcalChange: up ? 200 : -150, text: `Your weight is moving ${show}, away from your goal of ${goal} a week. Review your calorie intake.` }
  if (p < 0.5) return { ...base, status: 'slow', rate, kcalChange: up ? 150 : -100, text: `You are changing ${show} against a goal of ${goal}. ${up ? 'About 150 kcal more a day should close the gap.' : 'About 100 kcal less a day should help.'}` }
  if (p > 1.6) return { ...base, status: 'fast', rate, kcalChange: up ? -150 : 150, text: `You are changing ${show} against a goal of ${goal}. ${up ? 'Faster gain adds more fat than muscle, so consider about 150 kcal less a day.' : 'Losing this fast can cost muscle, so consider about 150 kcal more a day.'}` }
  return { ...base, status: 'ontrack', rate, text: `You are changing ${show}, in line with your goal of ${goal}. Keep your calories where they are.` }
}

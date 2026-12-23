import type { ReactNode } from 'react'
import type { Muscle, PlanItem, Workout } from '../db/types'
import { type ExMap, workSets } from '../engine/training'
import { BodyMap, GROUP_TONE } from './body'
import { cx } from './kit'

export type Tone = 'push' | 'pull' | 'legs' | 'core' | 'mix' | 'rest'
type Work = { exerciseId: string; n: number }
const sets = (l: Work[], exs: ExMap) => { const m = new Map<Muscle, number>(); for (const i of l) { const e = exs.get(i.exerciseId); if (e && !e.kind) m.set(e.muscle, (m.get(e.muscle) ?? 0) + i.n) } return m }
export const planWork = (items: PlanItem[]): Work[] => items.map((i) => ({ exerciseId: i.exerciseId, n: i.sets }))
export const doneWork = (w: Workout): Work[] => w.exercises.map((e) => ({ exerciseId: e.exerciseId, n: workSets(e).length }))
/** The colour of a workout comes from what it trains, not from its name. */
export function toneOf(l: Work[], exs: ExMap): Tone {
  const by = new Map<Tone, number>(); let all = 0
  for (const [m, n] of sets(l, exs)) { const t = GROUP_TONE[m]; if (t !== 'core') { by.set(t, (by.get(t) ?? 0) + n); all += n } }
  if (!all) return l.length ? 'core' : 'rest'
  const [t, n] = [...by].sort((a, b) => b[1] - a[1])[0]; return n / all >= 0.65 ? t : 'mix'
}
export function heatOf(l: Work[], exs: ExMap): Partial<Record<Muscle, number>> {
  const m = sets(l, exs), top = Math.max(1, ...m.values()), out: Partial<Record<Muscle, number>> = {}
  for (const i of l) { const e = exs.get(i.exerciseId); if (e && !e.kind && i.n) for (const s of e.secondary) out[s] = 0.15 }
  for (const [k, n] of m) if (n) out[k] = 0.45 + 0.55 * (n / top)
  return out
}
export const HeroBtn = 'flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-white px-5 text-lg font-semibold text-[#1e1728] transition-transform active:scale-[0.97] disabled:opacity-50'
/** The big coloured card for a workout, with the muscles it trains lit up. */
export function Hero({ tone, work, exs, kicker, title, sub, children, onClick }: { tone: Tone; work: Work[]; exs: ExMap; kicker: string; title: string; sub?: ReactNode; children?: ReactNode; onClick?: () => void }) {
  const top = <div className="flex items-start gap-2 text-left"><div className="min-w-0 flex-1 pt-1"><p className="text-sm font-medium text-white/85">{kicker}</p><h2 className="title mt-1 text-[2.25rem] break-words">{title}</h2>{sub && <div className="mt-2 text-[0.9375rem] text-white/90">{sub}</div>}</div>
    <BodyMap heat={heatOf(work, exs)} on="#fff" off="rgb(255 255 255 / .16)" skin="rgb(255 255 255 / .1)" className="-mr-1 h-40 shrink-0" /></div>
  return <section className={cx('hero p-5', `hero-${tone}`)}>{onClick ? <button className="block w-full" onClick={onClick}>{top}</button> : top}{children && <div className="mt-4">{children}</div>}</section>
}

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, getSettings } from './db/db'
import type { BodyLog, Exercise, Food, FoodLog, Plan, Profile, RecoveryLog, Settings, Workout } from './db/types'
import { EXERCISES } from './data/exercises'
import { FOODS } from './data/foods'
import { addDays, dayKey } from './util'
import { computeTargets, measuredMaintenance, type TargetCalc } from './engine/nutrition'
import { currentWeight } from './engine/body'
import type { CoachCtx } from './engine/coach'

const merge = <T extends { id: string }>(base: T[], over: T[]) => { const m = new Map(base.map((x) => [x.id, x])); for (const o of over) m.set(o.id, o); return m }

export interface Data {
  today: string; profile: Profile; settings: Settings; exs: Map<string, Exercise>; foods: Map<string, Food>
  plans: Plan[]; plan: Plan | null; workouts: Workout[]; active: Workout | null
  body: BodyLog[]; recovery: RecoveryLog[]; foodLogs: FoodLog[]; weight: number; calc: TargetCalc; coach: CoachCtx
}
const Ctx = createContext<Data | null>(null)
export const useData = () => { const d = useContext(Ctx); if (!d) throw new Error('Data not ready'); return d }

/** Rolls over at midnight or when the app is reopened the next day. */
export function useToday() {
  const [t, set] = useState(dayKey())
  useEffect(() => {
    const f = () => set(dayKey()), i = setInterval(f, 30000)
    document.addEventListener('visibilitychange', f)
    return () => { clearInterval(i); document.removeEventListener('visibilitychange', f) }
  }, [])
  return t
}

export function DataProvider({ children, loading, onboarding }: { children: ReactNode; loading: ReactNode; onboarding: ReactNode }) {
  const today = useToday()
  const profile = useLiveQuery(async () => (await db.profile.get('me')) ?? null)
  const settings = useLiveQuery(getSettings)
  const customEx = useLiveQuery(() => db.exercises.toArray()), customFood = useLiveQuery(() => db.foods.toArray())
  const plans = useLiveQuery(() => db.plans.orderBy('updatedAt').reverse().toArray())
  // Finished and active workouts are queried apart, so logging a set doesn't reload years of history.
  const workouts = useLiveQuery(() => db.workouts.where('status').anyOf('completed', 'partial').toArray())
  const active = useLiveQuery(async () => (await db.workouts.where('status').anyOf('active', 'paused').first()) ?? null)
  const body = useLiveQuery(() => db.bodyLogs.orderBy('date').toArray()), recovery = useLiveQuery(() => db.recovery.orderBy('date').toArray())
  const foodLogs = useLiveQuery(() => db.foodLogs.where('date').above(addDays(today, -120)).sortBy('at'), [today])

  const exs = useMemo(() => merge(EXERCISES, customEx ?? []), [customEx]), foods = useMemo(() => merge(FOODS, customFood ?? []), [customFood])
  const value = useMemo<Data | null>(() => {
    if (!profile || !settings || !plans || !workouts || active === undefined || !body || !recovery || !foodLogs || !customEx || !customFood) return null
    const weight = currentWeight(body, profile.weightKg), calc = computeTargets(profile, weight, measuredMaintenance(foodLogs, body, today))
    const plan = plans.find((p) => p.id === settings.activePlanId) ?? null, sorted = [...workouts].sort((a, b) => b.startedAt - a.startedAt)
    const base = { today, profile, settings, exs, foods, plan, body, recovery, foodLogs, calc }
    return { ...base, plans, workouts: sorted, active, weight, coach: { ...base, hour: new Date().getHours(), workouts: active ? [...sorted, active] : sorted } }
  }, [profile, settings, plans, workouts, active, body, recovery, foodLogs, exs, foods, today, customEx, customFood])

  useEffect(() => {
    const t = settings?.theme ?? 'dark'
    document.documentElement.dataset.theme = t
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', t === 'dark' ? '#100d16' : '#f5f1ee')
  }, [settings?.theme])

  if (profile === null) return <>{onboarding}</>
  if (!value) return <>{loading}</>
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

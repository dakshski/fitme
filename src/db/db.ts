import Dexie, { type Table } from 'dexie'
import type { BodyLog, Exercise, Food, FoodLog, KV, MealPlan, Photo, Plan, Profile, RecoveryLog, SavedMeal, Settings, Workout } from './types'
import { DEFAULT_SETTINGS } from './types'

export class AppDB extends Dexie {
  profile!: Table<Profile, string>
  exercises!: Table<Exercise, string>
  plans!: Table<Plan, string>
  workouts!: Table<Workout, string>
  foods!: Table<Food, string>
  foodLogs!: Table<FoodLog, string>
  savedMeals!: Table<SavedMeal, string>
  bodyLogs!: Table<BodyLog, string>
  photos!: Table<Photo, string>
  recovery!: Table<RecoveryLog, string>
  mealPlans!: Table<MealPlan, string>
  kv!: Table<KV, string>

  constructor(name = 'fitme') {
    super(name)
    // MIGRATIONS: never edit a shipped version. Add this.version(n + 1).stores({...}).upgrade(tx => ...)
    // and bump SCHEMA_VERSION in backup.ts with a matching step in migrateBackup().
    // exercises/foods hold only custom rows and edits of built-ins (same id wins over src/data).
    this.version(1).stores({
      profile: 'id',
      exercises: 'id, muscle',
      plans: 'id, updatedAt',
      workouts: 'id, date, status, startedAt',
      foods: 'id, name',
      foodLogs: 'id, date, at',
      savedMeals: 'id, createdAt',
      bodyLogs: 'date',
      photos: 'id, date',
      recovery: 'date',
      mealPlans: 'id, createdAt',
      kv: 'key',
    })
  }
}
export const db = new AppDB()

export async function getSettings(): Promise<Settings> {
  const row = await db.kv.get('settings')
  return { ...DEFAULT_SETTINGS, ...((row?.value as Partial<Settings>) ?? {}) }
}
export const saveSettings = (patch: Partial<Settings>) =>
  db.transaction('rw', db.kv, async () => {
    const cur = (await db.kv.get('settings'))?.value as Partial<Settings> | undefined
    await db.kv.put({ key: 'settings', value: { ...DEFAULT_SETTINGS, ...cur, ...patch } })
  })

export type Choice = 'pick' | 'skip' | null
/** Marks an exercise "I do this", "Never suggest" or neither. */
export const setChoice = (id: string, c: Choice) =>
  db.transaction('rw', db.profile, async () => {
    const p = await db.profile.get('me'); if (!p) return
    const list = (x: unknown, on: boolean) => { const a = (Array.isArray(x) ? (x as string[]) : []).filter((v) => v !== id); return on ? [...a, id] : a }
    await db.profile.put({ ...p, picks: list(p.picks, c === 'pick'), skips: list(p.skips, c === 'skip'), updatedAt: Date.now() })
  })

/** Merge a day's partial entry without wiping other fields already recorded that day. */
export const upsertDay = async <T extends { date: string }>(table: Table<T, string>, date: string, patch: Partial<T>) =>
  db.transaction('rw', table, async () => {
    const cur = await table.get(date)
    // A real entry replaces a demo row outright, so demo values never pass as yours.
    const base = (cur as { sample?: boolean } | undefined)?.sample ? {} : cur
    await table.put({ ...base, ...patch, date } as unknown as T)
  })

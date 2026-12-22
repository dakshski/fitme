import Dexie, { type Table } from 'dexie'
import type { Photo, Workout } from './types'
import { db, saveSettings } from './db'
import { dayKey } from '../util'
import { durationSec, finished } from '../engine/training'

export const SCHEMA_VERSION = 1
const TABLES = ['profile', 'exercises', 'plans', 'workouts', 'foods', 'foodLogs', 'savedMeals', 'bodyLogs', 'recovery', 'mealPlans', 'kv'] as const
type TName = (typeof TABLES)[number]
const KEY: Record<TName, 'id' | 'date' | 'key'> = { profile: 'id', exercises: 'id', plans: 'id', workouts: 'id', foods: 'id', foodLogs: 'id', savedMeals: 'id', bodyLogs: 'date', recovery: 'date', mealPlans: 'id', kv: 'key' }
type PhotoRow = Omit<Photo, 'blob'> & { data: string }
export interface Backup { app: 'fitme'; schema: number; exportedAt: string; tables: Record<TName, unknown[]>; photos?: PhotoRow[] }

const toDataUrl = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = () => no(r.error); r.readAsDataURL(b) })
const fromDataUrl = (s: string): Blob => {
  const [h, d] = s.split(','), bin = atob(d), a = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i)
  return new Blob([a], { type: h.match(/data:(.*?);/)?.[1] ?? 'image/jpeg' })
}

export async function buildBackup(withPhotos: boolean): Promise<Backup> {
  const tables = {} as Backup['tables']
  await db.transaction('r', TABLES.map((t) => db.table(t)), async () => { for (const t of TABLES) tables[t] = await db.table(t).toArray() })
  const b: Backup = { app: 'fitme', schema: SCHEMA_VERSION, exportedAt: new Date().toISOString(), tables }
  if (withPhotos) b.photos = await Promise.all((await db.photos.toArray()).map(async ({ blob, ...r }) => ({ ...r, data: await toDataUrl(blob) })))
  return b
}

/** Step old backups forward one schema at a time. Add a case whenever SCHEMA_VERSION goes up. */
function migrateBackup(b: Backup): Backup { return b }

const isDate = (s: unknown) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)
const isNum = (n: unknown) => typeof n === 'number' && Number.isFinite(n)
type Rec = Record<string, unknown>
const CHECK: Partial<Record<TName, (r: Rec) => boolean>> = {
  profile: (r) => r.id === 'me' && isNum(r.weightKg) && isNum(r.heightCm) && isNum(r.age) && Array.isArray(r.allergies) && Array.isArray(r.facilities) && Array.isArray(r.equipment) && typeof r.overrides === 'object' && r.overrides !== null,
  workouts: (r) => isDate(r.date) && isNum(r.startedAt) && Array.isArray(r.exercises) && (r.exercises as Rec[]).every((e) => typeof e.exerciseId === 'string' && Array.isArray(e.sets) && (e.sets as Rec[]).every((s) => isNum(s.kg) && isNum(s.reps))),
  plans: (r) => Array.isArray(r.days) && Array.isArray(r.schedule) && (r.days as Rec[]).every((d) => Array.isArray(d.items)),
  exercises: (r) => typeof r.name === 'string' && Array.isArray(r.secondary) && Array.isArray(r.equipment) && Array.isArray(r.steps),
  foods: (r) => typeof r.name === 'string' && isNum(r.kcal) && isNum(r.p) && Array.isArray(r.servings) && Array.isArray(r.allergens),
  foodLogs: (r) => isDate(r.date) && isNum(r.kcal) && isNum(r.p) && isNum(r.c) && isNum(r.f),
  savedMeals: (r) => Array.isArray(r.items), mealPlans: (r) => Array.isArray(r.days),
  bodyLogs: (r) => isDate(r.date), recovery: (r) => isDate(r.date),
}
export interface Parsed { backup: Backup; counts: Partial<Record<TName | 'photos', number>>; skipped: number }
export function parseBackup(text: string): Parsed {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { throw new Error('This file is not valid JSON, so nothing was changed.') }
  const b = raw as Backup
  if (!b || b.app !== 'fitme' || typeof b.tables !== 'object' || !b.tables) throw new Error('This is not a FitMe backup, so nothing was changed.')
  if (!isNum(b.schema) || b.schema > SCHEMA_VERSION) throw new Error('This backup comes from a newer version of the app. Update the app, then import again.')
  const m = migrateBackup(b), tables = {} as Backup['tables'], counts: Parsed['counts'] = {}
  let skipped = 0
  for (const t of TABLES) {
    const rows = Array.isArray(m.tables[t]) ? (m.tables[t] as Rec[]) : []
    const ok = rows.filter((r) => r && typeof r === 'object' && typeof r[KEY[t]] === 'string' && (CHECK[t]?.(r) ?? true))
    skipped += rows.length - ok.length; tables[t] = ok; counts[t] = ok.length
  }
  const photos = Array.isArray(m.photos) ? m.photos.filter((p) => typeof p?.data === 'string' && p.data.startsWith('data:image/') && isDate(p.date)) : undefined
  if (photos) counts.photos = photos.length
  if (!Object.values(counts).some((n) => n)) throw new Error('This backup is empty, so nothing was changed.')
  return { backup: { ...m, tables, photos }, counts, skipped }
}

/** All or nothing: one transaction, so a failed import leaves existing data untouched. */
export async function restoreBackup(p: Parsed, mode: 'replace' | 'merge') {
  await takeSnapshot('Before import')
  const photos = p.backup.photos?.map(({ data, ...r }) => ({ ...r, blob: fromDataUrl(data) }))
  await db.transaction('rw', [...TABLES.map((t) => db.table(t)), db.photos], async () => {
    for (const t of TABLES) {
      const tb = db.table(t) as Table
      if (mode === 'replace') { await tb.clear(); await tb.bulkPut(p.backup.tables[t]) }
      else {
        // Merge keeps what is on this phone and only adds rows it doesn't have.
        const have = new Set(await tb.toCollection().primaryKeys())
        await tb.bulkPut((p.backup.tables[t] as Rec[]).filter((r) => !have.has(r[KEY[t]] as string)))
      }
    }
    if (photos) { if (mode === 'replace') await db.photos.clear(); await db.photos.bulkPut(photos) }
  })
}

// Snapshots live in a second database, so damage or a bad import in the main one doesn't reach them.
export interface Snapshot { id?: number; at: number; reason: string; json: string; workouts: number }
class SnapDB extends Dexie { snaps!: Table<Snapshot, number>; constructor() { super('fitme-snapshots'); this.version(1).stores({ snaps: '++id, at' }) } }
export const snapDb = new SnapDB()
const KEEP = 7
export async function takeSnapshot(reason: string) {
  if (!(await db.profile.count()) && !(await db.workouts.count())) return
  const b = await buildBackup(false)
  await snapDb.snaps.add({ at: Date.now(), reason, json: JSON.stringify(b), workouts: b.tables.workouts.length })
  const ids = await snapDb.snaps.orderBy('at').primaryKeys()
  if (ids.length > KEEP) await snapDb.snaps.bulkDelete(ids.slice(0, ids.length - KEEP))
}
export async function dailySnapshot() {
  const last = await snapDb.snaps.orderBy('at').last()
  if (!last || dayKey(last.at) !== dayKey()) await takeSnapshot('Daily')
}

const csvCell = (v: unknown) => {
  let s = v === null || v === undefined ? '' : String(v)
  if (typeof v === 'string' && /^[=+\-@\t]/.test(s)) s = `'${s}` // spreadsheet formula guard
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
export function workoutsCsv(ws: Workout[]): string {
  const rows: unknown[][] = [['date', 'workout', 'status', 'duration_min', 'exercise', 'set', 'type', 'weight_kg', 'reps', 'rir', 'rpe', 'rest_sec', 'set_note', 'exercise_note']]
  for (const w of [...ws].filter(finished).sort((a, b) => a.startedAt - b.startedAt))
    for (const e of w.exercises) e.sets.filter((s) => s.done).forEach((s, i) => rows.push([w.date, w.name, w.status, Math.round(durationSec(w) / 60), e.name, i + 1, s.kind, s.kg, s.reps, s.rir, s.rpe, s.restSec, s.note ?? '', e.notes]))
  return '\uFEFF' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n')
}

export function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type })), a = document.createElement('a')
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000)
}
export async function exportJson(share: boolean): Promise<'shared' | 'saved' | 'cancelled'> {
  const text = JSON.stringify(await buildBackup(true)), name = `fitme-${dayKey()}.json`
  if (share && navigator.share) {
    // Android's share sheet rejects .json files, so share the same text as .txt. Import accepts both.
    const file = new File([text], name.replace('.json', '.txt'), { type: 'text/plain' })
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'FitMe backup' }) } catch (e) { if ((e as Error).name === 'AbortError') return 'cancelled'; throw e }
      await saveSettings({ lastExportAt: Date.now() }); return 'shared'
    }
  }
  download(name, text, 'application/json'); await saveSettings({ lastExportAt: Date.now() }); return 'saved'
}
export async function wipeAll() { await takeSnapshot('Before reset'); await db.transaction('rw', db.tables, async () => { for (const t of db.tables) await t.clear() }) }

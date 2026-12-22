import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Bell, Database, Download, Dumbbell, FlaskConical, HeartPulse, History, LayoutGrid, ListChecks, Share2, SlidersHorizontal, Target, Trash2, Upload, User, Utensils } from 'lucide-react'
import { db, saveSettings } from '../db/db'
import { download, exportJson, parseBackup, restoreBackup, snapDb, wipeAll, workoutsCsv, type Parsed, type Snapshot } from '../db/backup'
import { demoCount, loadDemo, removeDemo } from '../db/demo'
import type { Profile } from '../db/types'
import { useData } from '../store'
import { dayKey, kg, num, plural, round } from '../util'
import { go } from '../router'
import { AutoOr, Btn, Card, Chip, Confirm, Group, H2, List, Row, Screen, Seg, Sheet, Stat, Stepper, toast, Toggle } from '../ui/kit'
import { HomeCardsSheet } from './Home'
import { picksText } from './picks'
import { BasicsForm, FoodForm, LifestyleForm, problems, TrainingForm, type Draft } from './ProfileForm'

type RestKey = 'restCompound' | 'restIsolation'; type RepKey = 'repsCompound' | 'repsIsolation'
const REPS: [number, number][] = [[4, 6], [6, 10], [8, 12], [10, 15], [12, 20]]
const ago = (t: number | null) => { if (!t) return 'never'; const n = Math.floor((Date.now() - t) / 864e5); return n < 1 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago` }

export function ProfilePage() {
  const { profile: p, weight, calc, settings } = useData()
  return <Screen title={p.name || 'Profile'} sub={`${p.age} years, ${kg(p.heightCm)} cm, ${kg(weight)} kg`}>
    <Card className="grid grid-cols-3 gap-3"><Stat label="Goal" value={kg(p.targetWeightKg)} unit="kg" /><Stat label="Calories" value={num(calc.targets.kcal)} /><Stat label="Protein" value={calc.targets.protein} unit="g" /></Card>
    <Card className="py-1"><List>
      <Row icon={User} title="Body and goal" to="/profile/basics" /><Row icon={Dumbbell} title="Training and equipment" to="/profile/training" /><Row icon={ListChecks} title="My exercises" sub={picksText(p)} to="/workout/picks" />
      <Row icon={HeartPulse} title="Activity and sleep" to="/profile/lifestyle" /><Row icon={Utensils} title="Food, budget and kitchen" to="/profile/food" />
      <Row icon={Target} title="Nutrition targets" sub="Pace, protein, safety buffer or your own numbers" to="/nutrition/targets" />
    </List></Card>
    <Card className="py-1"><List><Row icon={SlidersHorizontal} title="App settings" sub="Home cards, rest, reps, weight jumps, appearance" to="/profile/settings" /><Row icon={Database} title="Data and backup" sub={`Last backup: ${ago(settings.lastExportAt)}`} to="/profile/data" /></List></Card>
    <p className="px-1 text-sm text-ink3">Estimates here are for general fitness, not medical advice. See a professional for injuries or health conditions.</p>
  </Screen>
}

export function ProfileEdit({ part }: { part: string }) {
  const { profile } = useData(), [d, setD] = useState<Draft>(profile), [show, setShow] = useState(false), first = useRef(true)
  const set = (x: Partial<Draft>) => setD((o) => ({ ...o, ...x }))
  // Autosaves; an invalid number is shown but never stored.
  useEffect(() => {
    if (first.current) { first.current = false; return }
    const e = problems({ ...d, weightKg: profile.weightKg }); if (Object.values(e).some(Boolean)) { setShow(true); return }
    setShow(false); void db.profile.put({ ...(d as Profile), weightKg: profile.weightKg, overrides: profile.overrides, kcalAdjust: profile.kcalAdjust, updatedAt: Date.now() })
  }, [d]) // eslint-disable-line
  const F = { basics: BasicsForm, training: TrainingForm, lifestyle: LifestyleForm, food: FoodForm }[part] ?? BasicsForm
  const title = { basics: 'Body and goal', training: 'Training and equipment', lifestyle: 'Activity and sleep', food: 'Food, budget and kitchen' }[part] ?? 'Profile'
  return <Screen title={title} sub="Changes save automatically" backTo="/profile"><F d={d} set={set} show={show} />
    {part === 'basics' && <p className="text-sm text-ink2">Current weight comes from your weigh-ins. <button className="min-h-10 font-semibold text-accent-text" onClick={() => go('/progress')}>Log weight</button></p>}
    {part === 'training' && <p className="text-sm text-ink2">This doesn't change plans you already have. <button className="min-h-10 font-semibold text-accent-text" onClick={() => go('/workout/picks')}>Pick my exercises</button> or <button className="min-h-10 font-semibold text-accent-text" onClick={() => go('/workout/plans')}>edit a plan</button></p>}
  </Screen>
}

export function SettingsPage() {
  const { settings: s } = useData(), [cards, setCards] = useState(false), lift = (p: Partial<typeof s.lifts>) => void saveSettings({ lifts: { ...s.lifts, ...p } }), inc = (k: keyof typeof s.increments) => (n: number) => void saveSettings({ increments: { ...s.increments, [k]: n } })
  return <Screen title="App settings" backTo="/profile">
    <Card><Group label="Appearance"><Seg label="Appearance" value={s.theme} onChange={(theme) => void saveSettings({ theme })} options={[{ id: 'dark', label: 'Dark' }, { id: 'light', label: 'Light' }]} /></Group><div className="mt-2 -mb-2"><Row icon={LayoutGrid} title="Home cards" sub="Choose what Home shows" onClick={() => setCards(true)} /></div></Card>
    <Card className="py-1"><List>
      <Toggle label="Start rest timer after each set" on={s.autoTimer} onChange={(autoTimer) => void saveSettings({ autoTimer })} /><Toggle label="Sound when rest ends" on={s.sound} onChange={(sound) => void saveSettings({ sound })} />
      <Toggle label="Vibrate when rest ends" on={s.vibrate} onChange={(vibrate) => void saveSettings({ vibrate })} /><Toggle label="Keep screen on during workouts" on={s.keepAwake} onChange={(keepAwake) => void saveSettings({ keepAwake })} />
      {'Notification' in window && <Row icon={Bell} title="Rest notifications" sub={Notification.permission === 'granted' ? 'On' : Notification.permission === 'denied' ? 'Blocked in your browser settings' : 'Alerts you while another app is open'} right={Notification.permission === 'default' ? <Btn size="sm" onClick={async () => { await Notification.requestPermission(); toast('Notification setting updated') }}>Turn on</Btn> : <span />} />}
    </List></Card>
    <Card><H2>Rest and reps for new exercises</H2><p className="mb-4 text-sm text-ink2">Used when you add or swap an exercise or make a new plan. Plans you already have keep their numbers.</p><div className="flex flex-col gap-5">
      {([['restCompound', 'Rest after big lifts', 150], ['restIsolation', 'Rest after smaller lifts', 75]] as [RestKey, string, number][]).map(([k, l, d]) => <Group key={k} label={`${l} (sec)`}><AutoOr auto={s.lifts[k] === null} onAuto={() => lift({ [k]: null })} onOwn={() => lift({ [k]: d })}><Stepper label={l} dp={0} step={15} min={0} max={600} value={s.lifts[k] ?? d} onChange={(n) => lift({ [k]: n })} /></AutoOr></Group>)}
      {([['repsCompound', 'Reps for big lifts'], ['repsIsolation', 'Reps for smaller lifts']] as [RepKey, string][]).map(([k, l]) => <Group key={k} label={l}><div className="flex flex-wrap gap-2"><Chip on={s.lifts[k] === null} onClick={() => lift({ [k]: null })}>Auto</Chip>{REPS.map((r) => <Chip key={r[0]} on={s.lifts[k]?.join() === r.join()} onClick={() => lift({ [k]: r })}>{r.join('-')}</Chip>)}</div></Group>)}
      <p className="text-sm text-ink3">Auto uses what suits each exercise. Bodyweight moves, holds, explosive lifts, cardio and stretches always keep their own range.</p></div></Card>
    <Card><H2>Smallest weight jumps</H2><div className="flex flex-col gap-4">{([['barbell', 'Barbell (total kg)'], ['dumbbell', 'Dumbbells (each, kg)'], ['machine', 'Machines and cables (kg)'], ['bodyweight', 'Added to bodyweight (kg)']] as const).map(([k, l]) => <Group key={k} label={l}><Stepper label={l} value={s.increments[k]} step={0.5} min={0.5} max={20} onChange={inc(k)} /></Group>)}<Group label="Barbell weight (kg)" hint="Used by the plate guide."><Stepper label="Bar weight" value={s.barKg} step={2.5} min={5} max={30} onChange={(barKg) => void saveSettings({ barKg })} /></Group></div></Card>
    {cards && <HomeCardsSheet onClose={() => setCards(false)} />}
  </Screen>
}

export function DataPage() {
  const data = useData(), { settings, workouts, plan, profile, calc, exs, foods } = data
  const file = useRef<HTMLInputElement>(null), [parsed, setParsed] = useState<Parsed | null>(null), [ask, setAsk] = useState<'wipe' | Snapshot | null>(null), [snapsOpen, setSnaps] = useState(false), [busy, setBusy] = useState(false)
  const [store, setStore] = useState<{ persisted: boolean; used: number } | null>(null)
  const demo = useLiveQuery(demoCount) ?? 0, snaps = useLiveQuery(() => snapDb.snaps.orderBy('at').reverse().toArray()) ?? []
  useEffect(() => { void (async () => { const e = await navigator.storage?.estimate?.(); setStore({ persisted: (await navigator.storage?.persisted?.()) ?? false, used: e?.usage ?? 0 }) })() }, [])
  const run = async (f: () => Promise<unknown>, ok?: string) => { setBusy(true); try { await f(); if (ok) toast(ok) } catch (e) { toast((e as Error).message || 'That did not work. Nothing was changed.') } finally { setBusy(false) } }
  const open = async (f?: File) => { if (f) await run(async () => setParsed(parseBackup(await f.text()))) }
  return <Screen title="Data and backup" backTo="/profile">
    <Card><p className="text-ink2">Everything is stored on this phone and nothing is sent anywhere. Uninstalling the app or clearing browser data deletes it, so keep a backup elsewhere.</p>
      <div className="mt-4 grid gap-3"><Btn variant="primary" icon={Share2} disabled={busy} onClick={() => run(async () => { const r = await exportJson(true); if (r !== 'cancelled') toast(r === 'shared' ? 'Backup shared' : 'Backup saved to your downloads') })}>Back up to Drive or another app</Btn>
        <Btn icon={Download} disabled={busy} onClick={() => run(() => exportJson(false), 'Backup saved to your downloads')}>Save JSON file</Btn></div>
      <p className="mt-3 text-sm text-ink3">Last backup: {ago(settings.lastExportAt)}. The file holds your personal data in plain text, including photos.</p></Card>
    <Card className="py-1"><List>
      <Row icon={Upload} title="Import a backup" sub="You choose whether to merge or replace" onClick={() => file.current?.click()} />
      <Row icon={Download} title="Export workouts as CSV" sub="Opens in Excel or Google Sheets" onClick={() => workouts.length ? (download(`workouts-${dayKey()}.csv`, workoutsCsv(workouts), 'text/csv'), toast('CSV saved to your downloads')) : toast('No finished workouts to export yet')} />
      <Row icon={History} title="Automatic snapshots" sub={snaps.length ? `${snaps.length} kept, newest ${ago(snaps[0].at)}` : 'Made once a day when you open the app'} onClick={() => setSnaps(true)} />
      <Row icon={FlaskConical} title={demo ? 'Remove example data' : 'Load example data'} sub={demo ? 'Deletes only the example entries' : 'Eight weeks of samples to explore the charts'} onClick={() => run(async () => { if (demo) { await removeDemo(); toast('Example data removed') } else if (!plan) toast('Choose an active plan first'); else { await loadDemo({ profile, plan, targets: calc.targets, exs, foods, settings }); toast('Example data added') } })} />
      <Row icon={Trash2} title={<span className="text-bad">Delete everything</span>} sub="Resets the app" onClick={() => setAsk('wipe')} />
    </List></Card>
    {store && <p className="px-1 text-sm text-ink3">Using {round(store.used / 1048576, 1)} MB. {store.persisted ? 'Protected: the browser will not clear this data to free space.' : 'Install the app to your home screen so the browser protects this data from automatic cleanup.'}</p>}
    <input ref={file} type="file" accept=".json,.txt,application/json,text/plain" className="hidden" onChange={(e) => { void open(e.target.files?.[0]); e.target.value = '' }} />
    {parsed && <Sheet title="Import backup" onClose={() => setParsed(null)} footer={<div className="grid gap-2"><Btn variant="primary" onClick={() => { const x = parsed; setParsed(null); void run(() => restoreBackup(x, 'merge'), 'Backup merged') }}>Merge, keep what is on this phone</Btn><Btn variant="danger" onClick={() => { const x = parsed; setParsed(null); void run(() => restoreBackup(x, 'replace'), 'Backup restored') }}>Replace everything on this phone</Btn></div>}>
      <p className="text-ink2">Made {new Date(parsed.backup.exportedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}. It contains {plural(parsed.counts.workouts ?? 0, 'workout')}, {plural(parsed.counts.foodLogs ?? 0, 'food entry').replace('entrys', 'entries')}, {plural(parsed.counts.bodyLogs ?? 0, 'body log')} and {plural(parsed.counts.photos ?? 0, 'photo')}.</p>{parsed.skipped > 0 && <p className="mt-2 text-warn">{plural(parsed.skipped, 'damaged row')} will be skipped.</p>}<p className="mt-2 text-sm text-ink3">A snapshot of your current data is saved first.</p></Sheet>}
    {snapsOpen && <Sheet title="Automatic snapshots" onClose={() => setSnaps(false)}><p className="mb-2 text-sm text-ink2">Restoring replaces your current data. Photos are not part of snapshots and stay as they are.</p><List>{snaps.map((s) => <Row key={s.id} title={new Date(s.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })} sub={`${s.reason}, ${plural(s.workouts, 'workout')}`} right={<Btn size="sm" onClick={() => setAsk(s)}>Restore</Btn>} />)}</List>{!snaps.length && <p className="text-ink3">None yet.</p>}</Sheet>}
    {ask && ask !== 'wipe' && <Confirm title="Restore this snapshot?" text="Your current data is snapshotted first, then replaced." yes="Restore" onClose={() => setAsk(null)} onYes={() => run(async () => { await restoreBackup(parseBackup(ask.json), 'replace') }, 'Snapshot restored')} />}
    {ask === 'wipe' && <Confirm title="Delete everything?" text="This removes your profile, workouts, food logs, measurements and photos from this phone. A snapshot without photos is kept, but export a backup first if you might want this back." yes="Delete everything" onClose={() => setAsk(null)} onYes={() => run(async () => { await wipeAll(); window.location.hash = '/' })} />}
  </Screen>
}

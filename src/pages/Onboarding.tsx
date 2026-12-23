import { useRef, useState } from 'react'
import { db, saveSettings } from '../db/db'
import type { Profile } from '../db/types'
import { useLiveQuery } from 'dexie-react-hooks'
import { parseBackup, restoreBackup, snapDb } from '../db/backup'
import { EXERCISES } from '../data/exercises'
import { varyRepeats } from '../engine/variants'
import { planFromTemplate, recommendSplit, SPLITS } from '../data/splits'
import { computeTargets } from '../engine/nutrition'
import { dayKey, num, round } from '../util'
import { Btn, Card, cx, Stat, toast } from '../ui/kit'
import { BasicsForm, emptyDraft, FoodForm, LifestyleForm, problems, TrainingForm, type Draft } from './ProfileForm'

const STEPS = ['About you', 'Training', 'Daily life', 'Food', 'Your plan'] as const
export default function Onboarding() {
  const [d, setD] = useState<Draft>(emptyDraft), [i, setI] = useState(0), [show, setShow] = useState(false), [split, setSplit] = useState<string | null>(null), [busy, setBusy] = useState(false)
  const file = useRef<HTMLInputElement>(null), snap = useLiveQuery(() => snapDb.snaps.orderBy('at').last())
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }))
  const bad = i === 0 && Object.values(problems(d)).some(Boolean)
  const move = (n: number) => { setI(n); window.scrollTo(0, 0) }
  const next = () => { if (bad) { setShow(true); return } move(i + 1) }
  const chosen = split ?? recommendSplit(d.trainingDays, d.experience)
  const finish = async () => {
    setBusy(true)
    const p = { ...d, startWeightKg: d.weightKg, createdAt: Date.now(), updatedAt: Date.now() } as Profile, plan = varyRepeats(planFromTemplate(SPLITS.find((s) => s.id === chosen)!, p, EXERCISES), new Map(EXERCISES.map((e) => [e.id, e])), p)
    await db.transaction('rw', [db.profile, db.plans, db.kv, db.bodyLogs], async () => {
      await db.plans.put(plan); await saveSettings({ activePlanId: plan.id }); await db.bodyLogs.put({ date: dayKey(), weight: p.weightKg }); await db.profile.put(p)
    })
    void navigator.storage?.persist?.()
    window.location.hash = '/'
  }
  const restore = async (f?: File) => { if (!f) return; try { await restoreBackup(parseBackup(await f.text()), 'replace'); if (!(await db.profile.get('me'))) toast('Backup restored. Finish setup to continue.') } catch (e) { toast((e as Error).message) } }
  const calc = i === 4 ? computeTargets(d as Profile, d.weightKg!) : null
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col px-5 pt-[max(env(safe-area-inset-top),1.25rem)]">
      <div className="mb-6 flex gap-1.5" aria-label={`Step ${i + 1} of ${STEPS.length}`} role="img">{STEPS.map((s, n) => <span key={s} className={cx('h-1 flex-1 rounded-full', n <= i ? 'bg-accent' : 'bg-raised')} />)}</div>
      <h1 className="num text-4xl">{STEPS[i]}</h1>
      <p className="mt-1 mb-6 text-ink2">{['Used to work out your calories and track progress. Everything stays on this phone.', 'This builds your first plan. You can change every part of it later.', 'Movement and sleep change how much you should eat and train.', 'Meal ideas will match your diet, kitchen and budget.', 'Check the numbers. They update as you log weight and food.'][i]}</p>
      <div key={i} className="page-in flex-1 pb-6">
        {i === 0 && <BasicsForm d={d} set={set} show={show} first />}
        {i === 1 && <TrainingForm d={d} set={set} />}
        {i === 2 && <LifestyleForm d={d} set={set} />}
        {i === 3 && <FoodForm d={d} set={set} />}
        {i === 4 && calc && <div className="flex flex-col gap-4">
          <Card className="grid grid-cols-2 gap-4"><Stat label="Daily calories" value={num(calc.targets.kcal)} unit="kcal" /><Stat label="Protein" value={calc.targets.protein} unit="g" /><Stat label="Maintenance (est.)" value={num(calc.maintenance)} unit="kcal" /><Stat label="Planned change" value={`${calc.weeklyKg > 0 ? '+' : ''}${round(calc.weeklyKg, 2)}`} unit="kg a week" /></Card>
          {calc.warnings.map((w) => <p key={w} className="rounded-xl bg-accent-soft p-3 text-sm">{w}</p>)}
          <h2 className="font-semibold">Training split</h2>
          <div role="radiogroup" aria-label="Training split" className="flex flex-col gap-2">{SPLITS.map((s) => <button key={s.id} role="radio" aria-checked={chosen === s.id} onClick={() => setSplit(s.id)} className={cx('rounded-2xl border-2 bg-surface p-4 text-left', chosen === s.id ? 'border-accent' : 'border-transparent')}>
            <span className="flex justify-between gap-3"><b>{s.name}</b><span className="text-sm text-ink2">{s.perWeek}</span></span><span className="mt-0.5 block text-sm text-ink2">{s.blurb}</span>{s.id === recommendSplit(d.trainingDays, d.experience) && <span className="mt-1 block text-sm font-semibold text-accent-text">Suggested for {d.trainingDays} days a week</span>}</button>)}</div>
        </div>}
      </div>
      <div className="sticky bottom-0 -mx-5 flex gap-3 bg-bg px-5 pt-3 pb-[max(env(safe-area-inset-bottom),1rem)]">
        {i > 0 && <Btn size="lg" onClick={() => move(i - 1)}>Back</Btn>}
        {i < 4 ? <Btn size="lg" full variant="primary" onClick={next}>Continue</Btn> : <Btn size="lg" full variant="primary" disabled={busy} onClick={finish}>Start using the app</Btn>}
      </div>
      {i === 0 && <div className="pb-6 text-center"><Btn variant="ghost" size="sm" onClick={() => file.current?.click()}>Restore from a backup</Btn>{snap && <Btn variant="ghost" size="sm" onClick={() => void restoreBackup(parseBackup(snap.json), 'replace').catch((e: Error) => toast(e.message))}>Undo last reset</Btn>}<input ref={file} type="file" accept=".json,.txt,application/json,text/plain" className="hidden" onChange={(e) => { void restore(e.target.files?.[0]); e.target.value = '' }} /></div>}
    </main>
  )
}

import { useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Camera, Trash2 } from 'lucide-react'
import { db, upsertDay } from '../db/db'
import type { BodyLog, Muscle, Photo, RecoveryLog } from '../db/types'
import { MUSCLES, muscleLabel } from '../data/exercises'
import { reviewTrend, weeklyAverages } from '../engine/body'
import { dailyTotals, kcalBand } from '../engine/nutrition'
import { exerciseHistory, personalRecords, prText, strengthProgress, strengthTrend, volumeRange, weeklyLoad, weeklyMuscleSets, workSets } from '../engine/training'
import { insights } from '../engine/coach'
import { useData } from '../store'
import { addDays, daysBetween, fmtDate, fromKey, kg, lastDays, mean, num, plural, relDay, round, uid, weekStart } from '../util'
import { go } from '../router'
import { Bar, Btn, Card, Chip, Confirm, Empty, Field, Group, H2, IconBtn, inputCls, List, NumInput, Row, Scale5, Screen, Seg, Sheet, Stat, Stepper, toast, Toggle } from '../ui/kit'
import { BodyMap } from '../ui/body'
import { muscleHeat } from './workout'
import { BarChart, LineChart, RangeBars } from '../ui/charts'
import { StrengthChart } from '../ui/StrengthChart'
import { InsightCard } from './coach'

const TABS = [['body', 'Body'], ['strength', 'Strength'], ['muscles', 'Muscles'], ['nutrition', 'Nutrition'], ['recovery', 'Recovery']] as const
export function ProgressPage({ tab }: { tab: string }) {
  const T = { body: BodyTab, strength: StrengthTab, muscles: MuscleTab, nutrition: NutritionTab, recovery: RecoveryTab }[tab] ?? BodyTab
  return <Screen title="Progress"><div className="scroll-x -mx-4 flex gap-2 px-4" role="tablist">{TABS.map(([id, l]) => <Chip key={id} on={tab === id} onClick={() => go(`/progress/${id}`, true)}>{l}</Chip>)}</div><T key={tab} /></Screen>
}
const RANGES = [{ id: 30, label: '1 month' }, { id: 90, label: '3 months' }, { id: 365, label: '1 year' }, { id: 99999, label: 'All' }]
const MEAS = [['waist', 'Waist'], ['chest', 'Chest'], ['arms', 'Arms'], ['thighs', 'Thighs'], ['calves', 'Calves'], ['shoulders', 'Shoulders'], ['neck', 'Neck']] as const
type MK = (typeof MEAS)[number][0]

export function BodySheet({ date: d0, onClose, focus = 'weight' }: { date: string; onClose: () => void; focus?: 'weight' | 'all' }) {
  const { body, today, weight } = useData(), [date, setDate] = useState(d0), cur = body.find((b) => b.date === date), [v, setV] = useState<Partial<BodyLog>>({}), [more, setMore] = useState(focus === 'all')
  useEffect(() => setV({}), [date])
  const get = (k: keyof BodyLog) => (k in v ? v[k] : cur?.[k]) as number | undefined
  const save = async () => {
    const w = get('weight'); if (w !== undefined && w !== null && (w < 25 || w > 300)) { toast('Check the weight. It should be in kg'); return }
    const clean = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x ?? undefined])); if (!Object.keys(clean).length) { onClose(); return }
    if (v.weight && !cur?.weight && Math.abs(v.weight - weight) > 5) toast('Saved. That is over 5 kg from your average, so check it was typed correctly'); else toast('Saved')
    await upsertDay(db.bodyLogs, date, clean as Partial<BodyLog>); onClose()
  }
  return <Sheet title="Log measurements" onClose={onClose} footer={<Btn full size="lg" variant="primary" onClick={save}>Save</Btn>}><div className="flex flex-col gap-5">
    <Field label="Date"><input type="date" className={inputCls} value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} /></Field>
    <Group label="Body weight (kg)" hint="Weigh in the morning after the toilet and before eating."><Stepper key={date} big label="Body weight" step={0.1} max={300} value={get('weight') ?? weight} onChange={(weight) => setV({ ...v, weight })} />{get('weight') === undefined && <Btn full size="sm" className="mt-2" onClick={() => setV({ ...v, weight })}>Use {kg(weight)} kg</Btn>}</Group>
    {more ? <div className="grid grid-cols-2 gap-4">{MEAS.map(([k, l]) => <Field key={k} label={`${l} (cm)`}><NumInput dp={1} max={250} value={get(k)} onChange={(n) => setV({ ...v, [k]: n ?? undefined })} /></Field>)}</div> : <Btn onClick={() => setMore(true)}>Add tape measurements</Btn>}
  </div></Sheet>
}

function BodyTab() {
  const { body, profile, weight, calc, today } = useData(), [r, setR] = useState(90), [log, setLog] = useState<null | 'weight' | 'all'>(null), [m, setM] = useState<MK>('waist'), [mode, setMode] = useState<'day' | 'week' | 'month'>('day')
  const from = addDays(today, -r), ws = body.filter((b) => b.weight && b.date >= from), tr = reviewTrend(body, today, calc.weeklyKg)
  const first = ws[0]?.date, dates = first ? lastDays(Math.min(daysBetween(first, today) + 1, 800), today) : [], daily = new Map(ws.map((w) => [w.date, w.weight!]))
  const avg = dates.map((d) => { const v = lastDays(7, d).map((x) => daily.get(x)).filter((x): x is number => !!x); return v.length ? round(mean(v), 2) : null }), weeks = weeklyAverages(ws)
  const months = useMemo(() => { const g = new Map<string, number[]>(); for (const w of ws) g.set(w.date.slice(0, 7), [...(g.get(w.date.slice(0, 7)) ?? []), w.weight!]); return [...g].map(([k, v]) => ({ k, v: round(mean(v), 2) })) }, [ws])
  const rates = weeks.slice(1).map((w, i) => ({ w: w.week, v: round((w.avg - weeks[i].avg) / Math.max(1, daysBetween(weeks[i].week, w.week) / 7), 2) }))
  const total = profile.targetWeightKg - profile.startWeightKg, gone = weight - profile.startWeightKg, ms = body.filter((b) => b[m]), have = MEAS.filter(([k]) => body.some((b) => b[k]))
  return <>
    <Card><div className="flex items-start justify-between"><Stat label="7-day average" value={kg(weight)} unit="kg" sub={`${gone >= 0 ? '+' : ''}${kg(round(gone, 1))} kg since you started`} /><Btn variant="primary" onClick={() => setLog('weight')}>Log weight</Btn></div>
      {Math.abs(total) > 0.1 && <div className="mt-4"><Bar label="Progress to target weight" value={Math.max(0, gone / total)} max={1} /><div className="mt-1.5 flex justify-between text-sm text-ink2"><span>{kg(profile.startWeightKg)} kg</span><span>{Math.round(Math.min(1, Math.max(0, gone / total)) * 100)}%</span><span>{kg(profile.targetWeightKg)} kg</span></div></div>}
      <p className="mt-3 text-sm text-ink2">{tr.text}{tr.kcalChange !== 0 && <> <button className="font-semibold text-accent-text" onClick={() => go('/nutrition/targets')}>Review calories</button></>}</p></Card>
    {ws.length < 2 ? <Empty title="Weigh in a few times" text="Your weight chart starts after two entries. Three or four mornings a week is plenty." /> : <>
      <Seg label="Range" value={r} onChange={setR} options={RANGES} />
      <Card><H2>Weight</H2><div className="mb-3"><Seg label="Average by" value={mode} onChange={setMode} options={[{ id: 'day', label: 'Daily' }, { id: 'week', label: 'Weekly' }, { id: 'month', label: 'Monthly' }]} /></div>
        {mode === 'day' ? <LineChart title="Daily weight and 7-day average" unit="kg" labels={dates.map((d) => fmtDate(d))} series={[{ name: 'Weigh-in', color: 2, dots: true, values: dates.map((d) => daily.get(d) ?? null) }, { name: '7-day average', color: 1, values: avg }]} />
          : mode === 'week' ? <LineChart title="Weekly average weight" unit="kg" labels={weeks.map((w) => fmtDate(w.week))} series={[{ name: 'Weekly average', color: 1, values: weeks.map((w) => w.avg) }]} /> : <LineChart title="Monthly average weight" unit="kg" labels={months.map((x) => fromKey(`${x.k}-01`).toLocaleDateString('en-IN', { month: 'short' }))} series={[{ name: 'Monthly average', color: 1, values: months.map((x) => x.v) }]} />}</Card>
      {rates.length > 1 && <Card><H2>Weekly rate of change</H2><LineChart title="Change in weekly average weight" unit="kg" labels={rates.map((x) => fmtDate(x.w))} refLine={{ value: calc.weeklyKg, label: `Goal ${kg(calc.weeklyKg)} kg` }} series={[{ name: 'Change from previous week', color: 1, values: rates.map((x) => x.v) }]} /></Card>}</>}
    <Card><H2 right={<Btn size="sm" onClick={() => setLog('all')}>Log</Btn>}>Measurements</H2>{!have.length ? <p className="text-sm text-ink2">Tape your waist, chest and arms every 2-4 weeks. It shows changes the scale can't.</p> : <><div className="scroll-x -mx-4 mb-3 flex gap-2 px-4">{have.map(([k, l]) => <Chip key={k} on={m === k} onClick={() => setM(k)}>{l}</Chip>)}</div>
      {ms.length ? <><p className="mb-2 text-sm text-ink2">Latest {kg(ms.at(-1)![m]!)} cm{ms.length > 1 && `, ${ms.at(-1)![m]! >= ms[0][m]! ? '+' : ''}${kg(round(ms.at(-1)![m]! - ms[0][m]!, 1))} cm since ${fmtDate(ms[0].date)}`}</p>{ms.length > 1 && <LineChart title={`${m} over time`} unit="cm" labels={ms.map((b) => fmtDate(b.date))} xs={ms.map((b) => daysBetween(ms[0].date, b.date))} series={[{ name: 'Measurement', color: 1, values: ms.map((b) => b[m]!) }]} />}</> : <p className="text-sm text-ink2">Nothing logged for this one yet.</p>}</>}</Card>
    <Photos />
    {ws.length > 0 && <Card><H2>Recent weigh-ins</H2><List>{[...ws].reverse().slice(0, 6).map((b) => <div key={b.date} className="flex min-h-12 items-center"><span className="flex-1">{relDay(b.date, today)}{b.sample && <span className="text-sm text-ink3"> (example)</span>}</span><span className="num text-lg">{kg(b.weight!)} kg</span><IconBtn icon={Trash2} label={`Delete weight from ${fmtDate(b.date)}`} className="-mr-2" onClick={async () => { const { weight: _, ...rest } = b; if (Object.keys(rest).length > 1) await db.bodyLogs.put(rest); else await db.bodyLogs.delete(b.date); toast('Weigh-in deleted', () => void db.bodyLogs.put(b)) }} /></div>)}</List></Card>}
    {log && <BodySheet date={today} focus={log} onClose={() => setLog(null)} />}
  </>
}

async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file), k = Math.min(1, 1280 / Math.max(img.width, img.height)), c = document.createElement('canvas')
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('Could not read that image'))), 'image/jpeg', 0.82))
}
function Pic({ p, onClick }: { p: Photo; onClick?: () => void }) { const [u, set] = useState(''); useEffect(() => { const x = URL.createObjectURL(p.blob); set(x); return () => URL.revokeObjectURL(x) }, [p.blob]); return <button onClick={onClick} className="relative aspect-3/4 w-full overflow-hidden rounded-xl bg-raised">{u && <img src={u} alt={`Progress photo from ${fmtDate(p.date)}`} className="size-full object-cover" />}<span className="absolute inset-x-0 bottom-0 bg-black/65 px-2 py-1 text-left text-xs text-white">{fmtDate(p.date, { day: 'numeric', month: 'short', year: '2-digit' })}</span></button> }
function Photos() {
  const { today } = useData(), photos = useLiveQuery(() => db.photos.orderBy('date').reverse().toArray()) ?? [], f = useRef<HTMLInputElement>(null), [open, setOpen] = useState<Photo | null>(null), [del, setDel] = useState<Photo | null>(null)
  const add = async (x?: File) => { if (!x) return; try { await db.photos.add({ id: uid(), date: today, blob: await shrink(x), note: '' }); toast('Photo saved on this phone') } catch { toast('That image could not be opened') } }
  return <Card><H2 right={<Btn size="sm" icon={Camera} onClick={() => f.current?.click()}>Add</Btn>}>Progress photos</H2>{photos.length ? <div className="grid grid-cols-3 gap-2">{photos.slice(0, 9).map((p) => <Pic key={p.id} p={p} onClick={() => setOpen(p)} />)}</div> : <p className="text-sm text-ink2">Optional. Photos never leave this phone unless you export a backup. Same light, same pose works best.</p>}
    <input ref={f} type="file" accept="image/*" className="hidden" onChange={(e) => { void add(e.target.files?.[0]); e.target.value = '' }} />
    {open && <Sheet title="Compare" onClose={() => setOpen(null)} footer={<Btn full variant="ghost" icon={Trash2} onClick={() => setDel(open)}>Delete photo</Btn>}><div className="grid grid-cols-2 gap-3"><div><p className="mb-1 text-sm text-ink2">First</p><Pic p={photos.at(-1)!} /></div><div><p className="mb-1 text-sm text-ink2">Selected</p><Pic p={open} /></div></div></Sheet>}
    {del && <Confirm title="Delete this photo?" text="Photos are not part of automatic snapshots, so this can't be undone." yes="Delete photo" onClose={() => setDel(null)} onYes={async () => { await db.photos.delete(del.id); setOpen(null) }} />}</Card>
}

function StrengthTab() {
  const { workouts, exs, today } = useData(), prs = useMemo(() => personalRecords(workouts, exs), [workouts, exs]), prog = useMemo(() => strengthProgress(workouts, exs, addDays(today, -90)), [workouts, exs, today])
  const ids = useMemo(() => { const c = new Map<string, number>(); for (const w of workouts) for (const e of w.exercises) if (workSets(e).length) c.set(e.exerciseId, (c.get(e.exerciseId) ?? 0) + 1); return [...c].sort((a, b) => b[1] - a[1]).map((x) => x[0]).filter((i) => exs.has(i)) }, [workouts, exs]), [id, setId] = useState<string | null>(null), cur = id ?? ids[0], ex = cur ? exs.get(cur) : undefined
  const h = ex ? exerciseHistory(ex.id, workouts, ex) : [], load = weeklyLoad(workouts, exs, today), hasLoad = load.some((l) => l.load !== null)
  if (!workouts.length) return <Empty title="No workouts yet" text="Finish your first workout and strength charts appear here." action={<Btn variant="primary" onClick={() => go('/workout')}>Go to Workout</Btn>} />
  const lb = h.map((s) => fmtDate(s.date)), xs = h.map((s) => daysBetween(h[0].date, s.date)), t = ex ? strengthTrend(h, ex) : null
  return <>
    <Card><H2>Exercise progress</H2><select aria-label="Exercise" className={`${inputCls} mb-3`} value={cur} onChange={(e) => setId(e.target.value)}>{ids.map((i) => <option key={i} value={i}>{exs.get(i)!.name}</option>)}</select>
      {h.length > 1 && t ? <><h3 className="mb-1 text-sm text-ink2">{t.label}</h3><StrengthChart t={t} />{!ex?.timed && !ex?.kind && t.kind !== 'reps' && <><h3 className="mt-3 mb-1 text-sm text-ink2">Volume per session (kg)</h3><LineChart title="Volume per session" unit="kg" labels={lb} xs={xs} series={[{ name: 'Volume', color: 3, values: h.map((s) => s.volume) }]} /></>}</> : <p className="text-sm text-ink2">One session logged. The trend shows after the second.</p>}
      <Btn full size="sm" className="mt-3" onClick={() => go(`/exercise/${cur}`)}>Full exercise history</Btn></Card>
    <Card><H2>Change over 90 days</H2>{prog.length ? <List>{prog.slice(0, 8).map((p) => <Row key={p.exerciseId} title={p.name} sub={`${kg(p.from)} to ${kg(p.to)} ${p.unit}, ${plural(p.sessions, 'session')}`} right={<span className={`num text-lg ${p.pct > 0 ? 'text-good' : 'text-ink2'}`}>{p.pct > 0 ? '+' : ''}{p.pct}%</span>} onClick={() => go(`/exercise/${p.exerciseId}`)} />)}</List> : <p className="text-sm text-ink2">Repeat an exercise at least twice to see change.</p>}</Card>
    <Card><H2>Weekly volume (kg)</H2><BarChart name="Volume" title="Weekly training volume" unit="kg" labels={load.map((l) => fmtDate(l.week))} values={load.map((l) => l.volume)} /></Card>
    <Card><H2>Training load</H2><p className="mb-2 text-sm text-ink2">{hasLoad ? 'Minutes multiplied by average effort (RPE). A jump of more than about a third in one week is a sign to go easier.' : 'Log reps in reserve on your sets to see training load.'}</p>{hasLoad && <BarChart name="Load" title="Weekly training load" color={3} labels={load.map((l) => fmtDate(l.week))} values={load.map((l) => l.load)} />}</Card>
    <Card><H2>Personal records</H2>{prs.length ? <List>{prs.slice(0, 10).map((p, i) => <Row key={i} title={p.name} sub={`${prText(p, exs.get(p.exerciseId))}, ${relDay(p.date, today).toLowerCase()}`} to={`/exercise/${p.exerciseId}`} />)}</List> : <p className="text-sm text-ink2">The first session of a lift sets the baseline. Beat it and it shows up here.</p>}</Card>
  </>
}

function MuscleTab() {
  const { workouts, exs, today, profile } = useData(), [off, setOff] = useState(0), wk = addDays(weekStart(today), -7 * off), s = weeklyMuscleSets(workouts, exs, wk), range = volumeRange(profile.experience), [m, setM] = useState<Muscle>('chest')
  const trend = Array.from({ length: 8 }, (_, i) => addDays(weekStart(today), -7 * (7 - i))).map((w) => ({ w, v: weeklyMuscleSets(workouts, exs, w)[m]?.sets ?? 0 })), total = MUSCLES.reduce((a, x) => a + (s[x.id]?.direct ?? 0), 0)
  if (!workouts.length) return <Empty title="No workouts yet" text="Finish a workout to see how your sets are spread across muscles." action={<Btn variant="primary" onClick={() => go('/workout')}>Go to Workout</Btn>} />
  return <><Seg label="Week" value={off} onChange={setOff} options={[{ id: 0, label: 'This week' }, { id: 1, label: 'Last week' }, { id: 2, label: '2 weeks ago' }]} />
    <Card><H2>Muscles trained</H2><BodyMap heat={muscleHeat(workouts, exs, wk, profile.experience)} label="Front and back of the body. Brighter muscles had more sets." className="mx-auto h-72" /><p className="mt-3 text-center text-sm text-ink2">Full colour means enough sets for the week.</p></Card>
    <Card><H2>Sets per muscle</H2><RangeBars unit="sets" range={range} rows={MUSCLES.map((x) => ({ label: x.label, value: s[x.id]?.sets ?? 0, note: s[x.id]?.days ? `${s[x.id].days}× a week` : undefined }))} /><p className="mt-3 text-sm text-ink3">Main muscles count as 1 set, supporting muscles as half. The range is a guide for your level. More is only better while you recover and progress. Arms, neck and forearms often need less.</p></Card>
    {total > 0 && <Card><H2>Where your sets go</H2><List>{MUSCLES.filter((x) => s[x.id]?.direct).sort((a, b) => s[b.id].direct - s[a.id].direct).map((x) => <div key={x.id} className="flex justify-between py-2"><span>{x.label}</span><span className="text-ink2 tabular-nums">{s[x.id].direct} sets, {Math.round((s[x.id].direct / total) * 100)}%</span></div>)}</List></Card>}
    <Card><H2>Eight-week trend</H2><select aria-label="Muscle" className={`${inputCls} mb-3`} value={m} onChange={(e) => setM(e.target.value as Muscle)}>{MUSCLES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select><BarChart name="Sets" title={`Weekly sets for ${muscleLabel(m)}`} unit="sets" labels={trend.map((t) => fmtDate(t.w))} values={trend.map((t) => t.v)} refLine={{ value: range[0], label: `Useful minimum ${range[0]}` }} /></Card></>
}

function NutritionTab() {
  const { foodLogs, calc, today } = useData(), T = calc.targets, [n, setN] = useState(14), days = lastDays(n, today), map = new Map(dailyTotals(foodLogs).map((d) => [d.date, d])), logged = days.map((d) => map.get(d)).filter((d): d is NonNullable<typeof d> => !!d && d.date !== today)
  if (!foodLogs.length) return <Empty title="No food logged yet" text="Log a day of meals to see your averages and trends." action={<Btn variant="primary" onClick={() => go('/nutrition')}>Log food</Btn>} />
  const G = calc.goalKcal, band = kcalBand(calc), hit = logged.filter((d) => d.kcal >= band.lo && d.kcal <= band.hi).length, pHit = logged.filter((d) => d.p >= T.protein * 0.9).length, lb = days.map((d) => fmtDate(d, n > 14 ? { day: 'numeric', month: 'short' } : { day: 'numeric' }))
  const weeks = [...new Set([...map.keys()].map(weekStart))].sort().slice(-8).map((w) => { const l = [...map.values()].filter((d) => weekStart(d.date) === w && d.date !== today); return { w, n: l.length, k: mean(l.map((d) => d.kcal)), p: mean(l.map((d) => d.p)), c: mean(l.map((d) => d.cost)) } }).filter((x) => x.n)
  return <><Seg label="Range" value={n} onChange={setN} options={[{ id: 7, label: '7 days' }, { id: 14, label: '14 days' }, { id: 30, label: '30 days' }]} />
    <Card className="grid grid-cols-2 gap-4"><Stat label="Average calories" value={num(mean(logged.map((d) => d.kcal)))} unit="kcal" sub={`Goal ${num(G)}`} /><Stat label="Average protein" value={num(mean(logged.map((d) => d.p)))} unit="g" sub={`Target ${T.protein}`} /><Stat label="Calories on target" value={`${hit}/${logged.length}`} unit="days" sub={calc.buffer ? 'Goal to full target' : 'Within 10%'} /><Stat label="Protein on target" value={`${pHit}/${logged.length}`} unit="days" sub="90% or more" /></Card>
    <Card><H2>Calories a day</H2><BarChart name="Calories" title="Calories per day" unit="kcal" labels={lb} values={days.map((d) => (map.has(d) ? Math.round(map.get(d)!.kcal) : null))} refLine={{ value: G, label: `Goal ${num(G)}` }} /></Card>
    <Card><H2>Protein a day (g)</H2><BarChart name="Protein" title="Protein per day" color={3} unit="g" labels={lb} values={days.map((d) => (map.has(d) ? Math.round(map.get(d)!.p) : null))} refLine={{ value: T.protein, label: `Target ${T.protein}` }} /></Card>
    {weeks.length > 0 && <Card><H2>Weekly averages</H2><div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-right text-ink3"><th className="py-1 text-left font-medium">Week of</th><th className="font-medium">Days</th><th className="font-medium">kcal</th><th className="font-medium">Protein</th><th className="font-medium">₹ a day</th></tr></thead><tbody>{[...weeks].reverse().map((x) => <tr key={x.w} className="border-t border-line text-right tabular-nums"><td className="py-2 text-left">{fmtDate(x.w)}</td><td>{x.n}</td><td>{num(x.k)}</td><td>{num(x.p)} g</td><td>{num(x.c)}</td></tr>)}</tbody></table></div></Card>}</>
}

export function RecoverySheet({ onClose }: { onClose: () => void }) {
  const { today, recovery, profile } = useData(), r = recovery.find((x) => x.date === today), [v, setV] = useState<Partial<RecoveryLog>>({ sleepHours: r?.sleepHours ?? profile.sleepHours, sleepQuality: r?.sleepQuality, soreness: r?.soreness, energy: r?.energy, readiness: r?.readiness, steps: r?.steps, restDay: r?.restDay }), set = (p: Partial<RecoveryLog>) => setV((o) => ({ ...o, ...p }))
  return <Sheet title="Recovery check-in" onClose={onClose} footer={<Btn full size="lg" variant="primary" onClick={async () => { await upsertDay(db.recovery, today, Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined && x !== null))); toast('Check-in saved'); onClose() }}>Save check-in</Btn>}><div className="flex flex-col gap-5">
    <Group label="Sleep last night (hours)"><Stepper label="Sleep hours" step={0.5} max={16} value={v.sleepHours ?? 7} onChange={(sleepHours) => set({ sleepHours })} /></Group>
    <Scale5 label="Sleep quality" value={v.sleepQuality} onChange={(sleepQuality) => set({ sleepQuality })} low="Poor" high="Great" /><Scale5 label="Energy" value={v.energy} onChange={(energy) => set({ energy })} low="Drained" high="Fresh" /><Scale5 label="Muscle soreness" value={v.soreness} onChange={(soreness) => set({ soreness })} low="None" high="Very sore" /><Scale5 label="Ready to train" value={v.readiness} onChange={(readiness) => set({ readiness })} low="Not at all" high="Fully" />
    <Field label="Steps so far today"><NumInput dp={0} max={100000} value={v.steps} onChange={(n) => set({ steps: n ?? undefined })} /></Field><Toggle label="Rest day" sub="Mark a planned day off" on={!!v.restDay} onChange={(restDay) => set({ restDay })} /></div></Sheet>
}
function RecoveryTab() {
  const { recovery, today, coach, workouts } = useData(), [open, setOpen] = useState(false), days = lastDays(14, today), map = new Map(recovery.map((r) => [r.date, r])), t = map.get(today), w = lastDays(7, today).map((d) => map.get(d)).filter((x): x is RecoveryLog => !!x)
  const av = (k: keyof RecoveryLog, dp = 1) => { const v = w.map((r) => r[k]).filter((x): x is number => typeof x === 'number'); return v.length ? round(mean(v), dp) : null }, ins = insights(coach).filter((i) => i.area === 'recovery'), lb = days.map((d) => fmtDate(d, { day: 'numeric' })), trained = new Set(workouts.map((x) => x.date)), restDays = lastDays(7, today).filter((d) => !trained.has(d)).length
  return <><Card><H2>{t?.readiness || t?.sleepHours ? "Today's check-in is done" : 'How do you feel today?'}</H2><Btn full variant={t?.readiness ? 'soft' : 'primary'} onClick={() => setOpen(true)}>{t?.readiness ? 'Update check-in' : 'Check in'}</Btn></Card>
    {ins.map((i) => <InsightCard key={i.id} i={i} />)}
    {!recovery.length ? <Empty title="No check-ins yet" text="Ten seconds a day is enough to spot when poor sleep or soreness is holding you back." /> : <>
      <Card className="grid grid-cols-3 gap-4"><Stat label="Sleep" value={av('sleepHours') ?? '–'} unit="h" /><Stat label="Energy" value={av('energy') ?? '–'} unit="/ 5" /><Stat label="Soreness" value={av('soreness') ?? '–'} unit="/ 5" /><Stat label="Water" value={av('waterMl') ? round(av('waterMl')! / 1000, 1) : '–'} unit="L" /><Stat label="Steps" value={av('steps') ? num(av('steps', 0)!) : '–'} /><Stat label="Rest days" value={restDays} unit="of 7" /><p className="col-span-3 text-sm text-ink3">Averages for the last 7 days</p></Card>
      <Card><H2>Sleep (hours)</H2><BarChart name="Sleep" title="Sleep per night" unit="h" labels={lb} values={days.map((d) => map.get(d)?.sleepHours ?? null)} refLine={{ value: 7, label: 'Adult minimum 7' }} /></Card>
      <Card><H2>Energy and soreness (1-5)</H2><LineChart title="Energy and soreness" labels={lb} series={[{ name: 'Energy', color: 1, values: days.map((d) => map.get(d)?.energy ?? null) }, { name: 'Soreness', color: 2, values: days.map((d) => map.get(d)?.soreness ?? null) }]} /></Card></>}
    <p className="px-1 text-sm text-ink3">These are patterns in what you log, not a diagnosis. See a doctor or physio about pain, or tiredness that doesn't lift.</p>{open && <RecoverySheet onClose={() => setOpen(false)} />}</>
}

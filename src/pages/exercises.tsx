import { useMemo, useState } from 'react'
import { ExternalLink, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { db } from '../db/db'
import type { Equipment, Exercise, Muscle } from '../db/types'
import { EQUIPMENT, equipLabel, EXERCISES, MUSCLES, muscleLabel } from '../data/exercises'
import { canDo } from '../data/splits'
import { exerciseHistory, personalRecords, prText, strengthTrend } from '../engine/training'
import { useData } from '../store'
import { daysBetween, fmtDate, kg, num, plural, relDay, uid } from '../util'
import { back, go } from '../router'
import { Btn, Card, Chip, Chips, Confirm, Empty, Field, Group, H2, IconBtn, inputCls, List, Row, Screen, Seg, Sheet, Stat, Stepper, toast, Toggle } from '../ui/kit'
import { LineChart } from '../ui/charts'
import { StrengthChart } from '../ui/StrengthChart'

export function useExerciseSearch(muscleInit: Muscle | null = null) {
  const { exs, profile, workouts } = useData(), [q, setQ] = useState(''), [m, setM] = useState<Muscle | null>(muscleInit), [mine, setMine] = useState(false)
  const count = useMemo(() => { const c = new Map<string, number>(); for (const w of workouts) for (const e of w.exercises) c.set(e.exerciseId, (c.get(e.exerciseId) ?? 0) + 1); return c }, [workouts])
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const list = [...exs.values()].filter((e) => !e.hidden && (!m || e.muscle === m) && (!mine || canDo(e, profile.equipment)) && words.every((w) => `${e.name} ${muscleLabel(e.muscle)} ${e.equipment.map(equipLabel).join(' ')}`.toLowerCase().includes(w)))
    .sort((a, b) => (count.get(b.id) ?? 0) - (count.get(a.id) ?? 0) || a.name.localeCompare(b.name))
  const ui = <div className="flex flex-col gap-3">
    <div className="relative"><Search size={18} className="absolute top-3.5 left-3 text-ink3" aria-hidden /><input className={`${inputCls} pl-10`} type="search" placeholder="Search name, muscle or equipment" aria-label="Search exercises" value={q} onChange={(e) => setQ(e.target.value)} /></div>
    <div className="scroll-x -mx-5 flex gap-2 px-5"><Chip on={mine} onClick={() => setMine(!mine)}>My equipment</Chip>{MUSCLES.map((x) => <Chip key={x.id} on={m === x.id} onClick={() => setM(m === x.id ? null : x.id)}>{x.label}</Chip>)}</div></div>
  return { list, ui, q }
}
const line = (e: Exercise) => `${muscleLabel(e.muscle)}, ${e.equipment.map(equipLabel).join(' + ').toLowerCase()}`

export function ExercisePicker({ onPick, onClose, title = 'Add exercise', muscle = null }: { onPick: (e: Exercise) => void; onClose: () => void; title?: string; muscle?: Muscle | null }) {
  const s = useExerciseSearch(muscle), [create, setCreate] = useState(false)
  return <Sheet title={title} onClose={onClose}>{s.ui}<List>{s.list.map((e) => <Row key={e.id} title={e.name} sub={line(e)} right={<Plus size={20} className="text-accent-text" />} onClick={() => onPick(e)} />)}</List>
    {!s.list.length && <p className="py-6 text-center text-ink2">No match. Create it instead.</p>}<Btn full icon={Plus} className="mt-3" onClick={() => setCreate(true)}>Create an exercise</Btn>
    {create && <ExerciseForm name={s.q} onClose={() => setCreate(false)} onSaved={onPick} />}</Sheet>
}

export function Library() {
  const s = useExerciseSearch(), [create, setCreate] = useState(false)
  return <Screen title="Exercises" sub={plural(s.list.length, 'exercise')} backTo="/workout" right={<IconBtn icon={Plus} label="Create exercise" onClick={() => setCreate(true)} />}>{s.ui}
    <Card className="py-1"><List>{s.list.map((e) => <Row key={e.id} title={e.name} sub={`${line(e)}${e.custom ? ', yours' : ''}`} to={`/exercise/${e.id}`} />)}</List>{!s.list.length && <p className="py-6 text-center text-ink2">Nothing matches those filters.</p>}</Card>
    {create && <ExerciseForm onClose={() => setCreate(false)} onSaved={(e) => { setCreate(false); go(`/exercise/${e.id}`) }} />}</Screen>
}

export function ExerciseForm({ base, name = '', onClose, onSaved }: { base?: Exercise; name?: string; onClose: () => void; onSaved: (e: Exercise) => void }) {
  const [e, setE] = useState<Exercise>(base ?? { id: `c_${uid()}`, name, muscle: 'chest', secondary: [], equipment: ['dumbbell'], category: 'isolation', level: 'beginner', sets: 3, repMin: 8, repMax: 12, steps: [], mistakes: [], custom: true })
  const [steps, setSteps] = useState(e.steps.join('\n')), [mist, setMist] = useState(e.mistakes.join('\n')), [err, setErr] = useState('')
  const set = (p: Partial<Exercise>) => setE((x) => ({ ...x, ...p }))
  const save = async () => {
    if (!e.name.trim()) { setErr('Give the exercise a name'); return }
    if (e.link && !/^https?:\/\//i.test(e.link)) { setErr('Links must start with https://'); return }
    const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean)
    const out: Exercise = { ...e, name: e.name.trim(), equipment: e.equipment.length ? e.equipment : ['bodyweight'], secondary: e.secondary.filter((m) => m !== e.muscle), repMax: Math.max(e.repMax, e.repMin), steps: lines(steps), mistakes: lines(mist), bwFactor: e.bwFactor || undefined }
    await db.exercises.put(out); toast(base ? 'Exercise updated' : 'Exercise created'); onSaved(out)
  }
  return <Sheet title={base ? 'Edit exercise' : 'New exercise'} onClose={onClose} footer={<>{err && <p role="alert" className="mb-2 text-sm text-bad">{err}</p>}<Btn full variant="primary" onClick={save}>Save exercise</Btn></>}><div className="flex flex-col gap-5 pt-1">
    <Field label="Name"><input className={inputCls} value={e.name} maxLength={80} onChange={(x) => { setErr(''); set({ name: x.target.value }) }} /></Field>
    <Field label="Main muscle"><select className={inputCls} value={e.muscle} onChange={(x) => set({ muscle: x.target.value as Muscle })}>{MUSCLES.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></Field>
    <Group label="Also works"><Chips value={e.secondary} onChange={(secondary) => set({ secondary })} options={MUSCLES.filter((m) => m.id !== e.muscle)} /></Group>
    <Group label="Equipment"><Chips value={e.equipment} onChange={(equipment: Equipment[]) => set({ equipment })} options={EQUIPMENT} /></Group>
    <Group label="Type"><Seg label="Type" value={e.category} onChange={(category) => set({ category })} options={[{ id: 'compound', label: 'Compound' }, { id: 'isolation', label: 'Isolation' }]} /></Group>
    <Group label="Difficulty"><Seg label="Difficulty" value={e.level} onChange={(level) => set({ level })} options={[{ id: 'beginner', label: 'Beginner' }, { id: 'intermediate', label: 'Intermediate' }, { id: 'advanced', label: 'Advanced' }]} /></Group>
    <div className="grid gap-4"><Group label="Sets"><Stepper label="Sets" dp={0} value={e.sets} min={1} max={10} onChange={(sets) => set({ sets })} /></Group><Group label={e.timed ? 'Shortest hold (sec)' : 'Lowest reps'}><Stepper label="Lowest reps" dp={0} value={e.repMin} min={1} max={300} onChange={(repMin) => set({ repMin })} /></Group><Group label={e.timed ? 'Longest hold (sec)' : 'Highest reps'}><Stepper label="Highest reps" dp={0} value={e.repMax} min={1} max={300} onChange={(repMax) => set({ repMax })} /></Group></div>
    <Toggle label="Measured in seconds" sub="For holds and carries" on={!!e.timed} onChange={(timed) => set({ timed: timed || undefined })} />
    <Toggle label="Uses my body weight" sub="Counts body weight towards volume" on={!!e.bwFactor} onChange={(b) => set({ bwFactor: b ? 0.65 : undefined })} />
    <Field label="Instructions" hint="One step per line"><textarea rows={4} className={`${inputCls} h-auto py-3`} value={steps} onChange={(x) => setSteps(x.target.value)} /></Field>
    <Field label="Common mistakes" hint="One per line"><textarea rows={3} className={`${inputCls} h-auto py-3`} value={mist} onChange={(x) => setMist(x.target.value)} /></Field>
    <Field label="Video or image link (optional)"><input className={inputCls} type="url" inputMode="url" placeholder="https://" value={e.link ?? ''} onChange={(x) => { setErr(''); set({ link: x.target.value.trim() || undefined }) }} /></Field>
  </div></Sheet>
}

export function HowTo({ ex }: { ex: Exercise }) {
  const link = ex.link && /^https?:\/\//i.test(ex.link) ? ex.link : `https://www.youtube.com/results?search_query=${encodeURIComponent(`${ex.name} proper form`)}`
  return <div className="flex flex-col gap-4">
    {ex.steps.length > 0 && <div><h3 className="mb-2 font-semibold">How to do it</h3><ol className="flex flex-col gap-2">{ex.steps.map((s, i) => <li key={i} className="flex gap-3 text-ink2"><span className="num w-4 shrink-0 text-lg leading-6 text-ink">{i + 1}</span>{s}</li>)}</ol></div>}
    {ex.mistakes.length > 0 && <div><h3 className="mb-2 font-semibold">Common mistakes</h3><ul className="ml-4 list-disc text-ink2">{ex.mistakes.map((s) => <li key={s}>{s}</li>)}</ul></div>}
    <a href={link} target="_blank" rel="noreferrer noopener" className="inline-flex min-h-11 items-center gap-2 font-semibold text-accent-text"><ExternalLink size={18} aria-hidden />{ex.link ? 'Open your reference link' : 'Find a video on YouTube'}</a></div>
}

export function ExerciseDetail({ id }: { id: string }) {
  const { exs, workouts, today, plans } = useData(), ex = exs.get(id), [edit, setEdit] = useState(false), [del, setDel] = useState(false)
  const h = useMemo(() => exerciseHistory(id, workouts, ex), [id, workouts, ex]), prs = useMemo(() => personalRecords(workouts, exs).filter((p) => p.exerciseId === id), [workouts, exs, id])
  if (!ex) return <Screen title="Exercise not found" backTo="/workout/library"><Empty title="It may have been deleted" text="Workouts that used it are still in your history." /></Screen>
  const labels = h.map((s) => fmtDate(s.date)), xs = h.map((s) => daysBetween(h[0].date, s.date)), es = h.map((s) => s.e1rm), hasE = es.some((x) => x !== null), t = strengthTrend(h, ex)
  const builtIn = EXERCISES.some((e) => e.id === id), used = plans.filter((p) => p.days.some((d) => d.items.some((i) => i.exerciseId === id)))
  return <Screen title={ex.name} sub={`${ex.category === 'compound' ? 'Compound' : 'Isolation'}, ${ex.level}`} backTo="/workout/library" right={<IconBtn icon={Pencil} label="Edit exercise" onClick={() => setEdit(true)} />}>
    <Card><div className="grid grid-cols-2 gap-4 text-sm"><div><div className="text-ink3">Main muscle</div>{muscleLabel(ex.muscle)}</div><div><div className="text-ink3">Also works</div>{ex.secondary.map(muscleLabel).join(', ') || 'None'}</div><div><div className="text-ink3">Equipment</div>{ex.equipment.map(equipLabel).join(' + ')}</div><div><div className="text-ink3">Recommended</div>{ex.sets} × {ex.repMin}-{ex.repMax} {ex.timed ? 'sec' : 'reps'}</div></div></Card>
    {h.length > 0 && <Card><H2>Your history</H2><div className="mb-4 grid grid-cols-3 gap-3"><Stat label="Heaviest" value={kg(Math.max(...h.map((s) => s.topKg)))} unit="kg" />{hasE ? <Stat label="Est. 1RM" value={kg(Math.max(...es.filter((x): x is number => x !== null)))} unit="kg" /> : <Stat label={ex.timed ? 'Longest' : 'Most reps'} value={Math.max(...h.map((s) => s.bestReps))} unit={ex.timed ? 'sec' : ''} />}<Stat label="Sessions" value={h.length} /></div>
      {h.length > 1 && <><h3 className="mb-1 text-sm text-ink2">{t.label}</h3><StrengthChart t={t} />
        {!ex.timed && t.kind !== 'reps' && <><h3 className="mt-4 mb-1 text-sm text-ink2">Volume per session (kg)</h3><LineChart title="Volume per session" labels={labels} xs={xs} unit="kg" series={[{ name: 'Volume', color: 3, values: h.map((s) => s.volume) }]} /></>}</>}</Card>}
    {prs.length > 0 && <Card><H2>Personal records</H2><List>{prs.slice(0, 5).map((p, i) => <Row key={i} title={prText(p, ex.timed)} sub={relDay(p.date, today)} />)}</List></Card>}
    {h.length > 0 && <Card><H2>Sessions</H2><List>{[...h].reverse().slice(0, 12).map((s) => <Row key={s.workoutId} title={relDay(s.date, today)} sub={`${s.sets.map((x) => (x.kg ? `${kg(x.kg)} × ${x.reps}` : x.reps)).join(', ')}${s.volume ? `. ${num(s.volume)} kg volume` : ''}`} to={`/history/${s.workoutId}`} />)}</List></Card>}
    <Card><HowTo ex={ex} /></Card>
    <Btn variant="ghost" icon={Trash2} onClick={() => setDel(true)}>{ex.custom ? 'Delete exercise' : 'Hide from library'}</Btn>
    {builtIn && !ex.custom && ex !== EXERCISES.find((e) => e.id === id) && <Btn variant="ghost" onClick={async () => { await db.exercises.delete(id); toast('Original restored') }}>Undo my edits</Btn>}
    {edit && <ExerciseForm base={ex} onClose={() => setEdit(false)} onSaved={() => setEdit(false)} />}
    {del && <Confirm title={ex.custom ? 'Delete this exercise?' : 'Hide this exercise?'} text={`${used.length ? `It is used in ${used.map((p) => p.name).join(', ')} and will be skipped there. ` : ''}Past workouts keep their records.`} yes={ex.custom ? 'Delete' : 'Hide'} onClose={() => setDel(false)} onYes={async () => { await db.exercises.put({ ...ex, hidden: true }); back('/workout/library'); toast('Removed from library', () => void db.exercises.put({ ...ex, hidden: undefined })) }} />}
  </Screen>
}

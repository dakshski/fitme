import { useDeferredValue, useMemo, useState } from 'react'
import { Ban, Check, ExternalLink, ListChecks, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { db, setChoice } from '../db/db'
import type { Equipment, Exercise, Muscle } from '../db/types'
import { EQUIPMENT, equipLabel, EXERCISES, type ExerciseGroup, groupOf, GROUPS, KIND_LABEL, MUSCLES, muscleLabel, searchScore } from '../data/exercises'
import { canDo, choices } from '../data/splits'
import { exerciseHistory, personalRecords, prText, strengthTrend, unitOf } from '../engine/training'
import { useData } from '../store'
import { daysBetween, fmtDate, kg, num, plural, relDay, uid } from '../util'
import { back, go } from '../router'
import { Btn, Card, Chip, Chips, Confirm, cx, Empty, Field, Group, H2, IconBtn, inputCls, List, Row, Screen, Seg, Sheet, Stat, Stepper, toast, Toggle } from '../ui/kit'
import { LineChart } from '../ui/charts'
import { BodyMap, MuscleThumb } from '../ui/body'
import { heatOf } from '../ui/hero'
import { StrengthChart } from '../ui/StrengthChart'

const PAGE = 50
export function useExerciseSearch({ group = null, noSkips = false, status = 'all' }: { group?: ExerciseGroup | null; noSkips?: boolean; status?: 'all' | 'pick' | 'skip' } = {}) {
  const { exs, profile, workouts } = useData(), [q, setQ] = useState(''), [g, setG] = useState<ExerciseGroup | null>(group), [mine, setMine] = useState(false), late = useDeferredValue(q)
  const count = useMemo(() => { const c = new Map<string, number>(); for (const w of workouts) for (const e of w.exercises) c.set(e.exerciseId, (c.get(e.exerciseId) ?? 0) + 1); return c }, [workouts])
  const { picks, skips } = useMemo(() => choices(profile), [profile])
  const list = useMemo(() => {
    const out: { e: Exercise; s: number }[] = [], ask = late.trim() !== ''
    for (const e of exs.values()) {
      if (e.hidden || (g && groupOf(e) !== g) || (mine && !picks.has(e.id) && !canDo(e, profile.equipment)) || (noSkips && skips.has(e.id)) || (status === 'pick' && !picks.has(e.id)) || (status === 'skip' && !skips.has(e.id))) continue
      const s = searchScore(e, late); if (s) out.push({ e, s })
    }
    // While browsing, the order stays put when you tick something on the picks screen. When searching, library order puts common lifts first.
    return out.sort((a, b) => b.s - a.s || (count.get(b.e.id) ?? 0) - (count.get(a.e.id) ?? 0) || (ask ? 0 : a.e.name.localeCompare(b.e.name))).map((x) => x.e)
  }, [exs, late, g, mine, count, noSkips, status, profile.equipment, status !== 'all' || noSkips || mine ? picks : null, status !== 'all' || noSkips ? skips : null]) // eslint-disable-line
  const key = `${late}|${g}|${mine}|${status}`, [more, setMore] = useState({ key, n: PAGE }), n = more.key === key ? more.n : PAGE
  const ui = <div className="flex flex-col gap-3">
    <div className="relative"><Search size={18} className="absolute top-3.5 left-3 text-ink3" aria-hidden /><input className={`${inputCls} pl-10`} type="search" placeholder="Search name, muscle or equipment" aria-label="Search exercises" value={q} onChange={(e) => setQ(e.target.value)} /></div>
    <div className="scroll-x -mx-4 flex gap-2 px-4"><Chip on={mine} onClick={() => setMine(!mine)}>My equipment</Chip>{GROUPS.map((x) => <Chip key={x.id} on={g === x.id} onClick={() => setG(g === x.id ? null : x.id)}>{x.label}</Chip>)}</div></div>
  return { list, shown: list.slice(0, n), more: list.length > n ? <Btn full className="my-3" onClick={() => setMore({ key, n: n + PAGE })}>Show more ({list.length - n} left)</Btn> : null, ui, q, picks, skips }
}
export const line = (e: Exercise) => `${e.kind ? `${KIND_LABEL[e.kind]}, ${muscleLabel(e.muscle).toLowerCase()}` : muscleLabel(e.muscle)}, ${e.equipment.map(equipLabel).join(' + ').toLowerCase()}`

export function ExercisePicker({ onPick, onClose, title = 'Add exercise', group = null, noSkips }: { onPick: (e: Exercise) => void; onClose: () => void; title?: string; group?: ExerciseGroup | null; noSkips?: boolean }) {
  const { profile } = useData(), [only, setOnly] = useState(false), s = useExerciseSearch({ group, noSkips, status: only ? 'pick' : 'all' }), [create, setCreate] = useState(false)
  // Picks lead the list here, because this is where you choose what to train.
  const rows = useMemo(() => [...s.shown].sort((a, b) => (s.q ? 0 : Number(s.picks.has(b.id)) - Number(s.picks.has(a.id)))), [s.shown, s.picks, s.q])
  return <Sheet title={title} onClose={onClose}>{s.ui}{!!profile.picks?.length && <div className="mt-3"><Seg label="Show" value={only ? 'mine' : 'all'} onChange={(v) => setOnly(v === 'mine')} options={[{ id: 'all', label: 'All exercises' }, { id: 'mine', label: 'I do these' }]} /></div>}
    <List>{rows.map((e) => <Row key={e.id} lead={<MuscleThumb ex={e} size={44} />} title={e.name} sub={`${s.picks.has(e.id) ? 'You do this. ' : s.skips.has(e.id) ? 'Marked never suggest. ' : ''}${line(e)}`} right={<Plus size={20} className="shrink-0 text-accent-text" />} onClick={() => onPick(e)} />)}</List>{s.more}
    {!s.list.length && <p className="py-6 text-center text-ink2">No match. Create it instead.</p>}<Btn full icon={Plus} className="mt-3" onClick={() => setCreate(true)}>Create an exercise</Btn>
    {create && <ExerciseForm name={s.q} onClose={() => setCreate(false)} onSaved={onPick} />}</Sheet>
}

export function Library() {
  const s = useExerciseSearch(), [create, setCreate] = useState(false)
  return <Screen title="Exercises" sub={plural(s.list.length, 'exercise')} backTo="/workout" right={<><IconBtn icon={ListChecks} label="Pick my exercises" onClick={() => go('/workout/picks')} /><IconBtn icon={Plus} label="Create exercise" onClick={() => setCreate(true)} /></>}>{s.ui}
    <Card className="py-1"><List>{s.shown.map((e) => <Row key={e.id} lead={<MuscleThumb ex={e} size={44} />} title={e.name} sub={`${line(e)}${e.custom ? ', yours' : ''}`} to={`/exercise/${e.id}`} />)}</List>{s.more}{!s.list.length && <p className="py-6 text-center text-ink2">Nothing matches those filters.</p>}</Card>
    {create && <ExerciseForm onClose={() => setCreate(false)} onSaved={(e) => { setCreate(false); go(`/exercise/${e.id}`) }} />}</Screen>
}

/** "I do this" and "Never suggest" as two toggles. Tapping the active one clears it. */
export function ChoiceButtons({ ex, picked, skipped }: { ex: Exercise; picked: boolean; skipped: boolean }) {
  return <><button aria-pressed={picked} aria-label={`I do this: ${ex.name}`} title="I do this" onClick={() => void setChoice(ex.id, picked ? null : 'pick')} className={cx('grid size-11 shrink-0 place-items-center rounded-xl', picked ? 'bg-accent text-on-accent' : 'bg-raised text-ink2')}><Check size={20} aria-hidden /></button>
    <button aria-pressed={skipped} aria-label={`Never suggest: ${ex.name}`} title="Never suggest" onClick={() => void setChoice(ex.id, skipped ? null : 'skip')} className={cx('grid size-11 shrink-0 place-items-center rounded-xl', skipped ? 'bg-bad-fill text-white' : 'bg-raised text-ink2')}><Ban size={19} aria-hidden /></button></>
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
    <Group label="Kind" hint={e.kind ? 'Not counted in sets per muscle, volume or strength.' : undefined}><Seg label="Kind" value={e.kind ?? 'strength'} onChange={(k) => set(k === 'strength' ? { kind: undefined, minutes: undefined, ...(e.kind ? { timed: undefined, sets: 3, repMin: 8, repMax: 12 } : {}) } : k === 'cardio' ? { kind: k, timed: true, minutes: true, bwFactor: undefined, sets: 1, repMin: 15, repMax: 30 } : { kind: k, timed: true, minutes: undefined, bwFactor: undefined, sets: 2, repMin: 20, repMax: 45 })} options={[{ id: 'strength', label: 'Strength' }, { id: 'cardio', label: 'Cardio' }, { id: 'mobility', label: 'Stretching' }]} /></Group>
    {!e.kind && <Group label="Type"><Seg label="Type" value={e.category} onChange={(category) => set({ category })} options={[{ id: 'compound', label: 'Compound' }, { id: 'isolation', label: 'Isolation' }]} /></Group>}
    <Group label="Difficulty"><Seg label="Difficulty" value={e.level} onChange={(level) => set({ level })} options={[{ id: 'beginner', label: 'Beginner' }, { id: 'intermediate', label: 'Intermediate' }, { id: 'advanced', label: 'Advanced' }]} /></Group>
    <div className="grid gap-4"><Group label="Sets"><Stepper label="Sets" dp={0} value={e.sets} min={1} max={10} onChange={(sets) => set({ sets })} /></Group><Group label={e.timed ? `Shortest time (${unitOf(e)})` : 'Lowest reps'}><Stepper label="Lowest reps" dp={0} value={e.repMin} min={1} max={300} onChange={(repMin) => set({ repMin })} /></Group><Group label={e.timed ? `Longest time (${unitOf(e)})` : 'Highest reps'}><Stepper label="Highest reps" dp={0} value={e.repMax} min={1} max={300} onChange={(repMax) => set({ repMax })} /></Group></div>
    {e.kind === 'cardio' ? <Toggle label="Measured in minutes" sub="Turn off for short intervals in seconds" on={!!e.minutes} onChange={(m) => set({ minutes: m || undefined })} /> : <Toggle label="Measured in seconds" sub="For holds and carries" on={!!e.timed} onChange={(timed) => set({ timed: timed || undefined })} />}
    {!e.kind && <Toggle label="Uses my body weight" sub="Counts body weight towards volume" on={!!e.bwFactor} onChange={(b) => set({ bwFactor: b ? 0.65 : undefined })} />}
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
  const { exs, workouts, today, plans, profile } = useData(), ex = exs.get(id), [edit, setEdit] = useState(false), [del, setDel] = useState(false)
  const h = useMemo(() => exerciseHistory(id, workouts, ex), [id, workouts, ex]), prs = useMemo(() => personalRecords(workouts, exs).filter((p) => p.exerciseId === id), [workouts, exs, id])
  if (!ex) return <Screen title="Exercise not found" backTo="/workout/library"><Empty title="It may have been deleted" text="Workouts that used it are still in your history." /></Screen>
  const labels = h.map((s) => fmtDate(s.date)), xs = h.map((s) => daysBetween(h[0].date, s.date)), es = h.map((s) => s.e1rm), hasE = es.some((x) => x !== null), t = strengthTrend(h, ex)
  const builtIn = EXERCISES.some((e) => e.id === id), used = plans.filter((p) => p.days.some((d) => d.items.some((i) => i.exerciseId === id)))
  const { picks, skips } = choices(profile), choice = picks.has(id) ? 'pick' : skips.has(id) ? 'skip' : 'none'
  return <Screen title={ex.name} sub={`${ex.kind ? KIND_LABEL[ex.kind] : ex.category === 'compound' ? 'Compound' : 'Isolation'}, ${ex.level}`} backTo="/workout/library" right={<IconBtn icon={Pencil} label="Edit exercise" onClick={() => setEdit(true)} />}>
    <Card><div className="flex items-center gap-4"><BodyMap heat={heatOf([{ exerciseId: ex.id, n: 1 }], exs)} className="h-44 shrink-0" /><div className="grid min-w-0 flex-1 gap-2.5 text-sm"><div><div className="text-ink3">Main muscle</div>{muscleLabel(ex.muscle)}</div><div><div className="text-ink3">Also works</div>{ex.secondary.map(muscleLabel).join(', ') || 'None'}</div><div><div className="text-ink3">Equipment</div>{ex.equipment.map(equipLabel).join(' + ')}</div><div><div className="text-ink3">Recommended</div>{ex.sets} × {ex.repMin}-{ex.repMax} {unitOf(ex)}</div></div></div>
      <div className="mt-4"><Seg label="My choice" value={choice} onChange={(c) => void setChoice(id, c === 'none' ? null : c)} options={[{ id: 'pick', label: 'I do this' }, { id: 'none', label: 'No choice' }, { id: 'skip', label: 'Never suggest' }]} /></div></Card>
    {h.length > 0 && <Card><H2>Your history</H2><div className="mb-4 grid grid-cols-3 gap-3">{!ex.kind && <Stat label="Heaviest" value={kg(Math.max(...h.map((s) => s.topKg)))} unit="kg" />}{hasE ? <Stat label="Est. 1RM" value={kg(Math.max(...es.filter((x): x is number => x !== null)))} unit="kg" /> : <Stat label={ex.timed ? 'Longest' : 'Most reps'} value={Math.max(...h.map((s) => s.bestReps))} unit={ex.timed ? unitOf(ex) : ''} />}<Stat label="Sessions" value={h.length} /></div>
      {h.length > 1 && <><h3 className="mb-1 text-sm text-ink2">{t.label}</h3><StrengthChart t={t} />
        {!ex.timed && !ex.kind && t.kind !== 'reps' && <><h3 className="mt-4 mb-1 text-sm text-ink2">Volume per session (kg)</h3><LineChart title="Volume per session" labels={labels} xs={xs} unit="kg" series={[{ name: 'Volume', color: 3, values: h.map((s) => s.volume) }]} /></>}</>}</Card>}
    {prs.length > 0 && <Card><H2>Personal records</H2><List>{prs.slice(0, 5).map((p, i) => <Row key={i} title={prText(p, ex)} sub={relDay(p.date, today)} />)}</List></Card>}
    {h.length > 0 && <Card><H2>Sessions</H2><List>{[...h].reverse().slice(0, 12).map((s) => <Row key={s.workoutId} title={relDay(s.date, today)} sub={`${s.sets.map((x) => (x.kg ? `${kg(x.kg)} × ${x.reps}` : x.reps)).join(', ')}${ex.timed || ex.kind ? ` ${unitOf(ex)}` : ''}${s.volume ? `. ${num(s.volume)} kg volume` : ''}`} to={`/history/${s.workoutId}`} />)}</List></Card>}
    <Card><HowTo ex={ex} /></Card>
    <Btn variant="ghost" icon={Trash2} onClick={() => setDel(true)}>{ex.custom ? 'Delete exercise' : 'Hide from library'}</Btn>
    {builtIn && !ex.custom && ex !== EXERCISES.find((e) => e.id === id) && <Btn variant="ghost" onClick={async () => { await db.exercises.delete(id); toast('Original restored') }}>Undo my edits</Btn>}
    {edit && <ExerciseForm base={ex} onClose={() => setEdit(false)} onSaved={() => setEdit(false)} />}
    {del && <Confirm title={ex.custom ? 'Delete this exercise?' : 'Hide this exercise?'} text={`${used.length ? `It is used in ${used.map((p) => p.name).join(', ')} and will be skipped there. ` : ''}Past workouts keep their records.`} yes={ex.custom ? 'Delete' : 'Hide'} onClose={() => setDel(false)} onYes={async () => { await db.exercises.put({ ...ex, hidden: true }); back('/workout/library'); toast('Removed from library', () => void db.exercises.put({ ...ex, hidden: undefined })) }} />}
  </Screen>
}

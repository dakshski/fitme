import { useState } from 'react'
import { db, upsertDay } from '../db/db'
import type { PlanDay, Readiness, Workout } from '../db/types'
import type { Data } from '../store'
import { useData } from '../store'
import { buildWorkoutExercise, closeWorkout, exerciseHistory, suggest, workSets } from '../engine/training'
import { dayKey, plural, relDay, round, uid } from '../util'
import { go } from '../router'
import { Btn, Card, Confirm, H2, Scale5, Sheet, toast } from '../ui/kit'

export async function startWorkout(data: Data, day: PlanDay | null, readiness: Readiness | null) {
  if (data.active) { go('/live'); return }
  const today = dayKey(), exercises = (day?.items ?? []).flatMap((it) => {
    const ex = data.exs.get(it.exerciseId); if (!ex || ex.hidden) return []
    return [buildWorkoutExercise(ex, it, suggest(ex, it, exerciseHistory(ex.id, data.workouts, ex), data.settings.increments, { today, readiness: readiness?.score }))]
  })
  const w: Workout = { id: uid(), name: day?.name ?? 'Free workout', planId: day ? data.plan?.id ?? null : null, dayId: day?.id ?? null, date: today, startedAt: Date.now(), endedAt: null, status: 'active', pausedMs: 0, pausedAt: null, exercises, notes: '', bodyweight: data.weight, readiness }
  await db.workouts.add(w)
  if (readiness) await upsertDay(db.recovery, today, { sleepQuality: readiness.sleep, energy: readiness.energy, soreness: readiness.soreness, readiness: Math.round(readiness.score) })
  go('/live')
}

export function StartSheet({ day, onClose }: { day: PlanDay | null; onClose: () => void }) {
  const data = useData(), r = data.recovery.find((x) => x.date === data.today)
  const [sleep, setSleep] = useState(r?.sleepQuality), [energy, setEnergy] = useState(r?.energy), [soreness, setSore] = useState(r?.soreness), [busy, setBusy] = useState(false)
  const ready = sleep && energy && soreness ? round((sleep + energy + (6 - soreness)) / 3, 1) : null
  const start = (x: Readiness | null) => { setBusy(true); void startWorkout(data, day, x) }
  return <Sheet title="How recovered are you?" onClose={onClose} footer={<div className="flex gap-3"><Btn size="lg" disabled={busy} onClick={() => start(null)}>Skip</Btn><Btn size="lg" full variant="primary" disabled={!ready || busy} onClick={() => start({ sleep: sleep!, energy: energy!, soreness: soreness!, score: ready! })}>Start {day?.name ?? 'workout'}</Btn></div>}>
    <div className="flex flex-col gap-5"><Scale5 label="Sleep quality" value={sleep} onChange={setSleep} low="Poor" high="Great" /><Scale5 label="Energy" value={energy} onChange={setEnergy} low="Drained" high="Fresh" /><Scale5 label="Muscle soreness" value={soreness} onChange={setSore} low="None" high="Very sore" />
      {ready !== null && ready <= 2 && <p className="rounded-xl bg-accent-soft p-3 text-sm">Low recovery today. Weights will stay the same as last time, and it's fine to stop sets early.</p>}</div></Sheet>
}

export const lastActivity = (w: Workout) => Math.max(w.startedAt, w.pausedAt ?? 0, ...w.exercises.flatMap((e) => e.sets.map((s) => s.doneAt ?? 0)))
export async function finishWorkout(w: Workout, at = Date.now()) { const c = closeWorkout(w, at); await db.workouts.put(c); localStorage.removeItem('rest'); return c }

/** Shown wherever a workout is open. After 4 idle hours it also offers to close it with what was logged. */
export function ActiveCard() {
  const { active: w, today } = useData(), [drop, setDrop] = useState(false)
  if (!w) return null
  const sets = w.exercises.flatMap(workSets).length, stale = Date.now() - lastActivity(w) > 4 * 36e5
  return <Card className="ring-2 ring-accent"><H2>{w.name} {stale ? 'was left open' : w.status === 'paused' ? 'is paused' : 'in progress'}</H2><p className="mb-4 text-ink2">{plural(sets, 'set')} logged, started {relDay(w.date, today).toLowerCase()}. Everything is saved.</p>
    <div className="flex flex-wrap gap-2"><Btn variant="primary" onClick={() => go('/live')}>Resume</Btn>{stale && sets > 0 && <Btn onClick={async () => { const c = await finishWorkout(w, lastActivity(w)); go(`/history/${c.id}?new`) }}>Finish with these sets</Btn>}{stale && <Btn variant="ghost" onClick={() => setDrop(true)}>Discard</Btn>}</div>
    {drop && <Confirm title="Discard this workout?" text={`${plural(sets, 'logged set')} will be removed.`} yes="Discard" onClose={() => setDrop(false)} onYes={async () => { await db.workouts.delete(w.id); toast('Workout discarded', () => void db.workouts.put(w)) }} />}</Card>
}

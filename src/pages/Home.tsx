import { useMemo, useState } from 'react'
import { ChevronRight, HeartPulse, MessageCircleQuestion, Play, ShieldAlert, Trophy, X } from 'lucide-react'
import { useData } from '../store'
import { durationSec, personalRecords, planDayFor, plannedPerWeek, prText, strengthProgress, weekStreak, workoutSets } from '../engine/training'
import { insights } from '../engine/coach'
import { totals } from '../engine/nutrition'
import { removeDemo } from '../db/demo'
import { addDays, clock, fmtDate, kg, num, plural, relDay, round, weekStart } from '../util'
import { go } from '../router'
import { Btn, Card, H2, IconBtn, List, Row, Screen, Stat, toast } from '../ui/kit'
import { Ring } from '../ui/charts'
import { DayPreview } from './workout'
import { ActiveCard, StartSheet } from './workout-actions'
import { MacroBars } from './nutrition'
import { BodySheet, RecoverySheet } from './progress'
import { InsightCard } from './coach'
import { WeekStrip } from './plans'
import { InstallHint } from '../ui/Install'

export default function Home() {
  const d = useData(), { today, plan, workouts, active, profile, calc, foodLogs, weight, recovery, exs, settings, body } = d, [sheet, setSheet] = useState<null | 'start' | 'weight' | 'recovery'>(null), [hide, setHide] = useState(sessionStorage.getItem('hideBackup'))
  const day = planDayFor(plan, today), done = workouts.find((w) => w.date === today), t = totals(foodLogs.filter((f) => f.date === today)), T = calc.targets, per = plannedPerWeek(plan, profile.trainingDays), ws = weekStart(today)
  const week = Array.from({ length: 7 }, (_, i) => workouts.some((w) => w.date === addDays(ws, i))), streak = weekStreak(workouts, today, per), prs = useMemo(() => personalRecords(workouts, exs), [workouts, exs]), prog = useMemo(() => strengthProgress(workouts, exs, addDays(today, -60)).filter((p) => p.pct > 0).slice(0, 3), [workouts, exs, today]), top = useMemo(() => insights(d.coach)[0], [d.coach])
  const r = recovery.find((x) => x.date === today), gained = round(weight - profile.startWeightKg, 1), demo = workouts.some((w) => w.sample) || foodLogs.some((f) => f.sample), hour = new Date().getHours()
  const real = workouts.filter((w) => !w.sample).length, backupDue = real >= 3 && Date.now() - (settings.lastExportAt ?? 0) > 14 * 864e5 && !hide
  return <Screen title={`${hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'}${profile.name ? `, ${profile.name}` : ''}`} sub={fmtDate(today, { weekday: 'long', day: 'numeric', month: 'long' })} right={<IconBtn icon={MessageCircleQuestion} label="My Fitness Coach" className="bg-surface text-accent-text" onClick={() => go('/coach')} />}>
    {demo && <div className="flex items-center gap-3 rounded-2xl bg-accent-soft py-2 pr-2 pl-4 text-sm"><span className="flex-1">You are looking at example data.</span><Btn size="sm" onClick={async () => { await removeDemo(); toast('Example data removed') }}>Remove</Btn></div>}
    <ActiveCard />
    {!active && (!plan ? <Card><H2>Choose your training plan</H2><p className="mb-4 text-ink2">Your day starts here once you have an active plan.</p><Btn full variant="primary" onClick={() => go('/workout/plans')}>Choose a plan</Btn></Card>
      : done ? <Card onClick={() => go(`/history/${done.id}`)}><div className="text-sm text-ink2">Today's workout</div><div className="num mt-0.5 text-3xl">{done.name} done</div><p className="mt-1 text-ink2">{plural(workoutSets(done), 'set')} in {clock(durationSec(done))}</p></Card>
        : day ? <Card><div className="text-sm text-ink2">Today's workout</div><div className="num mt-0.5 mb-2 text-3xl">{day.name}</div><details className="mb-4"><summary className="min-h-10 cursor-pointer py-2 text-ink2">{plural(day.items.length, 'exercise')}, about {Math.round(day.items.reduce((a, i) => a + i.sets * (i.restSec + 45), 0) / 60)} min</summary><DayPreview day={day} /></details><Btn full size="lg" variant="primary" icon={Play} disabled={!day.items.length} onClick={() => setSheet('start')}>Start workout</Btn></Card>
          : <Card><div className="text-sm text-ink2">Today</div><div className="num mt-0.5 text-3xl">Rest day</div><p className="mt-1 mb-3 text-ink2">Eat to target and sleep well. Missed a session? You can still do it.</p><Btn onClick={() => go('/workout')}>See workouts</Btn></Card>)}
    <Card onClick={() => go('/nutrition')}><div className="flex items-center gap-5"><Ring value={t.kcal} max={T.kcal}><div className="num text-3xl leading-none">{num(Math.abs(T.kcal - t.kcal))}</div><div className="text-sm text-ink2">kcal {T.kcal >= t.kcal ? 'left' : 'over'}</div></Ring><MacroBars t={t} target={T} /></div></Card>
    <Card><div className="flex items-end justify-between gap-3"><button className="flex-1 text-left" onClick={() => go('/progress')}><Stat label="Weight, 7-day average" value={kg(weight)} unit="kg" sub={`${gained ? `${gained > 0 ? '+' : ''}${kg(gained)} kg so far, target` : 'Target'} ${kg(profile.targetWeightKg)} kg`} /></button><Btn size="sm" onClick={() => setSheet('weight')}>{body.some((b) => b.date === today && b.weight) ? 'Update' : 'Log weight'}</Btn></div></Card>
    {plan && <Card><H2 right={<span className="text-sm text-ink2">{week.filter(Boolean).length} of {per} done</span>}>This week</H2><WeekStrip plan={plan} doneDays={week} />{streak > 0 && <p className="mt-3 text-sm text-ink2"><b className="font-semibold text-ink">{plural(streak, 'week')} in a row</b> hitting your plan</p>}</Card>}
    {top && <><InsightCard i={top} /><button className="-mt-2 flex min-h-10 items-center self-start px-1 text-sm font-semibold text-accent-text" onClick={() => go('/coach')}>All coaching notes<ChevronRight size={16} aria-hidden /></button></>}
    <Card onClick={() => setSheet('recovery')}><div className="flex items-center gap-3"><HeartPulse size={22} className="text-accent-text" aria-hidden /><div className="flex-1"><div className="font-semibold">Recovery</div><div className="text-sm text-ink2">{r?.sleepHours || r?.energy ? [r.sleepHours && `${r.sleepHours} h sleep`, r.energy && `energy ${r.energy}/5`, r.soreness && `soreness ${r.soreness}/5`].filter(Boolean).join(', ') : 'Check in to see if you are ready to train hard'}</div></div><ChevronRight size={18} className="text-ink3" aria-hidden /></div></Card>
    {prs.length > 0 && <Card><H2>Recent records</H2><List>{prs.slice(0, 3).map((p, i) => <Row key={i} icon={Trophy} title={p.name} sub={`${prText(p, exs.get(p.exerciseId)?.timed)}, ${relDay(p.date, today).toLowerCase()}`} to={`/exercise/${p.exerciseId}`} />)}</List></Card>}
    {prog.length > 0 && <Card><H2>Getting stronger</H2><List>{prog.map((p) => <Row key={p.exerciseId} title={p.name} sub={`${kg(p.from)} to ${kg(p.to)} ${p.unit} in 60 days`} right={<span className="num text-lg text-good">+{p.pct}%</span>} onClick={() => go(`/exercise/${p.exerciseId}`)} />)}</List></Card>}
    {backupDue && <div className="flex items-center gap-2 rounded-2xl bg-surface py-2 pr-1 pl-4"><ShieldAlert size={20} className="shrink-0 text-warn" aria-hidden /><button className="min-h-11 flex-1 text-left text-sm" onClick={() => go('/profile/data')}>{settings.lastExportAt ? 'No backup in the last 2 weeks.' : 'Your training log has no backup yet.'} <b className="font-semibold text-accent-text">Back up now</b></button><IconBtn icon={X} label="Hide for now" onClick={() => { sessionStorage.setItem('hideBackup', '1'); setHide('1') }} /></div>}
    <InstallHint />
    {sheet === 'start' && day && <StartSheet day={day} onClose={() => setSheet(null)} />}{sheet === 'weight' && <BodySheet date={today} onClose={() => setSheet(null)} />}{sheet === 'recovery' && <RecoverySheet onClose={() => setSheet(null)} />}
  </Screen>
}

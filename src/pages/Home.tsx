import { useMemo, useState } from 'react'
import { ChevronRight, HeartPulse, MessageCircleQuestion, Play, ShieldAlert, SlidersHorizontal, Trophy, X } from 'lucide-react'
import { useData } from '../store'
import { dayMinutes, durationSec, personalRecords, planDayFor, plannedPerWeek, prText, strengthProgress, weekStreak, workoutSets } from '../engine/training'
import { insights } from '../engine/coach'
import { energyStatus, totals } from '../engine/nutrition'
import { removeDemo } from '../db/demo'
import { addDays, clock, fmtDate, kg, num, plural, relDay, round, weekStart } from '../util'
import { go } from '../router'
import { Btn, Card, H2, IconBtn, List, Row, Screen, Sheet, Stat, toast, Toggle } from '../ui/kit'
import { Ring } from '../ui/charts'
import { BodyMap } from '../ui/body'
import { doneWork, Hero, HeroBtn, planWork, toneOf } from '../ui/hero'
import { DayPreview, muscleHeat } from './workout'
import { ActiveCard, StartSheet } from './workout-actions'
import { MacroBars } from './nutrition'
import { BodySheet, RecoverySheet } from './progress'
import { InsightCard } from './coach'
import { WeekStrip } from './plans'
import { InstallHint } from '../ui/Install'
import { saveSettings } from '../db/db'
import type { HomeCard } from '../db/types'

const HOME_CARDS: [HomeCard, string, string?][] = [['food', 'Calories and macros'], ['weight', 'Weight'], ['week', 'This week', 'Shown when you have an active plan'], ['coach', 'Coaching note', 'Shown once there is something to say'], ['recovery', 'Recovery check-in'], ['records', 'Recent records', 'Shown once you beat a lift'], ['stronger', 'Getting stronger', 'Shown once a lift improves']]
export function HomeCardsSheet({ onClose }: { onClose: () => void }) {
  const { settings: { homeHidden: h } } = useData()
  return <Sheet title="Home cards" onClose={onClose} footer={<Btn full variant="primary" onClick={onClose}>Done</Btn>}><p className="mb-1 text-sm text-ink2">Today's workout always stays at the top.</p>
    <List>{HOME_CARDS.map(([id, label, sub]) => <Toggle key={id} label={label} sub={sub} on={!h.includes(id)} onChange={(on) => void saveSettings({ homeHidden: on ? h.filter((x) => x !== id) : [...h, id] })} />)}</List></Sheet>
}

export default function Home() {
  const d = useData(), { today, plan, workouts, active, profile, calc, foodLogs, weight, recovery, exs, settings, body } = d, [sheet, setSheet] = useState<null | 'start' | 'weight' | 'recovery' | 'cards'>(null), [hide, setHide] = useState(sessionStorage.getItem('hideBackup'))
  const day = planDayFor(plan, today), done = workouts.find((w) => w.date === today), t = totals(foodLogs.filter((f) => f.date === today)), T = calc.targets, per = plannedPerWeek(plan, profile.trainingDays), ws = weekStart(today)
  const week = Array.from({ length: 7 }, (_, i) => workouts.some((w) => w.date === addDays(ws, i))), streak = weekStreak(workouts, today, per), prs = useMemo(() => personalRecords(workouts, exs), [workouts, exs]), prog = useMemo(() => strengthProgress(workouts, exs, addDays(today, -60)).filter((p) => p.pct > 0).slice(0, 3), [workouts, exs, today]), top = useMemo(() => insights(d.coach)[0], [d.coach])
  const show = (c: HomeCard) => !settings.homeHidden.includes(c)
  const r = recovery.find((x) => x.date === today), gained = round(weight - profile.startWeightKg, 1), demo = workouts.some((w) => w.sample) || foodLogs.some((f) => f.sample), hour = new Date().getHours()
  const real = workouts.filter((w) => !w.sample).length, backupDue = real >= 3 && Date.now() - (settings.lastExportAt ?? 0) > 14 * 864e5 && !hide
  return <Screen title={`${hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'}${profile.name ? `, ${profile.name}` : ''}`} sub={fmtDate(today, { weekday: 'long', day: 'numeric', month: 'long' })} right={<IconBtn icon={MessageCircleQuestion} label="My Fitness Coach" className="card bg-surface text-accent-text" onClick={() => go('/coach')} />}>
    {demo && <div className="flex items-center gap-3 rounded-3xl bg-accent-soft py-2 pr-2 pl-4 text-sm"><span className="flex-1">You are looking at example data.</span><Btn size="sm" onClick={async () => { await removeDemo(); toast('Example data removed') }}>Remove</Btn></div>}
    <ActiveCard />
    {!active && (!plan ? <Card><H2>Choose your training plan</H2><p className="mb-4 text-ink2">Your day starts here once you have an active plan.</p><Btn full variant="primary" onClick={() => go('/workout/plans')}>Choose a plan</Btn></Card>
      : done ? <Hero tone={toneOf(doneWork(done), exs)} work={doneWork(done)} exs={exs} kicker="Done for today" title={done.name} sub={<>{plural(done.exercises.length, 'exercise')}<br />{plural(workoutSets(done), 'set')} in {clock(durationSec(done))}</>} onClick={() => go(`/history/${done.id}`)} />
        : day ? <><Hero tone={toneOf(planWork(day.items), exs)} work={planWork(day.items)} exs={exs} kicker="Today's workout" title={day.name} sub={<>{plural(day.items.length, 'exercise')}<br />About {dayMinutes(day.items, exs)} min</>}><button className={HeroBtn} disabled={!day.items.length} onClick={() => setSheet('start')}><Play size={20} fill="currentColor" aria-hidden />Start workout</button></Hero>
          {day.items.length > 0 && <details className="card -mt-1 rounded-3xl bg-surface px-4"><summary className="flex min-h-13 cursor-pointer items-center font-semibold">What's in it</summary><DayPreview day={day} /></details>}</>
          : <Hero tone="rest" work={[]} exs={exs} kicker="Today" title="Rest day" sub="Eat to target and sleep well. Missed a session? You can still do it."><button className={HeroBtn} onClick={() => go('/workout')}>See workouts</button></Hero>)}
    {show('food') && <Card onClick={() => go('/nutrition')}><div className="flex items-center gap-5"><Ring value={t.kcal} max={T.kcal}><div className="num text-3xl leading-none">{num(Math.abs(T.kcal - t.kcal))}</div><div className="text-sm text-ink2">kcal {T.kcal >= t.kcal ? 'left' : 'over'}</div></Ring><MacroBars t={t} target={T} /></div><p className="mt-3 text-sm text-ink2">{energyStatus(t.kcal, calc).text}</p></Card>}
    {show('weight') && <Card><div className="flex items-end justify-between gap-3"><button className="flex-1 text-left" onClick={() => go('/progress')}><Stat label="Weight, 7-day average" value={kg(weight)} unit="kg" sub={`${gained ? `${gained > 0 ? '+' : ''}${kg(gained)} kg so far, target` : 'Target'} ${kg(profile.targetWeightKg)} kg`} /></button><Btn size="sm" onClick={() => setSheet('weight')}>{body.some((b) => b.date === today && b.weight) ? 'Update' : 'Log weight'}</Btn></div></Card>}
    {plan && show('week') && <Card><H2 right={<span className="text-sm text-ink2">{week.filter(Boolean).length} of {per} done</span>}>This week</H2><WeekStrip plan={plan} doneDays={week} />{week.some(Boolean) && <button className="mt-4 flex w-full items-center gap-4 text-left" onClick={() => go('/progress/muscles')}><BodyMap heat={muscleHeat(workouts, exs, ws, profile.experience)} className="h-36 shrink-0" /><span className="min-w-0"><span className="block font-semibold">Muscles trained this week</span><span className="mt-1 block text-sm text-ink2">Brighter means more sets. Plain ones are still to do.</span></span></button>}{streak > 0 && <p className="mt-3 text-sm text-ink2"><b className="font-semibold text-ink">{plural(streak, 'week')} in a row</b> hitting your plan</p>}</Card>}
    {top && show('coach') && <><InsightCard i={top} /><button className="-mt-2 flex min-h-10 items-center self-start px-1 text-sm font-semibold text-accent-text" onClick={() => go('/coach')}>All coaching notes<ChevronRight size={16} aria-hidden /></button></>}
    {show('recovery') && <Card onClick={() => setSheet('recovery')}><div className="flex items-center gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-accent-soft text-accent-text"><HeartPulse size={22} aria-hidden /></span><div className="flex-1"><div className="font-semibold">Recovery</div><div className="text-sm text-ink2">{r?.sleepHours || r?.energy ? [r.sleepHours && `${r.sleepHours} h sleep`, r.energy && `energy ${r.energy}/5`, r.soreness && `soreness ${r.soreness}/5`].filter(Boolean).join(', ') : 'Check in to see if you are ready to train hard'}</div></div><ChevronRight size={18} className="text-ink3" aria-hidden /></div></Card>}
    {prs.length > 0 && show('records') && <Card><H2>Recent records</H2><List>{prs.slice(0, 3).map((p, i) => <Row key={i} lead={<span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-accent-soft text-accent-text"><Trophy size={20} aria-hidden /></span>} title={p.name} sub={`${prText(p, exs.get(p.exerciseId))}, ${relDay(p.date, today).toLowerCase()}`} to={`/exercise/${p.exerciseId}`} />)}</List></Card>}
    {prog.length > 0 && show('stronger') && <Card><H2>Getting stronger</H2><List>{prog.map((p) => <Row key={p.exerciseId} title={p.name} sub={`${kg(p.from)} to ${kg(p.to)} ${p.unit} in 60 days`} right={<span className="num text-lg text-good">+{p.pct}%</span>} onClick={() => go(`/exercise/${p.exerciseId}`)} />)}</List></Card>}
    {backupDue && <div className="flex items-center gap-2 card rounded-3xl bg-surface py-2 pr-1 pl-4"><ShieldAlert size={20} className="shrink-0 text-warn" aria-hidden /><button className="min-h-11 flex-1 text-left text-sm" onClick={() => go('/profile/data')}>{settings.lastExportAt ? 'No backup in the last 2 weeks.' : 'Your training log has no backup yet.'} <b className="font-semibold text-accent-text">Back up now</b></button><IconBtn icon={X} label="Hide for now" onClick={() => { sessionStorage.setItem('hideBackup', '1'); setHide('1') }} /></div>}
    <InstallHint />
    <Btn variant="ghost" icon={SlidersHorizontal} onClick={() => setSheet('cards')}>Choose what Home shows</Btn>
    {sheet === 'start' && day && <StartSheet day={day} onClose={() => setSheet(null)} />}{sheet === 'weight' && <BodySheet date={today} onClose={() => setSheet(null)} />}{sheet === 'recovery' && <RecoverySheet onClose={() => setSheet(null)} />}{sheet === 'cards' && <HomeCardsSheet onClose={() => setSheet(null)} />}
  </Screen>
}

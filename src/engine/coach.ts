import type { BodyLog, Exercise, FoodLog, Muscle, Plan, Profile, RecoveryLog, Settings, Workout } from '../db/types'
import { muscleLabel, MUSCLES } from '../data/exercises'
import { slotLabel } from '../data/recipes'
import type { Slot } from '../db/types'
import { addDays, daysBetween, fmtDate, kg, mean, num, plural, relDay, round, rupees, weekStart } from '../util'
import { currentWeight, reviewTrend, weeklyAverages } from './body'
import { dailyTotals, kcalBand, totals, type TargetCalc } from './nutrition'
import { alternatives, mealName, type FoodMap } from './planner'
import { exerciseHistory, finished, personalRecords, plannedPerWeek, planDayFor, prText, strengthProgress, suggest, unitOf, volumeRange, weeklyMuscleSets, workSets, type ExMap } from './training'

export interface CoachCtx {
  today: string; hour: number; profile: Profile; calc: TargetCalc; workouts: Workout[]; foodLogs: FoodLog[]; body: BodyLog[]
  recovery: RecoveryLog[]; plan: Plan | null; exs: ExMap; foods: FoodMap; settings: Settings
}
export type Area = 'training' | 'nutrition' | 'body' | 'recovery'
export interface Insight { id: string; area: Area; tone: 'act' | 'watch' | 'good'; title: string; evidence: string; action: string; link?: string }

export function insights(c: CoachCtx): Insight[] {
  const out: Insight[] = [], { today, calc } = c, T = calc.targets, G = calc.goalKcal
  const done = c.workouts.filter(finished), days = dailyTotals(c.foodLogs)

  // Body
  const tr = reviewTrend(c.body, today, calc.weeklyKg)
  if (tr.status === 'slow' || tr.status === 'wrongway' || tr.status === 'fast') out.push({ id: 'trend', area: 'body', tone: 'act', title: tr.status === 'fast' ? 'Weight is changing too fast' : calc.mode === 'gain' ? 'Weight gain has stalled or is slow' : 'Weight is off track', evidence: tr.text, action: tr.kcalChange < 0 && calc.buffer ? `Lower your safety buffer first. It adds ${calc.buffer} kcal a day now.` : `Review calories: ${tr.kcalChange > 0 ? '+' : ''}${tr.kcalChange} kcal a day is a sensible first step.`, link: '/nutrition/targets' })
  else if (tr.status === 'ontrack') out.push({ id: 'trend', area: 'body', tone: 'good', title: 'Weight is on track', evidence: tr.text, action: 'Keep weighing in 3-4 mornings a week.' })
  const wk = weeklyAverages(c.body).filter((w) => w.week >= addDays(weekStart(today), -14))
  if (calc.mode === 'gain' && tr.status === 'nodata' && wk.length >= 3 && wk[wk.length - 1].avg - wk[0].avg <= 0) out.push({ id: 'flat', area: 'body', tone: 'watch', title: 'No weight gain in the last two weeks', evidence: `Weekly averages: ${wk.map((w) => `${kg(w.avg)} kg`).join(', ')}.`, action: 'Weigh in more often to confirm, and check that you reach your calorie goal.' })

  // Nutrition: only days that look fully logged count, so a forgotten dinner doesn't trigger advice.
  const recent = days.filter((d) => d.date >= addDays(today, -7) && d.date < today), full = recent.filter((d) => d.kcal >= G * 0.4)
  if (full.length >= 4) {
    // Judged on the goal: missing only the safety buffer is fine, and so is eating all of it.
    const top = Math.max(G * 1.12, kcalBand(calc).hi)
    const k = mean(full.map((d) => d.kcal)), p = mean(full.map((d) => d.p)), low = full.filter((d) => d.p < T.protein * 0.85).length
    if (k < G * 0.9) out.push({ id: 'kcal', area: 'nutrition', tone: 'act', title: 'Calories are below your goal', evidence: `You averaged ${num(k)} of ${num(G)} kcal across ${full.length} logged days.`, action: `Add about ${num(round((G - k) / 50) * 50)} kcal. A banana peanut shake or sattu milkshake is the easiest way.`, link: '/nutrition/plan' })
    else if (k > top) out.push({ id: 'kcal', area: 'nutrition', tone: 'watch', title: 'Calories are above target', evidence: `You averaged ${num(k)} kcal against a target of ${num(T.kcal)} across ${full.length} logged days.`, action: 'A bigger surplus adds fat faster than muscle. Trim snacks first, not protein.', link: '/nutrition' })
    if (low >= Math.ceil(full.length * 0.6)) out.push({ id: 'protein', area: 'nutrition', tone: 'act', title: 'Protein is consistently low', evidence: `Under target on ${low} of ${full.length} logged days. Average ${num(p)} of ${T.protein} g.`, action: `You need about ${num(T.protein - p)} g more. ${c.profile.allergies.includes('soy') ? 'A katori of dal plus 250 g curd adds about 16 g.' : '50 g dry soya chunks adds about 26 g for under ₹10.'}`, link: '/nutrition/plan' })
    else if (p >= T.protein * 0.95 && k >= G * 0.93 && k <= kcalBand(calc).hi) out.push({ id: 'food_ok', area: 'nutrition', tone: 'good', title: 'Eating is on target', evidence: `Averaging ${num(k)} kcal and ${num(p)} g protein across ${full.length} logged days.`, action: 'Nothing to change.' })
  } else if (c.foodLogs.length) out.push({ id: 'logging', area: 'nutrition', tone: 'watch', title: 'Not enough food logs to judge', evidence: `${plural(full.length, 'day')} of the last 7 look fully logged.`, action: 'Log at least 4 full days a week. Saving your usual meals makes this quick.', link: '/nutrition' })

  // Training frequency
  const per = plannedPerWeek(c.plan, c.profile.trainingDays), first = done.map((w) => w.date).sort()[0]
  if (first && daysBetween(first, today) >= 21) {
    const w0 = weekStart(today), counts = [4, 3, 2, 1].map((i) => addDays(w0, -7 * i)).filter((w) => w >= weekStart(first)).map((w) => new Set(done.filter((x) => x.date >= w && x.date < addDays(w, 7)).map((x) => x.date)).size)
    const avg = mean(counts)
    if (avg < per * 0.75) out.push({ id: 'freq', area: 'training', tone: 'act', title: 'Training frequency is inconsistent', evidence: `Last ${counts.length} weeks: ${counts.join(', ')} sessions against ${per} planned.`, action: `Make the plan fit your week. ${Math.max(2, Math.round(avg) + 1)} sessions done every week beats ${per} planned.`, link: '/workout/plans' })
    else if (avg >= per * 0.95) out.push({ id: 'freq', area: 'training', tone: 'good', title: 'Training is consistent', evidence: `Last ${counts.length} weeks: ${counts.join(', ')} sessions against ${per} planned.`, action: 'Keep the same schedule.' })
  }

  // Plateaus
  const plateaus: { name: string; id: string; weeks: number; best: number; ex: Exercise }[] = []
  for (const id of new Set(done.filter((w) => w.date >= addDays(today, -28)).flatMap((w) => w.exercises.map((e) => e.exerciseId)))) {
    const ex = c.exs.get(id); if (!ex || ex.kind) continue
    const h = exerciseHistory(id, done, ex); if (h.length < 4) continue
    const best = Math.max(...h.map((s) => s.score)), hit = h.find((s) => s.score === best)!, since = h.filter((s) => s.date > hit.date)
    const weeks = Math.floor(daysBetween(hit.date, h[h.length - 1].date) / 7)
    if (since.length >= 3 && weeks >= 3) plateaus.push({ name: ex.name, id, weeks, best, ex })
  }
  plateaus.sort((a, b) => (a.ex.category === 'compound' ? 0 : 1) - (b.ex.category === 'compound' ? 0 : 1) || b.weeks - a.weeks)
  for (const p of plateaus.slice(0, 3)) out.push({ id: `plateau_${p.id}`, area: 'training', tone: 'act', title: `${p.name} unchanged for ${p.weeks} weeks`, evidence: `Best performance was ${p.weeks} weeks ago${p.ex.timed || p.ex.noMax ? '' : `, worth about ${kg(p.best)} kg est. 1RM`}.`, action: 'Confirm sleep and calories first. Then go 10% lighter for one session, or work in a different rep range for 3-4 weeks.', link: `/exercise/${p.id}` })

  // Recovery (used by the volume advice below)
  const rec = c.recovery.filter((r) => r.date > addDays(today, -7))
  const vals = (k: keyof RecoveryLog) => rec.map((r) => r[k]).filter((v): v is number => typeof v === 'number')
  const sleep = vals('sleepHours'), sore = vals('soreness'), energy = vals('energy')
  const wReady = done.filter((w) => w.date > addDays(today, -14) && w.readiness).map((w) => w.readiness!.score)
  const badSleep = sleep.length >= 3 && mean(sleep) < 6.5, badSore = sore.length >= 3 && mean(sore) >= 3.7, badReady = wReady.length >= 3 && mean(wReady) <= 2.4
  const poor = badSleep || badSore || badReady
  if (poor) {
    const ev = [badSleep && `sleep averages ${round(mean(sleep), 1)} h`, badSore && `soreness averages ${round(mean(sore), 1)} of 5`, badReady && `pre-workout readiness averages ${round(mean(wReady), 1)} of 5`, plateaus.length && `${plural(plateaus.length, 'lift')} not improving`].filter(Boolean).join(', ')
    out.push({ id: 'recovery', area: 'recovery', tone: 'act', title: 'Recovery looks low', evidence: `This week: ${ev}.`, action: `${badSleep ? 'Aim for 7-9 hours of sleep first. ' : ''}Drop one set per exercise for a week and stop sets with 2-3 reps left. If soreness or tiredness persists, or anything hurts sharply, see a doctor or physio.`, link: '/progress/recovery' })
  } else if (sleep.length >= 4 && mean(sleep) >= 7 && (!energy.length || mean(energy) >= 3)) out.push({ id: 'recovery', area: 'recovery', tone: 'good', title: 'Recovery looks good', evidence: `Sleep averages ${round(mean(sleep), 1)} h this week.`, action: 'Keep it steady.' })

  // Volume balance over the last 4 completed weeks
  if (first && daysBetween(first, today) >= 14) {
    const weeks = [1, 2, 3, 4].map((i) => addDays(weekStart(today), -7 * i)).filter((w) => w >= weekStart(first))
    const per4 = weeks.map((w) => weeklyMuscleSets(done, c.exs, w)), avg = (m: Muscle) => mean(per4.map((x) => x[m]?.sets ?? 0))
    const ch = avg('chest'), bk = avg('back'), [lo, hi] = volumeRange(c.profile.experience)
    if (weeks.length >= 2) {
      if (ch >= 4 && bk < ch * 0.7) out.push({ id: 'pushpull', area: 'training', tone: 'act', title: 'Back volume trails chest', evidence: `About ${round(bk, 1)} weekly sets for back against ${round(ch, 1)} for chest.`, action: 'Add 2-3 row or pulldown sets a week, or swap one chest exercise for a row.', link: '/progress/muscles' })
      else if (bk >= 4 && ch < bk * 0.5) out.push({ id: 'pushpull', area: 'training', tone: 'watch', title: 'Chest volume trails back', evidence: `About ${round(ch, 1)} weekly sets for chest against ${round(bk, 1)} for back.`, action: 'Add 2-3 pressing sets a week.', link: '/progress/muscles' })
      const low = (['chest', 'back', 'shoulders', 'quads', 'hamstrings', 'glutes', 'biceps', 'triceps', 'calves'] as Muscle[]).filter((m) => avg(m) < lo * 0.6)
      if (low.length) out.push({ id: 'neglect', area: 'training', tone: 'watch', title: `Low volume: ${low.slice(0, 3).map((m) => muscleLabel(m).toLowerCase()).join(', ')}`, evidence: `${low.map((m) => `${muscleLabel(m)} ${round(avg(m), 1)}`).join(', ')} sets a week. A useful minimum is about ${lo}.`, action: poor ? 'Recovery is low, so move sets across from well-trained muscles instead of adding more.' : 'Add 2-3 sets a week for these and check recovery before adding again.', link: '/progress/muscles' })
      const high = MUSCLES.filter((m) => avg(m.id) > hi)
      if (high.length && (poor || plateaus.length)) out.push({ id: 'high', area: 'training', tone: 'watch', title: `High volume: ${high.map((m) => m.label.toLowerCase()).join(', ')}`, evidence: `${high.map((m) => `${m.label} ${round(avg(m.id), 1)}`).join(', ')} sets a week, above the usual ${lo}-${hi} for your level, while progress or recovery is slipping.`, action: 'Cut 3-4 sets from these for two weeks and see if strength moves again.', link: '/progress/muscles' })
    }
  }

  // Earned increases
  const ready = readyToIncrease(c)
  if (ready.length) out.push({ id: 'ready', area: 'training', tone: 'good', title: `${plural(ready.length, 'lift')} ready for more weight`, evidence: ready.slice(0, 4).map((r) => `${r.name}: ${r.title.toLowerCase()}`).join('. ') + '.', action: 'The new weights are filled in when you start the workout.' })

  const rank = { act: 0, watch: 1, good: 2 }
  return out.sort((a, b) => rank[a.tone] - rank[b.tone])
}

export function readyToIncrease(c: CoachCtx) {
  const out: { name: string; title: string; exerciseId: string }[] = [], seen = new Set<string>()
  for (const d of c.plan?.days ?? []) for (const it of d.items) {
    if (seen.has(it.exerciseId)) continue; seen.add(it.exerciseId)
    const ex = c.exs.get(it.exerciseId); if (!ex) continue
    const s = suggest(ex, it, exerciseHistory(ex.id, c.workouts, ex), c.settings.increments, { today: c.today })
    if (s.kind === 'increase') out.push({ name: ex.name, title: s.title, exerciseId: ex.id })
  }
  return out
}

export interface Answer { text: string; bullets?: string[]; link?: { label: string; to: string } }
export const EXAMPLES = ['What should I train today?', 'What did I lift during my last chest workout?', 'Which exercises have improved the most?', 'How much protein do I still need today?', 'What should I eat to reach my calorie target?', 'Am I progressing towards my target weight?', 'Which muscle groups am I neglecting?', 'Should I increase my bench press?']

const MUSCLE_WORDS: [RegExp, Muscle][] = [[/chest|pec/, 'chest'], [/\bback\b|\blats?\b/, 'back'], [/shoulder|delt/, 'shoulders'], [/bicep/, 'biceps'], [/tricep/, 'triceps'], [/forearm|grip/, 'forearms'], [/quad|\blegs?\b|thigh/, 'quads'], [/hamstring/, 'hamstrings'], [/glute/, 'glutes'], [/calf|calves/, 'calves'], [/\babs?\b|core/, 'abs'], [/trap|neck/, 'neck_traps']]
const STOP = new Set(['press', 'machine', 'barbell', 'dumbbell', 'cable', 'seated', 'workout', 'raise', 'with', 'last', 'back', 'single', 'extension', 'exercise', 'lying', 'chest', 'shoulder', 'hip', 'leg', 'body', 'weight', 'bodyweight', 'overhead',
  // Words that are in some exercise names but also in ordinary questions.
  'and', 'to', 'the', 'up', 'down', 'on', 'in', 'of', 'good', 'high', 'low', 'walk', 'walking', 'run', 'running', 'trainer', 'muscle', 'groups', 'step', 'band', 'side', 'front', 'arm', 'one', 'two', 'hold', 'wide', 'close', 'outdoor', 'stretch', 'chair', 'wall', 'ball', 'reach', 'open', 'start', 'greatest', 'world', 's'])
const FILLER = new Set(['and', 'to', 'the', 'on', 'in', 'of', 's', 'with'])

/** Finds the exercise named in a question; prefers ones actually logged. */
export function findExercise(q: string, c: Pick<CoachCtx, 'exs' | 'workouts'>): Exercise | null {
  const words = q.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean), logged = new Map<string, number>()
  for (const w of c.workouts) for (const e of w.exercises) logged.set(e.exerciseId, (logged.get(e.exerciseId) ?? 0) + 1)
  const eq = (a: string, b: string) => a === b || a === `${b}s` || b === `${a}s` || (a.length > 4 && b.startsWith(a))
  let best: Exercise | null = null, bs = 0
  for (const ex of c.exs.values()) {
    if (ex.hidden) continue
    const n = ex.name.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((x) => x && !FILLER.has(x))
    const hits = n.filter((x) => words.some((w) => eq(w, x))); if (!hits.some((h) => !STOP.has(h)) && hits.length < 2) continue
    const s = hits.reduce((a, h) => a + (STOP.has(h) ? 1 : 3), 0) - (n.length - hits.length) * 0.6 + Math.min(logged.get(ex.id) ?? 0, 5) * 0.5
    if (s > bs) { best = ex; bs = s }
  }
  return best
}
const setsText = (sets: { kg: number; reps: number }[], ex?: Exercise) => sets.map((s) => ex?.timed ? `${s.reps} ${unitOf(ex)}${s.kg ? ` @ ${kg(s.kg)} kg` : ''}` : s.kg ? `${kg(s.kg)} kg × ${s.reps}` : `${s.reps} reps`).join(', ')
export const slotNow = (h: number): Slot => (h < 10 ? 'breakfast' : h < 12 ? 'midmorning' : h < 15 ? 'lunch' : h < 19 ? 'preworkout' : h < 22 ? 'dinner' : 'bedtime')

export const CANT_ANSWER = 'I can answer questions about your training, food, weight and recovery, and change your workout plan. Try one of these:'
export function ask(question: string, c: CoachCtx): Answer {
  const q = question.toLowerCase(), T = c.calc.targets, { goalKcal: G, buffer } = c.calc, done = c.workouts.filter(finished).sort((a, b) => b.startedAt - a.startedAt)
  const eaten = totals(c.foodLogs.filter((f) => f.date === c.today)), leftK = T.kcal - eaten.kcal, leftP = T.protein - eaten.p
  const ex = findExercise(q, c), muscle = MUSCLE_WORDS.find(([r]) => r.test(q))?.[1]
  const has = (r: RegExp) => r.test(q)

  // Safety first: pain is never answered with training numbers.
  if (has(/chest (pain|tight)|pain in my chest|can'?t breathe|faint|passed out/)) return { text: 'Stop training and get medical help now. Chest pain, fainting or trouble breathing needs a doctor, not an app. In India you can call 112.' }
  if (has(/\b(pain|painful|hurts?|hurting|injur\w*|sprain\w*|swollen|swelling|numb|numbness|tingling)\b/)) return { text: 'I cannot diagnose pain. The careful approach:', bullets: ['Stop any exercise that causes it, and do not train through sharp pain.', 'Swap to moves that feel completely fine. During a workout, open the exercise menu and choose Swap.', 'See a doctor or physiotherapist if it is severe, swollen or numb, follows a fall or a pop, or has not eased within a week.'], link: { label: 'Log how you feel', to: '/progress/recovery' } }
  if (has(/neglect|weak|imbalance|under.?train|missing muscle|which muscle/)) {
    const w = [0, 1, 2, 3].map((i) => weeklyMuscleSets(done, c.exs, addDays(weekStart(c.today), -7 * i))), [lo] = volumeRange(c.profile.experience)
    if (!done.length) return { text: 'Log a few workouts first and I can compare muscle groups.' }
    const n = Math.max(1, Math.min(4, Math.ceil((daysBetween(done[done.length - 1].date, c.today) + 1) / 7)))
    const rows = MUSCLES.map((m) => ({ m, s: w.reduce((a, x) => a + (x[m.id]?.sets ?? 0), 0) / n })).sort((a, b) => a.s - b.s), low = rows.filter((r) => r.s < lo)
    return { text: low.length ? `Lowest weekly sets over the last ${plural(n, 'week')}, against a useful minimum of about ${lo}:` : 'Nothing stands out. Every muscle group is above the useful minimum.', bullets: low.slice(0, 6).map((r) => `${r.m.label}: ${round(r.s, 1)} sets a week`), link: { label: 'Muscle analytics', to: '/progress/muscles' } }
  }
  if (has(/improv|progress(ed|ing)? (the )?most|best progress|getting stronger|strongest gain/)) {
    const p = strengthProgress(done, c.exs, addDays(c.today, -90)).filter((x) => x.pct > 0)
    return p.length ? { text: 'Biggest strength gains over the last 90 days:', bullets: p.slice(0, 5).map((x) => `${x.name}: +${x.pct}% (${kg(x.from)} to ${kg(x.to)} ${x.unit})`), link: { label: 'Strength analytics', to: '/progress/strength' } } : { text: 'I need at least two sessions of the same exercise in the last 90 days, with some improvement, to answer that.' }
  }
  if (has(/target weight|goal weight|weight goal|gaining|gain(ed)? weight|my weight|on track/)) {
    const cur = currentWeight(c.body, c.profile.weightKg), t = reviewTrend(c.body, c.today, c.calc.weeklyKg), left = c.profile.targetWeightKg - cur
    const eta = t.rate && Math.sign(t.rate) === Math.sign(left) && Math.abs(t.rate) > 0.03 ? Math.round(left / t.rate) : null
    return { text: `Your 7-day average is ${kg(cur)} kg. ${Math.abs(left) < 0.3 ? 'You are at your target.' : `${kg(Math.abs(round(left, 1)))} kg to go to reach ${kg(c.profile.targetWeightKg)} kg.`} ${t.text}${eta && Math.abs(left) >= 0.3 ? ` At this pace you would get there in about ${plural(eta, 'week')}.` : ''}`, link: { label: 'Body progress', to: '/progress' } }
  }
  if (has(/what (should|can|do) i eat|suggest.*(food|meal)|meal idea|eat (to|for|now)|reach.*calorie|hungry|(cheap|quick|easy|high.protein|ideas?|under|below).*(breakfast|lunch|dinner|snack|meal|food)|(breakfast|lunch|dinner|snack|meal|food).*(ideas?|under|below)/)) {
    const slot = ([[/breakfast/, 'breakfast'], [/lunch/, 'lunch'], [/dinner/, 'dinner'], [/pre.?workout/, 'preworkout'], [/post.?workout/, 'postworkout'], [/bed ?time/, 'bedtime'], [/snack/, 'midmorning']] as [RegExp, Slot][]).find(([r]) => r.test(q))?.[1] ?? slotNow(c.hour)
    const cap = Number(q.match(/(?:under|below|less than|within|max(?:imum)?)\s*(?:rs\.?|inr|₹|rupees)?\s*(\d+)(?!\d*\s*(?:min|kcal|cal|g\b))/)?.[1]) || null
    if (buffer && eaten.kcal >= G && leftK >= 80 && leftP < 5) return { text: `You have reached today's goal of ${num(G)} kcal and your protein. Only ${num(leftK)} kcal of safety buffer is left, so more food is optional.` }
    if (leftK < 80 && leftP < 5) return { text: `You have reached today's targets (${num(eaten.kcal)} kcal, ${num(eaten.p)} g protein). Eat more only if you are hungry.` }
    const k = Math.min(Math.max(leftK, 150), 900), alt = alternatives(slot, { kcal: k, p: Math.min(Math.max(leftP, 0), 45), cost: cap ?? 60, maxCost: cap ?? undefined }, c.profile, c.foods, [], 4)
    if (!alt.length) return { text: cap ? `Nothing in your recipes fits ${rupees(cap)} for ${slotLabel(slot).toLowerCase()} with your diet and kitchen. Try a slightly higher amount.` : 'No recipe fits your diet, allergies and kitchen for this meal.', link: { label: 'Food settings', to: '/profile/food' } }
    return { text: `You have ${num(Math.max(0, leftK))} kcal and ${num(Math.max(0, leftP))} g protein left. These ${slotLabel(slot).toLowerCase()} options fit your diet and kitchen${cap ? ` for ${rupees(cap)} or less` : ''}:`, bullets: alt.map((o) => `${mealName(o.recipe, o.swaps, c.foods)}${o.scale !== 1 ? ` (${o.scale}× portion)` : ''}: ${num(o.m.kcal)} kcal, ${num(o.m.p)} g protein, ${rupees(o.cost)}, ${o.recipe.minutes} min`), link: { label: 'More meal ideas', to: '/nutrition/ideas' } }
  }
  if (has(/protein|calorie|kcal|macro|carb|\bfat\b|fibre|fiber/)) {
    const avg = has(/average|week|usual/) ? dailyTotals(c.foodLogs).filter((d) => d.date >= addDays(c.today, -7) && d.date < c.today) : []
    if (avg.length) return { text: `Over ${plural(avg.length, 'logged day')} in the last week you averaged ${num(mean(avg.map((d) => d.kcal)))} kcal and ${num(mean(avg.map((d) => d.p)))} g protein. Goals: ${num(G)} kcal and ${T.protein} g.`, link: { label: 'Nutrition analytics', to: '/progress/nutrition' } }
    const say = (l: string, a: number, t: number, u: string) => `${l}: ${num(a)} of ${num(t)} ${u}, ${t - a > 0 ? `${num(t - a)} ${u} left` : 'done'}`
    return { text: leftP > 0 ? `You still need ${num(leftP)} g protein today${leftK > 0 ? ` and ${num(leftK)} kcal` : ''}.${buffer ? ` That includes your ${num(buffer)} kcal safety buffer.` : ''}` : `Protein is done for today (${num(eaten.p)} g).`, bullets: [say('Calories', eaten.kcal, T.kcal, 'kcal'), say('Protein', eaten.p, T.protein, 'g'), say('Carbs', eaten.c, T.carbs, 'g'), say('Fat', eaten.f, T.fat, 'g')], link: { label: 'Log food', to: '/nutrition' } }
  }
  if (has(/(what|which).*(train|workout|exercise).*(today|now)|today'?s? (workout|training)|train today|should i (train|workout|work out|rest)/)) {
    const active = c.workouts.find((w) => w.status === 'active' || w.status === 'paused')
    if (active) return { text: `You have ${active.name} in progress.`, link: { label: 'Resume workout', to: '/live' } }
    const already = done.find((w) => w.date === c.today)
    if (already) return { text: `You already finished ${already.name} today. Rest and eat.`, link: { label: 'View workout', to: `/history/${already.id}` } }
    const d = planDayFor(c.plan, c.today), r = c.recovery.find((x) => x.date === c.today), lowR = (r?.readiness ?? 5) <= 2 || (r?.sleepHours ?? 8) < 5
    if (!c.plan) return { text: 'You have no active plan yet. Pick one and I can answer this every day.', link: { label: 'Choose a plan', to: '/workout/plans' } }
    if (!d) return { text: 'Today is a rest day in your plan. A walk and enough protein are all you need. If you missed a session this week, you can do it today.', link: { label: 'Workouts', to: '/workout' } }
    return { text: `Today is ${d.name}.${lowR ? ' You logged low recovery today, so keep weights the same and stop 2-3 reps early.' : ''}`, bullets: d.items.map((i) => { const e = c.exs.get(i.exerciseId); return e ? `${e.name}: ${i.sets} × ${i.repMin}-${i.repMax}. ${suggest(e, i, exerciseHistory(e.id, done, e), c.settings.increments, { today: c.today }).title}` : '' }).filter(Boolean), link: { label: 'Start workout', to: '/workout' } }
  }
  if (has(/increase|heavier|add weight|go up|more weight/) && ex) {
    const h = exerciseHistory(ex.id, done, ex), it = c.plan?.days.flatMap((d) => d.items).find((i) => i.exerciseId === ex.id) ?? ex
    if (!h.length) return { text: `You have not logged ${ex.name} yet.` }
    const s = suggest(ex, it, h, c.settings.increments, { today: c.today })
    return { text: `${ex.name}: ${s.title}. ${s.why}`, link: { label: 'Exercise history', to: `/exercise/${ex.id}` } }
  }
  if (has(/\bpr\b|\bprs\b|personal (record|best)|1rm|one.rep|max/)) {
    if (ex) { const h = exerciseHistory(ex.id, done, ex), e = h.map((s) => s.e1rm).filter((x): x is number => x !== null)
      return h.length ? { text: `${ex.name}: heaviest set ${kg(Math.max(...h.map((s) => s.topKg)))} kg${e.length ? `, best estimated 1RM ${kg(Math.max(...e))} kg (Epley formula, not a tested max)` : ''}.`, link: { label: 'Exercise history', to: `/exercise/${ex.id}` } } : { text: `You have not logged ${ex.name} yet.` } }
    const p = personalRecords(done, c.exs)
    return p.length ? { text: 'Your latest personal records:', bullets: p.slice(0, 5).map((x) => `${x.name}: ${prText(x, c.exs.get(x.exerciseId))} (${fmtDate(x.date)})`) } : { text: 'No records yet. The first session of an exercise sets the baseline and later ones can beat it.' }
  }
  if (has(/sleep|recover|sore|tired|energy|rest/)) {
    const r = insights(c).find((i) => i.id === 'recovery')
    return r ? { text: `${r.title}. ${r.evidence} ${r.action}`, link: { label: 'Recovery', to: '/progress/recovery' } } : { text: 'I need at least 3 recovery check-ins this week to judge that.', link: { label: 'Check in', to: '/progress/recovery' } }
  }
  if (has(/spend|spent|cost|budget|money/)) {
    const d = dailyTotals(c.foodLogs).filter((x) => x.date.slice(0, 7) === c.today.slice(0, 7)), t = d.reduce((a, x) => a + x.cost, 0)
    return { text: `Food you logged this month comes to about ${rupees(t)}${c.profile.monthlyBudget ? ` of your ${rupees(c.profile.monthlyBudget)} budget` : ''}. Prices are estimates you can edit.` }
  }
  if (ex && (has(/last|previous|did i|lift|history|how much/) || !muscle)) {
    const h = exerciseHistory(ex.id, done, ex), l = h[h.length - 1]
    return l ? { text: `${ex.name}, ${relDay(l.date, c.today).toLowerCase()}: ${setsText(l.sets, ex)}.${l.e1rm ? ` Estimated 1RM ${kg(l.e1rm)} kg.` : ''}`, link: { label: 'Exercise history', to: `/exercise/${ex.id}` } } : { text: `You have not logged ${ex.name} yet.` }
  }
  if (muscle) {
    const w = done.find((x) => x.exercises.some((e) => c.exs.get(e.exerciseId)?.muscle === muscle && !c.exs.get(e.exerciseId)?.kind && workSets(e).length))
    if (!w) return { text: `You have not logged any ${muscleLabel(muscle).toLowerCase()} work yet.` }
    return { text: `Your last ${muscleLabel(muscle).toLowerCase()} work was in ${w.name}, ${relDay(w.date, c.today).toLowerCase()}:`, bullets: w.exercises.filter((e) => c.exs.get(e.exerciseId)?.muscle === muscle).map((e) => `${e.name}: ${setsText(workSets(e), c.exs.get(e.exerciseId))}`), link: { label: 'Open workout', to: `/history/${w.id}` } }
  }
  if (has(/last workout|previous workout|last session/) && done[0]) return { text: `${done[0].name}, ${relDay(done[0].date, c.today).toLowerCase()}.`, bullets: done[0].exercises.map((e) => `${e.name}: ${setsText(workSets(e), c.exs.get(e.exerciseId))}`), link: { label: 'Open workout', to: `/history/${done[0].id}` } }
  return { text: CANT_ANSWER, bullets: EXAMPLES.slice(0, 5) }
}

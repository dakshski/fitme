import type { Exercise, LiftPrefs, Muscle, Plan, PlanDay, PlanItem, Profile } from '../db/types'
import { EXERCISES, muscleLabel, searchScore } from '../data/exercises'
import { canDo, choices, itemFor, SPLITS, substitutes } from '../data/splits'
import { DOW_LONG, plural, uid, weekday } from '../util'
import { unitOf } from './training'
import { varyRepeats } from './variants'

// Turns a typed request ("move leg day to Friday") into a changed copy of a plan. Nothing is saved here:
// the screen shows `lines` first and saves only when the person agrees. Works offline by matching words.
export interface CommandCtx { plan: Plan | null; exs: Map<string, Exercise>; profile: Pick<Profile, 'equipment' | 'picks' | 'skips' | 'experience'>; today: string; lifts?: LiftPrefs }
export interface Change { kind: 'change'; plan: Plan; lines: string[]; notes: string[] }
export interface Question { kind: 'question'; text: string; options: { label: string; say: string }[] }
/** `unsure` means the words made no sense as a change, so the coach may still answer them. */
export interface Problem { kind: 'problem'; text: string; unsure?: boolean }
export type CommandResult = Change | Question | Problem
export const COMMAND_EXAMPLES = ['Move Monday to Saturday', 'Make Friday a rest day', 'I can only train Mon, Wed and Fri', 'Add 3 sets of curls to Monday', 'Swap bench press for dumbbell press', 'Remove plank', 'Make squats 4 sets of 6-8']

class Stop extends Error { constructor(public result: Question | Problem) { super() } }
const fail = (text: string, unsure?: boolean): never => { throw new Stop({ kind: 'problem', text, unsure }) }

const DAY_WORDS = ['mon(?:days?)?', 'tue(?:s|sdays?)?', 'wed(?:s|nesdays?)?', 'thu(?:r|rs|rsdays?)?', 'fri(?:days?)?', 'sat(?:urdays?)?', 'sun(?:days?)?']
const DAY_RE = new RegExp(`\\b(?:${DAY_WORDS.join('|')})\\b`, 'g'), FULL = DOW_LONG.map((d) => d.toLowerCase())
const NUM: Record<string, string> = { one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', twelve: '12', fifteen: '15', twenty: '20', once: '1 time', twice: '2 times' }
const MUSCLE: [RegExp, Muscle][] = [[/^(chest|pecs?)$/, 'chest'], [/^(back|lats?)$/, 'back'], [/^(shoulders?|delts?)$/, 'shoulders'], [/^biceps?$/, 'biceps'], [/^triceps?$/, 'triceps'], [/^(forearms?|grip)$/, 'forearms'], [/^(quads?|legs?|thighs?)$/, 'quads'], [/^hamstrings?$/, 'hamstrings'], [/^(glutes?|butt)$/, 'glutes'], [/^(calf|calves)$/, 'calves'], [/^(abs?|core|stomach)$/, 'abs'], [/^(traps?|neck)$/, 'neck_traps']]
const VERB = 'move|put|shift|swap|switch|exchange|replace|change|make|set|add|include|insert|push everything|remove|delete|drop|take|cut|get rid|stop|skip|rest|do|train|increase|decrease|reduce|lower|raise|give|keep|have|use|no|start|turn|cancel|free|clear'
const PAIN = /\b(pain|painful|hurts?|hurting|injur\w*|sprain\w*|swollen|numb|numbness|tingling)\b/
const URGENT = /chest (pain|tight)|pain in my chest|can'?t breathe|faint|passed out/

/** Edit distance, stopping early past `max`. */
function dist(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return 99
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n[j] = Math.min(row[j] + 1, n[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = n }
  return row[b.length]
}
function clean(text: string, today: string): string {
  const t = weekday(today)
  return text.toLowerCase().replace(/[’`]/g, "'").replace(/\b(can ?not|cant)\b/g, "can't").replace(/\b(do not|dont)\b/g, "don't").replace(/\bwont\b/g, "won't").replace(/\bim\b/g, "i'm").replace(/[–—]/g, '-').replace(/×/g, 'x').replace(/[!?"]/g, ' ')
    .replace(/\b(once|twice)\b(?=.*week)/g, (w) => NUM[w]).replace(new RegExp(`\\b(${Object.keys(NUM).filter((w) => !/ce$/.test(w)).join('|')})\\b(?![- ]?(?:arm|leg))`, 'g'), (w) => NUM[w])
    .replace(/[a-z]{5,}/g, (w) => { if (FULL.includes(w)) return w; const best = FULL.map((d) => ({ d, n: dist(w, d, d.length > 7 ? 2 : 1) })).sort((a, b) => a.n - b.n)[0]; return w.endsWith('ay') && best.n <= (best.d.length > 7 ? 2 : 1) ? best.d : /^tom+or+ow$/.test(w) ? 'tomorrow' : w })
    .replace(/\btoday\b/g, FULL[t]).replace(/\btomorrow\b/g, FULL[(t + 1) % 7]).replace(/\bweekends?\b/g, 'saturday and sunday')
    .replace(new RegExp(`\\b(${DAY_WORDS.join('|')}) ?(?:-|to|through|till|until) ?(${DAY_WORDS.join('|')})\\b`, 'g'), (m, a: string, b: string, at: number, all: string) => {
      // "train Monday to Friday" is a range, "move Monday to Friday" is not.
      if (/\b(move|shift|put|change|switch|swap|from)\b[^,;]*$/.test(all.slice(0, at))) return m
      const i = dayOf(a), j = dayOf(b), out: string[] = []; for (let k = i; ; k = (k + 1) % 7) { out.push(FULL[k]); if (k === j) break } return out.join(', ')
    })
    .replace(/\s+/g, ' ').trim()
}
const dayOf = (w: string) => FULL.findIndex((d) => d.startsWith(w.slice(0, 3)))
const daysIn = (s: string) => [...new Set((s.match(DAY_RE) ?? []).map(dayOf))].sort((a, b) => a - b)
const listText = (a: string[]) => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`
const strip = (s: string) => s.replace(/'s\b/g, '').replace(/\b(my|the|a|an|some|any|please|exercises?|from|current|more|other|extra|every|each|all|of|it|them|this|that|just|also)\b/g, ' ').replace(/[^a-z0-9/& -]/g, ' ').replace(/\s+/g, ' ').trim()
const noDay = (s: string) => s.replace(/\b(workouts?|sessions?|days?|training|routine)\b/g, ' ').replace(/\s+/g, ' ').trim()

/** Looks like an instruction, not a question for the coach. */
const isCommand = (t: string) => !/^(what|which|should|how|when|why|did|do i|am|is|are|does|where|who|have i|was|were)\b/.test(t)
  && (new RegExp(`\\b(${VERB})\\b`).test(t) || /\binstead of\b|\b(can'?t|cannot|won'?t|don'?t|not) |\bonly\b|\bbusy\b|\d ?(x|sets?|reps?) ?|\bday off\b|(days?|times?|workouts?|sessions?) (a|per|every) week|\bevery ?day\b|\b(more|fewer|less|another) sets?\b|\bhate\b|^(?:i (?:want|need) )?more \w+|\boff\b|\bfree\b/.test(t))

class Editor {
  last: Exercise | null = null; lines: string[] = []; notes = new Set<string>(); all: Exercise[]; clause = ''
  constructor(public p: Plan, public c: CommandCtx, private wrap: (clause: string) => string) { this.all = [...c.exs.values()].filter((e) => !e.hidden) }

  at(i: number) { return this.p.days.find((d) => d.id === this.p.schedule[i]) ?? null }
  when(d: PlanDay) { return this.p.schedule.flatMap((s, i) => (s === d.id ? [i] : [])) }
  name(id: string) { return this.c.exs.get(id)?.name ?? 'Deleted exercise' }
  label(d: PlanDay) { const w = this.when(d); return w.length ? `${d.name} (${listText(w.map((i) => DOW_LONG[i]))})` : `${d.name} (not in your week)` }
  ask(text: string, phrase: string, options: { label: string; say: string }[]): never {
    // Every option is the same request with the unclear words made exact.
    throw new Stop({ kind: 'question', text, options: options.map((o) => ({ label: o.label, say: this.wrap(this.clause.replace(phrase, () => o.say)) })) })
  }

  /** Days whose name fits: "Upper A", "leg day", "push". */
  named(raw: string): PlanDay[] {
    const s = noDay(strip(raw)); if (!s) return []
    const n = (d: PlanDay) => d.name.toLowerCase().replace(/[^a-z0-9& ]/g, ' ').trim(), full = strip(raw), exact = this.p.days.filter((d) => n(d) === full || n(d) === s || strip(n(d)) === full || noDay(strip(n(d))) === s)
    if (exact.length) return exact
    const word = s.replace(/s$/, ''), like = word === 'leg' || word === 'lower body' ? /leg|lower/ : word === 'arm' ? /arm|upper/ : word === 'upper body' ? /upper/ : null
    if (like) { const l = this.p.days.filter((d) => like.test(n(d))); if (l.length) return l }
    const l = word.length > 2 && /^[a-z& ]+$/.test(word) ? this.p.days.filter((d) => word.split(/ and | & | /).every((w) => new RegExp(`\\b${w}`).test(n(d)))) : []
    // "chest day" in a plan without a day called Chest: the days that train it.
    const m = !l.length && /\b(day|workout|session)\b/.test(raw) ? this.muscle(raw) : null
    return m ? this.p.days.filter((d) => d.items.some((i) => { const e = this.c.exs.get(i.exerciseId); return e && (e.kind ?? e.muscle) === m })) : l
  }
  oneDay(raw: string): PlanDay | null {
    const l = this.named(raw); if (l.length < 2) return l[0] ?? null
    return this.ask('Which day do you mean?', raw.trim(), l.map((d) => ({ label: this.label(d), say: d.name.toLowerCase() })))
  }
  /** A place in the week: a weekday, or the weekday a named workout is on. */
  slot(raw: string): number | null {
    const w = daysIn(raw), rest = noDay(strip(raw.replace(DAY_RE, ' ')))
    if (w.length === 1 && (!rest || this.named(rest).some((d) => this.at(w[0]) === d))) return w[0]
    if (w.length) return null
    const d = this.oneDay(raw); if (!d) return null
    const on = this.when(d); if (!on.length) return fail(`${d.name} is not in your week yet. Say "Put ${d.name} on Saturday" to add it.`)
    return on.length === 1 ? on[0] : this.ask(`${d.name} is on more than one day. Which one?`, raw.trim(), on.map((i) => ({ label: DOW_LONG[i], say: `${FULL[i]}` })))
  }

  put(i: number, d: PlanDay) {
    const old = this.at(i); if (old === d) return void this.notes.add(`${d.name} is already on ${DOW_LONG[i]}.`)
    this.p.schedule[i] = d.id; this.lines.push(`${DOW_LONG[i]}: ${old ? `${d.name} instead of ${old.name}` : d.name}`); if (old) this.gone(old)
  }
  gone(d: PlanDay) { if (!this.when(d).length) this.notes.add(`${d.name} is no longer in your week. It stays saved in the plan, so you can put it back on any day.`) }
  swapSlots(a: number, b: number) {
    if (a === b) return fail('Those are the same day.')
    const x = this.at(a), y = this.at(b); if (!x && !y) return fail(`${DOW_LONG[a]} and ${DOW_LONG[b]} are both rest days, so there is nothing to move.`)
    ;[this.p.schedule[a], this.p.schedule[b]] = [y?.id ?? null, x?.id ?? null]
    this.lines.push(`${DOW_LONG[a]}: ${y?.name ?? 'rest'}`, `${DOW_LONG[b]}: ${x?.name ?? 'rest'}`)
  }
  move(a: number, b: number) {
    if (!this.at(a)) return fail(`${DOW_LONG[a]} is already a rest day, so there is nothing to move.`)
    const busy = this.at(b); this.swapSlots(a, b); if (busy) this.notes.add(`${DOW_LONG[b]} already had ${busy.name}, so the two trade places.`)
  }
  rest(days: number[], keep: boolean) {
    const blocked = new Set(days); let did = false
    for (const i of days) {
      const d = this.at(i); if (!d) continue
      did = true; this.p.schedule[i] = null; this.lines.push(`${DOW_LONG[i]}: rest`)
      if (!keep) { this.gone(d); continue }
      const free = [1, 2, 3, 4, 5, 6].map((n) => (i + n) % 7).filter((k) => !this.p.schedule[k] && !blocked.has(k))
      // Prefer a day without a workout right before or after it.
      const to = free.sort((a, b) => near(this.p.schedule, a) - near(this.p.schedule, b))[0]
      if (to === undefined) this.gone(d); else { this.p.schedule[to] = d.id; this.lines.push(`${DOW_LONG[to]}: ${d.name}, moved from ${DOW_LONG[i]}`) }
    }
    if (!did) this.notes.add(`${listText(days.map((i) => DOW_LONG[i]))} ${days.length > 1 ? 'are already rest days' : 'is already a rest day'}.`)
  }
  trainOn(days: number[]) {
    const seq = this.p.schedule.flatMap((s) => { const d = this.p.days.find((x) => x.id === s); return d ? [d] : [] }), more = this.p.days.filter((d) => !seq.includes(d) && d.items.length), pool = [...seq, ...more]
    if (!pool.length) return fail('This plan has no workout days yet. Add one first.')
    const was = [...this.p.schedule], next: (string | null)[] = Array(7).fill(null); days.forEach((i, n) => { next[i] = pool[n % pool.length].id })
    this.p.schedule = next
    if (was.every((s, i) => s === next[i])) return void this.notes.add('Your week already looks like that.')
    for (let i = 0; i < 7; i++) this.lines.push(`${DOW_LONG[i]}: ${this.at(i)?.name ?? 'rest'}`)
    const out = [...new Set(seq)].filter((d) => !this.when(d).length)
    if (out.length) this.notes.add(`${listText(out.map((d) => d.name))} no longer ${out.length > 1 ? 'fit' : 'fits'} in your week, so some muscles get less work. A new plan made for ${plural(days.length, 'day')} would balance this better.`)
  }
  rotate(n: number) {
    const s = this.p.schedule; this.p.schedule = s.map((_, i) => s[(((i - n) % 7) + 7) % 7])
    for (let i = 0; i < 7; i++) this.lines.push(`${DOW_LONG[i]}: ${this.at(i)?.name ?? 'rest'}`)
  }

  /** Splits "curls on friday" into the exercise words and the day it names. */
  place(raw: string): { what: string; day: PlanDay | null; free: number | null } {
    for (const m of [...raw.matchAll(/\b(?:on|to|from|in|into|for|during|at)\b/g)].reverse()) {
      const what = raw.slice(0, m.index).trim(), tail = raw.slice(m.index! + m[0].length).trim(); if (!tail) continue
      const r = this.day(tail); if (r) return { what, ...r }
    }
    const m = raw.match(new RegExp(`^(${DAY_WORDS.join('|')})\\b(?:'s)?\\s+(.+)$`)) ?? raw.match(new RegExp(`^(.+?)\\s+(${DAY_WORDS.join('|')})$`))
    if (m) { const first = dayOf(m[1]) >= 0 && new RegExp(`^(?:${DAY_WORDS.join('|')})$`).test(m[1]), r = this.day(first ? m[1] : m[2]); if (r) return { what: first ? m[2] : m[1], ...r } }
    return { what: raw, day: null, free: null }
  }
  day(raw: string): { day: PlanDay | null; free: number | null } | null {
    const w = daysIn(raw), rest = noDay(strip(raw.replace(DAY_RE, ' ')))
    if (w.length === 1 && !rest) { const d = this.at(w[0]); return d ? { day: d, free: null } : { day: null, free: w[0] } }
    if (w.length > 1) return fail('Change one day at a time, for example "Add curls to Monday; add curls to Friday".')
    const d = this.oneDay(raw); return d && { day: d, free: null }
  }

  muscle(raw: string): Muscle | 'cardio' | 'mobility' | null {
    const s = noDay(strip(raw)).replace(/\b(work|stuff|something|for|moves?|lifts?)\b/g, ' ').replace(/\s+/g, ' ').trim()
    return /^cardio$/.test(s) ? 'cardio' : /^(stretch(es|ing)?|mobility)$/.test(s) ? 'mobility' : MUSCLE.find(([r]) => r.test(s))?.[1] ?? null
  }
  /** Best matches first: your picks, then what your equipment allows, then the common lifts. */
  search(raw: string, from: Exercise[]): Exercise[] {
    const s = strip(raw); if (!s) return []
    const { picks } = choices(this.c.profile), find = (q: string) => from.map((e, i) => ({ e, s: searchScore(e, q), i })).filter((x) => x.s)
    const singular = s.split(' ').map((w) => (w.length > 3 && !w.endsWith('ss') ? w.replace(/(?<=ch|sh|ss)es$|s$/, '') : w)).join(' ')
    let hits = find(s); if (!hits.length || singular !== s) hits = [...hits, ...find(singular)]
    if (!hits.length) { const fixed = singular.split(' ').map(spell).join(' '); if (fixed !== singular) hits = find(fixed) }
    const q = searchName(singular), rank = (x: (typeof hits)[number]) => (searchName(x.e.name) === q ? 100 : 0) + (picks.has(x.e.id) ? 8 : 0) + (canDo(x.e, this.c.profile.equipment) ? 5 : 0) + x.s * 2 + (NICK[q] === x.e.id ? 50 : 0) + (STAPLE.has(x.e.id) ? 4 : ORIGINAL.has(x.e.id) ? 1 : 0) - (x.e.level === 'advanced' ? 2 : 0) - x.e.name.split(' ').length * 0.4
    return [...new Set(hits.sort((a, b) => rank(b) - rank(a) || a.i - b.i).map((x) => x.e))]
  }
  inPlan(day: PlanDay | null) { const ids = new Set((day ? [day] : this.p.days).flatMap((d) => d.items.map((i) => i.exerciseId))); return this.all.filter((e) => ids.has(e.id)) }
  /** The exercise someone means among those already in the plan. */
  mine(raw: string, day: PlanDay | null): Exercise {
    const s = strip(raw), l = this.search(raw, this.inPlan(day)); if (!s) return fail('Tell me which exercise, for example "Remove plank".')
    if (!l.length) return fail(`I can't find "${s}" ${day ? `in ${day.name}` : 'in this plan'}.`)
    // Words in the name beat words in its equipment: "bench" is a press, not everything done on a bench.
    const named = l.filter((e) => searchScore(e, s) > 1 || searchScore(e, searchName(s)) > 1), hit = named.length === 1 ? named[0] : l.length === 1 || searchName(l[0].name) === searchName(s) || NICK[searchName(s)] === l[0].id ? l[0] : null
    if (hit) return (this.last = hit)
    return this.ask('Which exercise do you mean?', raw.trim(), (named.length ? named : l).slice(0, 6).map((e) => ({ label: e.name, say: e.name.toLowerCase() })))
  }
  library(raw: string, day: PlanDay | null): Exercise {
    const m = this.muscle(raw), have = new Set(day?.items.map((i) => i.exerciseId)), { picks, skips } = choices(this.c.profile)
    if (m) {
      const fit = (e: Exercise) => (m === 'cardio' || m === 'mobility' ? e.kind === m : e.muscle === m && !e.kind) && !have.has(e.id) && !skips.has(e.id) && (picks.has(e.id) || canDo(e, this.c.profile.equipment)) && !(e.level === 'advanced' && this.c.profile.experience === 'beginner' && !picks.has(e.id))
      const used = new Set(this.p.days.flatMap((d) => d.items.map((i) => i.exerciseId))), l = this.all.filter(fit).sort((a, b) => Number(picks.has(b.id)) - Number(picks.has(a.id)) || Number(used.has(a.id)) - Number(used.has(b.id)) || Number(STAPLE.has(b.id)) - Number(STAPLE.has(a.id)))
      if (!l.length) return fail('Nothing in the library fits that with your equipment.')
      this.notes.add(`I chose ${l[0].name}. To use another, name it, for example "${(l[1] ?? l[0]).name}".`); return (this.last = l[0])
    }
    const s = strip(raw), l = this.search(raw, this.all); if (!s) return fail('Tell me which exercise, for example "Add plank to Monday".')
    if (!l.length) return fail(`I can't find "${s}" in the library. Try a shorter or more common name.`, true)
    const e = (this.last = l[0]), other = l.slice(1).filter((x) => canDo(x, this.c.profile.equipment)).slice(0, 2)
    if (searchName(e.name) !== searchName(s) && NICK[searchName(s)] !== e.id && other.length) this.notes.add(`I took "${s}" as ${e.name}. Other matches: ${listText(other.map((x) => x.name))}.`)
    if (skips.has(e.id)) this.notes.add(`You marked ${e.name} as "Never suggest". It is added because you named it.`)
    if (!canDo(e, this.c.profile.equipment)) this.notes.add(`${e.name} needs equipment that is not ticked in Training and equipment.`)
    return e
  }
  text(i: PlanItem) { const e = this.c.exs.get(i.exerciseId); return `${i.sets} × ${i.repMin === i.repMax ? i.repMin : `${i.repMin}-${i.repMax}`}${e?.timed ? ` ${unitOf(e)}` : ''}` }
  shared(d: PlanDay) { const w = this.when(d); if (w.length > 1) this.notes.add(`${d.name} is used on ${listText(w.map((i) => DOW_LONG[i]))}, so all of them change.`); if (!w.length) this.notes.add(`${d.name} is not in your week right now.`) }

  add(raw: string) {
    const many = daysIn(raw)
    if (many.length > 1) {
      const what = raw.replace(DAY_RE, ' ').replace(/(?:\s*\b(?:on|to|and|both|for)\b|,|\s)+$/, '').trim(), seen = new Set<PlanDay>()
      for (const i of many) { const d = this.at(i); if (d && seen.has(d)) continue; if (d) seen.add(d); this.add(`${what} on ${FULL[i]}`) }
      return
    }
    const v = volume(raw), pl = this.place(v.rest); let { day } = pl
    if (!strip(pl.what) && !this.muscle(pl.what)) return fail('Tell me which exercise to add, for example "Add plank to Monday".')
    const e = this.library(pl.what, day)
    if (!day && pl.free !== null) {
      day = { id: uid(), name: e.kind === 'cardio' ? 'Cardio' : e.kind === 'mobility' ? 'Stretching' : `${muscleLabel(e.muscle)} extra`, items: [] }
      this.p.days.push(day); this.p.schedule[pl.free] = day.id; this.lines.push(`${DOW_LONG[pl.free]}: new workout day "${day.name}", was rest`)
    }
    if (!day) {
      const on = this.p.days.filter((d) => this.when(d).length && !d.items.some((i) => i.exerciseId === e.id)), fits = on.filter((d) => !e.kind && d.items.some((i) => this.c.exs.get(i.exerciseId)?.muscle === e.muscle))
      day = [...(fits.length ? fits : on)].sort((a, b) => a.items.length - b.items.length)[0] ?? (this.p.days.length ? fail(`${e.name} is already on every workout day in your week.`) : fail('This plan has no workout days yet. Add one first.'))
      this.notes.add(`You didn't name a day, so I chose ${this.label(day!)}.`)
    }
    if (day!.items.some((i) => i.exerciseId === e.id)) return fail(`${e.name} is already in ${day!.name}. To change it, say "Make ${e.name} 4 sets".`)
    const it = v.apply(itemFor(e, e.sets, this.c.lifts)); day!.items.push(it); this.lines.push(`Add ${e.name} to ${day!.name}: ${this.text(it)}`); this.shared(day!)
    if (day!.items.length > 9) this.notes.add(`${day!.name} now has ${day!.items.length} exercises, which makes a long workout.`)
  }
  remove(raw: string) {
    if (/^(everything|all|all exercises|my plan|the plan|plan|schedule|my schedule)$/.test(raw)) return fail('That would empty your plan. Name an exercise or a day, for example "Remove plank".')
    const { what, day, free } = this.place(raw), m = this.muscle(what), days = day ? [day] : this.p.days
    if (free !== null) return fail(`${DOW_LONG[free]} is a rest day, so there is nothing to remove.`)
    const ids = new Set((m ? this.inPlan(day).filter((e) => (e.kind ?? e.muscle) === m) : [this.mine(what, day)]).map((e) => e.id))
    if (!ids.size) return fail(`There is no ${strip(what)} exercise ${day ? `in ${day.name}` : 'in this plan'}.`)
    for (const d of days) { const out = d.items.filter((i) => ids.has(i.exerciseId)); if (!out.length) continue
      d.items = d.items.filter((i) => !ids.has(i.exerciseId)); for (const i of out) this.lines.push(`Remove ${this.name(i.exerciseId)} from ${d.name}`); this.shared(d); if (!d.items.length) this.notes.add(`${d.name} has no exercises left.`) }
  }
  replace(oldRaw: string, newRaw: string) {
    let a = this.place(oldRaw), b = this.place(newRaw); if (a.free !== null || b.free !== null) return fail(`${DOW_LONG[(a.free ?? b.free)!]} is a rest day, so there is nothing to swap.`)
    const day = a.day ?? b.day, v = volume(b.what), old = this.mine(a.what, day), spots = (day ? [day] : this.p.days).filter((d) => d.items.some((i) => i.exerciseId === old.id)), taken = spots.flatMap((d) => d.items.map((i) => i.exerciseId))
    const auto = !strip(v.rest) || /^(something|anything|similar|else|different|another|alternative|1|one)( (else|similar|different|easier))?$/.test(strip(v.rest))
    const e = auto ? substitutes(old, this.all, this.c.profile.equipment, taken, this.c.profile)[0] : this.library(v.rest, null)
    if (!e) return fail(`Nothing else in the library matches ${old.name} with your equipment.`)
    if (auto) this.notes.add(`I chose the closest match with your equipment. Name an exercise if you want another.`)
    if (e.id === old.id) return fail(`That is already ${e.name}.`)
    for (const d of spots) {
      if (d.items.some((i) => i.exerciseId === e.id)) { if (spots.length === 1) return fail(`${e.name} is already in ${d.name}. You can remove ${old.name} instead.`); this.notes.add(`${d.name} already has ${e.name}, so it is unchanged.`); continue }
      const n = itemFor(e, e.sets, this.c.lifts)
      d.items = d.items.map((i) => (i.exerciseId !== old.id ? i : v.apply(old.kind === e.kind ? { ...i, exerciseId: e.id, repMin: n.repMin, repMax: n.repMax } : { ...n, id: i.id })))
      this.lines.push(`${d.name}: ${e.name} instead of ${old.name}`); this.shared(d)
    }
  }
  tune(raw: string): boolean {
    const v = volume(raw); if (!v.any) return false
    const { what, day, free } = this.place(v.rest); if (free !== null) return fail(`${DOW_LONG[free]} is a rest day.`)
    const s = strip(what.replace(/\b(to|for|with|on|by|at|everything|do|make|change|increase|decrease|reduce|lower|raise|keep|give me|use|set|sets?|reps?|rest|between|have|be)\b/g, ' ')), every = !s && (!!day || /\b(everything|all|every|between sets)\b/.test(raw))
    const same = !s && !every ? this.last : null // "make squats 4x8 and rest 2 minutes"
    if (!s && !every && !same) return fail('Tell me which exercise, for example "Make squats 4 sets of 6-8".')
    const m = s ? this.muscle(s) : null, ids = new Set((every ? this.inPlan(day).filter((e) => !e.kind) : m ? this.inPlan(day).filter((e) => (e.kind ?? e.muscle) === m) : [same ?? this.mine(s, day)]).map((e) => e.id)), had = this.lines.length
    for (const d of day ? [day] : this.p.days) { let hit = false
      d.items = d.items.map((i) => { if (!ids.has(i.exerciseId)) return i; const n = v.apply(i); if (n.sets === i.sets && n.repMin === i.repMin && n.repMax === i.repMax && n.restSec === i.restSec) return i
        hit = true; const a = this.text(i), b = this.text(n); this.lines.push(`${d.name}: ${this.name(i.exerciseId)}${a !== b ? ` ${b} (was ${a})` : ''}${n.restSec !== i.restSec ? `${a !== b ? ',' : ''} rest ${n.restSec} sec (was ${i.restSec})` : ''}`); return n })
      if (hit) this.shared(d) }
    if (this.lines.length === had) { if (!ids.size) return fail(`There is no ${s} exercise ${day ? `in ${day.name}` : 'in this plan'}.`); this.notes.add('It is already set like that.') }
    return true
  }
  order(raw: string, end: boolean) {
    const { what, day } = this.place(raw), e = this.mine(what.replace(/\b(to|at|do|it)\b/g, ' ').trim() || what, day)
    for (const d of day ? [day] : this.p.days) { const i = d.items.findIndex((x) => x.exerciseId === e.id), to = end ? d.items.length - 1 : 0; if (i < 0 || i === to) continue; const [x] = d.items.splice(i, 1); d.items.splice(to, 0, x); this.lines.push(`${d.name}: ${e.name} ${end ? 'last' : 'first'}`); this.shared(d) }
    if (!this.lines.length) this.notes.add(`${e.name} is already ${end ? 'last' : 'first'}.`)
  }
  moveExercise(raw: string, toRaw: string) {
    const from = this.place(raw), e = this.mine(from.what, from.day), to = this.day(toRaw); if (!to) return fail(`I don't know the day "${toRaw}".`)
    if (to.free !== null) return fail(`${DOW_LONG[to.free]} is a rest day. Name a workout day, or say "Add ${e.name} to ${DOW_LONG[to.free]}".`)
    const spots = (from.day ? [from.day] : this.p.days).filter((d) => d !== to.day && d.items.some((i) => i.exerciseId === e.id)), d = to.day!
    if (d.items.some((i) => i.exerciseId === e.id)) return fail(`${e.name} is already in ${d.name}.`)
    if (spots.length > 1) return this.ask(`${e.name} is in more than one day. Move it from which one?`, raw.trim(), spots.map((x) => ({ label: this.label(x), say: `${e.name.toLowerCase()} from ${x.name.toLowerCase()}` })))
    const it = spots[0].items.find((i) => i.exerciseId === e.id)!; spots[0].items = spots[0].items.filter((i) => i !== it); d.items.push(it)
    this.lines.push(`Move ${e.name} from ${spots[0].name} to ${d.name}`); this.shared(d); this.shared(spots[0])
  }

  run(clause: string) {
    this.clause = clause
    const s = clause.replace(/^(?:(?:hey|hi|ok|okay|please|coach|and|then|also|so|now|can you|could you|would you|will you|i want you to|i(?:'d| would) like (?:you )?to|i (?:want|need|wanna|have) to|i wanna|i want|i need|let'?s|let me)[ ,]+)*/, '').replace(/[ ,.]*(please|thanks|thank you|for me)?[ ,.]*$/, '').trim()
    const w = daysIn(s); let m: RegExpMatchArray | null
    if (/\b\d+(\.\d+)? ?(kg|kilos?|lbs?|pounds?)\b|\b(weight|heavier|lighter)\b/.test(s)) return fail('Weights are not part of the schedule. The app suggests them from what you log, and you can change them during a workout.')
    if (/\b(calories?|kcal|protein|meals?|eat|food|breakfast|lunch|dinner|snacks?|recipes?)\b/.test(s)) return fail('I can only change your workout schedule here. For food, open Nutrition and tap Adjust.', true)
    if ((m = s.match(/^(?:shift|push|move) (?:everything|all|(?:my |the )?(?:whole |entire )?(?:week|schedule|plan|workouts?))\b(.*)$/)) && !w.length) { const n = Number(m[1].match(/\d+/)?.[0] ?? 1); return this.rotate(/earlier|before/.test(m[1]) || (/back/.test(m[1]) && !s.startsWith('push')) ? -n : n) }
    if (/^(?:only )?(?:train|work ?out|exercise|gym|go)(?: to)?(?: the)?(?: gym)? (?:every ?day|daily)$/.test(s)) return this.trainOn([0, 1, 2, 3, 4, 5, 6])
    // How many days, or exactly which days.
    if ((m = s.match(/\b(\d+) ?(?:days?|times?|workouts?|sessions?|x)(?: (?:a|per|every|each|in a|this))? ?week\b/)) || (m = s.match(/^(?:only )?(?:train|work ?out|go|do|gym) (?:only |just )?(\d+) days?$/))) {
      const about = noDay(strip(s.replace(m[0], ' ').replace(DAY_RE, ' ').replace(/\b(train|work ?out|go|gym|only|just|can|i|do|make|set|change|to|for|on|and|at|least|have|want|schedule|plan|week|it|be|increase|reduce|decrease|exercise|lift|up|down|into)\b/g, ' ')))
      if (about) return fail(`To train ${about} more or less often, name the day, for example "Add a leg exercise to Friday" or "Put Lower A on Saturday".`)
      const n = Number(m[1]); if (n < 1 || n > 7) return fail('Choose between 1 and 7 days a week.')
      if (this.p.schedule.filter(Boolean).length === n) return void this.notes.add(`Your plan already has ${plural(n, 'workout')} a week.`)
      return this.trainOn(w.length === n ? w : [[0], [0, 3], [0, 2, 4], [0, 1, 3, 4], [0, 1, 2, 4, 5], [0, 1, 2, 3, 4, 5], [0, 1, 2, 3, 4, 5, 6]][n - 1])
    }
    const off = /\b(rest|off|free)\b|\bno (gym|workouts?|training|exercise)\b/.test(s) && !/\brest (?:for |of |to |time )*\d|\d+ ?(?:sec|min)/.test(s), cant = /\b(can'?t|cannot|won'?t|not able|unable|busy|unavailable|don'?t have time|not free|no time|exams?|class(?:es)?|college|meetings?|wedding|travell?ing|trip|appointment|function)\b/.test(s)
    const left = noDay(strip(s.replace(DAY_RE, ' ').replace(/\b(rest|off|free|no|gym|exams?|class(?:es)?|college|meetings?|wedding|travell?ing|trip|appointment|function|change|as|i'm|can'?t|can|cannot|won'?t|not|able|unable|busy|unavailable|don'?t|have|time|make|set|turn|into|be|is|are|i|i'm|im|am|on|to|in|and|or|as|go|train|work|out|workout|take|keep|add|want|put|instead|only|just|exercise|do|for|days?|give|me|skip|available|will|with|at)\b/g, ' ')))
    if (w.length && !left.replace(/\b(too|also|as well)\b/g, '').trim() && !cant && !/\bonly\b/.test(s) && /\b(?:i'm|am) (?:free|available)\b|\b(too|also|as well)\b/.test(s)) return fail(`To train on ${listText(w.map((i) => DOW_LONG[i]))}, say which workout, for example "Put ${this.p.days[0]?.name ?? 'Day 1'} on ${DOW_LONG[w[0]]}". To train on no other days, say "I can only train ${listText(w.map((i) => DOW_LONG[i]))}".`)
    if (w.length && !left && (cant || off) && !/\bonly\b/.test(s)) return this.rest(w, cant && !/\bnot free\b.*\boff\b/.test(s))
    if (w.length && !left && !cant && /\b(only|train|gym|work ?out|available|free|go)\b/.test(s) && (w.length > 1 || /\bonly\b/.test(s))) return this.trainOn(w)
    // Two things trading places, or one replacing another.
    if ((m = s.match(/^(?:i )?(?:hate|don'?t like|can'?t do)(?: doing)? (.+)$/))) return this.replace(m[1], '')
    if ((m = s.match(/^(?:do |use |have |put |i'?ll do )?(.+?) instead of (.+)$/))) return this.trade(m[2], m[1])
    if ((m = s.match(/^(?:swap|switch|exchange|replace|change|substitute|trade)(?: out)? (.+?) (?:with|for|and|to|by|into|<->) (.+)$/)) && !volume(m[2]).only) return this.trade(m[1], m[2], /^(swap|switch|exchange|trade)/.test(s))
    if ((m = s.match(/^(?:swap|replace|switch|substitute)(?: out)? (.+)$/))) return this.replace(m[1], '')
    if ((m = s.match(/^(?:put|move|do|start with|make|have) (.+?) (?:to (?:the )?|at (?:the )?)?(first|last|start|top|beginning|end|bottom)\b(.*)$/))) return this.order(`${m[1]}${m[3]}`, /last|end|bottom/.test(m[2]))
    if ((m = s.match(/^(?:move|shift|put|set|schedule|change|do|have|reschedule|make|add|i'?ll do)\b (.+?) (?:to|on|onto|for|into|=) (.+)$/)) ?? (m = s.match(new RegExp(`^(?:make|set)() ?((?:${DAY_WORDS.join('|')})\\b.+)$`)))) {
      let a = m[1], b = m[2], first = false
      if (!a) { const x = b.match(new RegExp(`^(${DAY_WORDS.join('|')}) (?:to |as |a |an |my |the )*(.+)$`)); if (x) { a = x[2]; b = x[1]; first = true } }
      // "set Saturday to Upper A" names the weekday first.
      if (/^(set|make|change|have)\b/.test(s) && daysIn(a).length === 1 && !daysIn(b).length && this.named(b).length) { [a, b] = [b, a]; first = true }
      const to = daysIn(b), here = daysIn(a), whole = this.named(a), moving = /^(move|shift|reschedule|change)/.test(s)
      if (to.length === 1 && !noDay(strip(b.replace(DAY_RE, ' ')))) {
        if (here.length === 1 && (!noDay(strip(a.replace(DAY_RE, ' '))) || this.named(a.replace(DAY_RE, ' ')).includes(this.at(here[0])!))) return this.move(here[0], to[0])
        if (whole.length) { const d = this.oneDay(a)!, on = this.when(d); return !on.length || first || (!moving && this.at(to[0]) !== d && on.length > 1) ? this.put(to[0], d) : /^add/.test(s) ? this.put(to[0], d) : on.includes(to[0]) ? void this.notes.add(`${d.name} is already on ${DOW_LONG[to[0]]}.`) : this.move(this.slot(a)!, to[0]) }
      }
      if (moving && !volume(b).any) { if (here.length === 1 && !noDay(strip(a.replace(DAY_RE, ' ')))) { const t = this.slot(b); if (t !== null) return this.move(here[0], t) } if (this.day(b)) return this.moveExercise(a, b) }
    }
    if ((m = s.match(/^(?:add|include|insert|more|give me|put|have|throw in|i want|do|start(?: doing)?)\b (.+)$/))) {
      if (/\b(?:sets?|reps?) (?:to|for|on)\b/.test(m[1]) && /^(?:\d+|a|an|another|1) (?:more |extra )?(?:sets?|reps?) /.test(m[1]) && this.tuneMore(m[1])) return
      if (!/^(add|include|insert|more|give|throw)/.test(s) && volume(m[1]).any) { const pl = this.place(volume(m[1]).rest); if (this.search(pl.what, this.inPlan(pl.day)).length) { this.tune(s); return } }
      return this.add(m[1])
    }
    if (/\b(more|extra|another|fewer|less|increase|decrease|reduce)\b/.test(s) && /\bsets?\b/.test(s) && this.tuneMore(s)) return
    if ((m = s.match(/^(?:remove|delete|drop|take out|take|cut|get rid of|stop(?: doing)?|skip|no more|cancel|clear|ditch|(?:i )?don'?t (?:want to |wanna )?(?:do|want)|no)\b (.+?)(?: (?:out|away|off))?$/))) {
      const whole = !daysIn(m[1]).length ? this.named(m[1]) : []
      if (w.length && !noDay(strip(m[1].replace(DAY_RE, ' ').replace(/\b(on|and)\b/g, ' ')))) return this.rest(w, false)
      if (whole.length && !this.search(m[1], this.inPlan(null)).some((e) => searchName(e.name) === searchName(strip(m![1])))) { const i = this.slot(m[1]); if (i !== null) return this.rest([i], false) }
      return this.remove(m[1])
    }
    if (this.tune(s)) return
    return fail(`I didn't understand "${clause}". Try one of the examples.`, true)
  }
  trade(a: string, b: string, both = false) {
    const da = daysIn(a).length || this.named(a).length, db = daysIn(b).length || this.named(b).length, onlyDay = (x: string) => !noDay(strip(x.replace(DAY_RE, ' '))) || (!daysIn(x).length && this.named(x).length > 0)
    if (da && db && onlyDay(a) && onlyDay(b)) {
      if (both || (!daysIn(b).length && this.named(b).some((d) => !this.when(d).length) ? false : daysIn(a).length > 0 && daysIn(b).length > 0)) { const x = this.slot(a), y = this.slot(b); if (x !== null && y !== null) return this.swapSlots(x, y) }
      const i = this.slot(a), d = daysIn(b).length ? this.at(daysIn(b)[0]) : this.oneDay(b); if (i !== null && d) return this.put(i, d)
    }
    if (daysIn(a).length && onlyDay(a) && /^rest\b/.test(strip(b))) return this.rest(daysIn(a), false)
    if (!da && daysIn(b).length && onlyDay(b)) return this.moveExercise(a, b)
    if ((da && onlyDay(a)) || (daysIn(b).length && onlyDay(b))) return fail(`I can't tell what should replace ${a}. Name a day in your plan: ${listText(this.p.days.map((d) => d.name))}.`)
    return this.replace(a, b)
  }
  /** "one more set of squats", "fewer sets on Monday". */
  tuneMore(s: string): boolean {
    const less = /\b(fewer|less|decrease|reduce|remove|drop)\b/.test(s), n = Number(s.match(/\b(\d+)\b/)?.[1] ?? 1), reps = /\breps?\b/.test(s) && !/\bsets?\b/.test(s)
    const { what, day } = this.place(s), s2 = strip(what.replace(/\b(\d+|more|extra|another|fewer|less|increase|decrease|reduce|add|remove|drop|do|sets?|reps?|to|for|on|by|in|of|everything|number)\b/g, ' '))
    if (!s2 && !day && !/\b(everything|all|every)\b/.test(s)) return fail('Tell me which exercise, for example "Add a set to squats".')
    const m = s2 ? this.muscle(s2) : null, ids = new Set((s2 ? (m ? this.inPlan(day).filter((e) => (e.kind ?? e.muscle) === m) : [this.mine(s2, day)]) : this.inPlan(day).filter((e) => !e.kind)).map((e) => e.id)), k = less ? -n : n, had = this.lines.length
    for (const d of day ? [day] : this.p.days) { let hit = false
      d.items = d.items.map((i) => { if (!ids.has(i.exerciseId)) return i; const x = reps ? { ...i, repMin: Math.max(1, Math.min(300, i.repMin + k)), repMax: Math.max(1, Math.min(300, i.repMax + k)) } : { ...i, sets: Math.max(1, Math.min(12, i.sets + k)) }; if (this.text(x) === this.text(i)) return i; hit = true; this.lines.push(`${d.name}: ${this.name(i.exerciseId)} ${this.text(x)} (was ${this.text(i)})`); return x })
      if (hit) this.shared(d) }
    if (this.lines.length === had) return fail(ids.size ? 'Sets can go from 1 to 12.' : `I can't find ${s2 || 'any exercise'} there.`)
    return true
  }
}
const ORIGINAL = new Set(EXERCISES.slice(0, 92).map((e) => e.id))
const STAPLE = new Set(SPLITS.flatMap((x) => x.days.flatMap(([, ids]) => ids)))
/** What people in a gym mean by the short name. */
const NICK: Record<string, string> = { bench: 'bench', 'bench press': 'bench', 'flat bench': 'bench', squat: 'squat', 'back squat': 'squat', 'dumbbell press': 'db_bench', 'db press': 'db_bench', 'shoulder press': 'db_ohp', 'military press': 'ohp', row: 'bb_row', curl: 'db_curl', 'bicep curl': 'db_curl', deadlift: 'deadlift', dip: 'chest_dip', 'leg curl': 'lying_curl', 'calf raise': 'standing_calf', 'lateral raise': 'lat_raise', 'pull up': 'pullup', pullup: 'pullup', 'push up': 'pushup', pulldown: 'lat_pulldown', lunge: 'lunge', 'incline bench': 'incline_bench', 'hip thrust': 'hip_thrust', pushdown: 'pushdown', shrug: 'db_shrug', 'preacher curl': 'preacher_curl' }
const searchName = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim().split(' ').map((w) => (w.length > 3 && !w.endsWith('ss') ? w.replace(/s$/, '') : w)).join(' ')
const VOCAB = [...new Set(EXERCISES.flatMap((e) => `${e.name} ${e.alt ?? ''}`.toLowerCase().split(/[^a-z]+/)).filter((w) => w.length > 3))]
const spell = (w: string) => { if (w.length < 4 || VOCAB.includes(w)) return w; const max = w.length > 6 ? 2 : 1, b = VOCAB.map((v) => ({ v, n: dist(w, v, max) })).filter((x) => x.n <= max).sort((a, c) => a.n - c.n)[0]; return b?.v ?? w }
/** Training this close to another workout day: 0, 1 or 2 neighbours. */
const near = (s: (string | null)[], i: number) => Number(!!s[(i + 1) % 7]) + Number(!!s[(i + 6) % 7])

/** Reads sets, reps and rest out of a phrase and returns what is left of it. */
function volume(raw: string) {
  let rest = raw, sets: number | null = null, reps: [number, number] | null = null, pause: number | null = null
  const take = (r: RegExp, f: (m: RegExpMatchArray) => void) => { const m = rest.match(r); if (m) { f(m); rest = rest.replace(m[0], ' ') } }
  const range = (a: string, b?: string): [number, number] => { const x = Number(a), y = Number(b ?? a); return x <= y ? [x, y] : [y, x] }
  take(/\b(?:with )?(\d+) ?(?:sec(?:ond)?s?|s|min(?:ute)?s?)\b (?:of )?rest\b/, (m) => { pause = Number(m[1]) * (/\d ?min/.test(m[0]) ? 60 : 1) })
  take(/\b(?:with )?rest(?: time)?(?: (?:of|to|for|is|between sets|between))* ?(\d+(?:\.\d+)?) ?(sec(?:ond)?s?|s|min(?:ute)?s?|m)?\b(?: between sets)?/, (m) => { const n = Number(m[1]); pause = Math.round(n * (m[2]?.startsWith('m') || (!m[2] && n <= 10) ? 60 : 1)) })
  take(/\b(\d+) ?(?:x|by|sets? ?(?:of|x|by|,|with)?) ?(\d+)(?: ?(?:-|to) ?(\d+))?(?: ?(?:reps?|sec(?:ond)?s?|min(?:ute)?s?))?\b/, (m) => { sets = Number(m[1]); reps = range(m[2], m[3]) })
  take(/\b(\d+) ?sets?\b(?: of\b)?/, (m) => { sets = Number(m[1]) })
  take(/\b(\d+)(?: ?(?:-|to) ?(\d+))? ?(?:reps?|sec(?:ond)?s?|min(?:ute)?s?)\b(?: of\b)?/, (m) => { reps = range(m[1], m[2]) })
  const any = sets !== null || reps !== null || pause !== null
  if (sets !== null && (sets < 1 || sets > 12)) fail('Sets can go from 1 to 12.')
  if (reps !== null && (reps[0] < 1 || reps[1] > 300)) fail('Reps can go from 1 to 300.')
  if (pause !== null && pause > 600) fail('Rest can be at most 10 minutes.')
  rest = rest.replace(/\s+/g, ' ').trim().replace(/^(?: ?(?:of|and|with|,))+ |(?: (?:and|with|of|to|at|by|for|,))+$/g, '').trim()
  return { rest, any, only: any && !strip(rest.replace(/\b(to|for|and|with)\b/g, ' ')), apply: (i: PlanItem): PlanItem => ({ ...i, sets: sets ?? i.sets, repMin: reps?.[0] ?? i.repMin, repMax: reps?.[1] ?? i.repMax, restSec: pause ?? i.restSec }) }
}

const FILLER = /\b(i|i'll|i'm|will|would|like|want|need|please|coach|do|doing|have|make|put|add|schedule|be|to|on|and|then|also|a|an|the|my|for|with|of|in|it|is|version|versions|kind|type|exercises?|different|separate|another|second|unique|workouts?|sessions?|days?|each|every|week)\b/g
const DIFFERENT = /\b(different|separate|another|second|unique)\b/
/** "Push on Monday and a different push on Thursday": which weekdays one kind of workout is on, with its own exercises each time if asked. */
function kindOnDays(raw: string, c: CommandCtx): Change | null {
  if (!c.plan || /^(what|which|should|how|when|why|did|do i|am|is|are|does|where|who|can|could)\b/.test(raw)) return null
  const named = daysIn(raw), differ = DIFFERENT.test(raw); if (!named.length) return null
  const said = [...new Set(raw.replace(DAY_RE, ' ').replace(FILLER, ' ').replace(/[^a-z0-9&' ]/g, ' ').split(' ').filter(Boolean))].join(' '), base = (d: PlanDay) => d.name.replace(/ (?:[A-Z]|\d)$/, '')
  if (!said || (named.length < 2 && !differ && !new RegExp(`^${said.replace(/[^a-z0-9& ]/g, '')}(?: days?| workout| session)? on \\w+$`).test(raw))) return null
  const group = c.plan.days.filter((d) => d.items.length && [base(d).toLowerCase(), base(d).toLowerCase().replace(/s$/, '')].includes(said)); if (!group.length) return null
  const was = Array.from({ length: 7 }, (_, i) => c.plan!.schedule[i] ?? null), next = [...was], ids = new Set(group.map((d) => d.id)), on = was.flatMap((id, i) => (id && ids.has(id) ? [i] : []))
  // One weekday adds to the week, unless the workout is already on two days: then the later one moves.
  const want = named.length > 1 ? named : on.includes(named[0]) ? on : [...(on.length > 1 ? on.slice(0, -1) : on), named[0]].sort((a, b) => a - b)
  const freed = on.filter((i) => !want.includes(i)), pushed = want.filter((i) => !on.includes(i) && was[i]).map((i) => was[i])
  for (const i of freed) next[i] = pushed.shift() ?? null
  want.forEach((i, n) => { next[i] = (group[n] ?? group[0]).id })
  let plan: Plan = { ...c.plan, schedule: next, days: c.plan.days.map((d) => ({ ...d, items: d.items.map((x) => ({ ...x })) })) }
  if (differ) plan = varyRepeats(plan, c.exs, c.profile, c.lifts, group[0].id)
  const at = (p: Plan, id: string | null) => p.days.find((d) => d.id === id)?.name ?? 'rest', lines = next.flatMap((_, i) => { const a = at(c.plan!, was[i]), b = at(plan, plan.schedule[i]); return a === b ? [] : [`${DOW_LONG[i]}: ${b}${a === 'rest' || b === 'rest' ? '' : ` instead of ${a}`}`] }), notes: string[] = []
  for (const d of plan.days) if (!c.plan.days.some((x) => x.id === d.id)) lines.push(`${d.name}: ${d.items.map((x) => c.exs.get(x.exerciseId)?.name).join(', ')}`)
  for (const id of new Set(pushed)) if (id && !plan.schedule.includes(id)) notes.push(`${at(plan, id)} is no longer in your week. It stays saved in the plan, so you can put it back on any day.`)
  if (!differ && want.length > 1 && group.length === 1) notes.push(`Both days have the same exercises. Say "different ${said} on ${DOW_LONG[want[want.length - 1]]}" to change that.`)
  return lines.length ? { kind: 'change', plan, lines, notes } : null
}

/** null means the text is not a request to change the plan. */
export function command(text: string, c: CommandCtx): CommandResult | null {
  const raw = clean(text, c.today); if (!raw || URGENT.test(raw)) return null
  const kind = PAIN.test(raw) ? null : kindOnDays(raw, c); if (kind) return kind
  if (!isCommand(raw.replace(/^(?:(?:please|hey|ok|coach)[ ,]+)+/, ''))) return null
  const parts = raw.split(new RegExp(`\\s*(?:;|\\.(?!\\d)|\\n|,? (?:and then|then|and also|but|because|so)\\b|,(?= ?(?:and )?(?:please )?(?:${VERB})\\b)| and (?=(?:${VERB})\\b))\\s*`)).map((x) => x.trim()).filter(Boolean)
  const pain = PAIN.test(raw), clauses = pain ? parts.filter((x) => !PAIN.test(x)) : parts; if (!clauses.length) return null
  if (!c.plan) return { kind: 'problem', text: 'You have no active plan yet. Choose one first, then I can change it for you.' }
  const copy: Plan = { ...c.plan, schedule: Array.from({ length: 7 }, (_, i) => c.plan!.schedule[i] ?? null), days: c.plan.days.map((d) => ({ ...d, items: d.items.map((i) => ({ ...i })) })) }
  let n = 0; const ed = new Editor(copy, c, (x) => clauses.map((y, i) => (i === n ? x : y)).join('; '))
  try { for (; n < clauses.length; n++) ed.run(clauses[n]) } catch (e) {
    if (!(e instanceof Stop)) throw e
    // All or nothing: half of a request is never offered as if it were the whole.
    return e.result.kind === 'problem' && clauses.length > 1 ? { ...e.result, text: `${e.result.text} Nothing was changed.` } : e.result
  }
  if (pain) ed.notes.add('Do not train through sharp pain. See a doctor or physiotherapist if it is severe, swollen or does not ease within a week.')
  if (!ed.lines.length) return { kind: 'problem', text: [...ed.notes].join(' ') || 'That changes nothing in your plan.' }
  return { kind: 'change', plan: copy, lines: ed.lines, notes: [...ed.notes] }
}

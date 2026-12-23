import { useMemo, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Apple, BedDouble, BookmarkPlus, CalendarRange, Dumbbell, EggFried, Moon, Soup, Zap, Check, ChevronLeft, ChevronRight, Lightbulb, Plus, RefreshCw, Share2, ShoppingBasket, Sparkles } from 'lucide-react'
import { db, upsertDay } from '../db/db'
import type { FoodLog, PlannedMeal, Profile, Slot, Targets } from '../db/types'
import { recipeById, alternatives, dayPlanTotals, generateMealPlan, groceryCost, groceryList, groceryUsed, mealName, resolveMeal, SCALES, slotsFor, swapOptions } from '../engine/planner'
import { SLOTS, slotLabel } from '../data/recipes'
import { energyStatus, MAX_BUFFER, paceRange, PROTEIN_RANGE, suggestBuffer, totals, type DayTotal } from '../engine/nutrition'
import { reviewTrend } from '../engine/body'
import { slotNow } from '../engine/coach'
import { useData } from '../store'
import { addDays, clamp, dayKey, fmtDate, num, plural, relDay, round, rupees, sum, uid } from '../util'
import { go } from '../router'
import { AutoOr, Bar, Btn, Card, Chip, cx, Empty, Group, H2, IconBtn, List, NumInput, Row, Screen, Seg, Sheet, Stat, Stepper, toast } from '../ui/kit'
import { Ring } from '../ui/charts'
import { AddFood, EditLog, logItems, macroLine, MealBuilder } from './food'

const SLOT_ICON: Record<Slot, [typeof Apple, string]> = { breakfast: [EggFried, 'core'], midmorning: [Apple, 'legs'], lunch: [Soup, 'push'], preworkout: [Zap, 'mix'], postworkout: [Dumbbell, 'pull'], dinner: [Moon, 'pull'], bedtime: [BedDouble, 'rest'] }
const Tint = ({ c, children }: { c: string; children: ReactNode }) => <span className="grid size-11 shrink-0 place-items-center rounded-2xl" style={{ background: `color-mix(in oklab, var(--m-${c}) 18%, var(--surface))`, color: `var(--m-${c})` }}>{children}</span>
export const useMealPlan = () => useLiveQuery(async () => (await db.mealPlans.orderBy('createdAt').last()) ?? null)
export function MacroBars({ t, target }: { t: Pick<DayTotal, 'p' | 'c' | 'f' | 'fi'>; target: Targets }) {
  return <div className="flex w-full flex-col gap-2.5">{([['Protein', t.p, target.protein, 's1'], ['Carbs', t.c, target.carbs, 's3'], ['Fat', t.f, target.fat, 's2']] as const).map(([l, v, m, tone]) => <div key={l}><div className="mb-1 flex justify-between text-sm"><span className="text-ink2">{l}</span><span className="tabular-nums"><b className="font-semibold">{num(v)}</b> / {num(m)} g</span></div><Bar label={l} value={v} max={m} tone={tone} /></div>)}</div>
}

export function NutritionPage() {
  const { today, foodLogs, calc, recovery } = useData(), T = calc.targets, [date, setDate] = useState(today), [add, setAdd] = useState<Slot | null>(null), [edit, setEdit] = useState<FoodLog | null>(null), [save, setSave] = useState<Slot | null>(null), [meal, setMeal] = useState<PlannedMeal | null>(null)
  const plan = useMealPlan(), logs = foodLogs.filter((l) => l.date === date), t = totals(logs), left = T.kcal - t.kcal, planned = plan?.days.find((d) => d.date === date)?.meals ?? [], { profile, foods } = useData()
  const water = recovery.find((r) => r.date === date)?.waterMl ?? 0, slots = SLOTS.filter((s) => slotsFor(profile.mealsPerDay).includes(s.id) || logs.some((l) => l.slot === s.id) || planned.some((p) => p.slot === s.id)), hidden = SLOTS.filter((s) => !slots.includes(s))
  const pour = async (ml: number) => { await upsertDay(db.recovery, date, { waterMl: Math.max(0, water + ml) }) }
  return <Screen title="Nutrition">
    <div className="card flex items-center justify-between rounded-3xl bg-surface px-1"><IconBtn icon={ChevronLeft} label="Previous day" onClick={() => setDate(addDays(date, -1))} /><button className="min-h-12 px-3 font-semibold" onClick={() => setDate(today)}>{relDay(date, today)}{date !== today && <span className="ml-2 text-sm font-normal text-ink2">{fmtDate(date, { weekday: 'short', day: 'numeric', month: 'short' })}</span>}</button><IconBtn icon={ChevronRight} label="Next day" disabled={date >= addDays(today, 7)} onClick={() => setDate(addDays(date, 1))} /></div>
    <Card><div className="flex items-center gap-5"><Ring value={t.kcal} max={T.kcal}><div className="num text-3xl leading-none">{num(Math.abs(left))}</div><div className="text-sm text-ink2">kcal {left >= 0 ? 'left' : 'over'}</div></Ring><MacroBars t={t} target={T} /></div>
      <p className="mt-4 text-sm text-ink2">Calories <b className="font-semibold text-ink">{num(t.kcal)} / {num(T.kcal)}</b> kcal. Fibre <b className="font-semibold text-ink">{num(t.fi)} / {T.fibre}</b> g.{logs.length > 0 && ` About ${rupees(sum(logs.map((l) => l.cost ?? 0)))} spent.`}</p>
      <p className="mt-1 text-sm text-ink2">{energyStatus(t.kcal, calc).text}{calc.buffer > 0 && ` Goal ${num(calc.goalKcal)} kcal, plus a ${num(calc.buffer)} kcal buffer.`} <button className="font-semibold text-accent-text" onClick={() => go('/nutrition/targets')}>Adjust</button></p></Card>
    <div className="grid grid-cols-3 gap-2">{([[CalendarRange, 'Meal plan', '/nutrition/plan', 'pull'], [ShoppingBasket, 'Groceries', '/nutrition/grocery', 'legs'], [Lightbulb, 'What to eat', '/nutrition/ideas', 'core']] as const).map(([I, l, to, c]) => <button key={to} onClick={() => go(to)} className="card flex min-h-24 flex-col items-center justify-center gap-2 rounded-3xl bg-surface text-sm font-medium transition-transform active:scale-[0.97]"><Tint c={c}><I size={21} aria-hidden /></Tint>{l}</button>)}</div>
    {slots.map((s) => { const l = logs.filter((x) => x.slot === s.id), p = planned.filter((x) => x.slot === s.id && !l.some((y) => y.recipeId === x.recipeId)); return <Card key={s.id} className="py-3"><div className="flex items-center gap-1"><Tint c={SLOT_ICON[s.id][1]}>{(() => { const I = SLOT_ICON[s.id][0]; return <I size={21} aria-hidden /> })()}</Tint><div className="min-w-0 flex-1 pl-2"><h2 className="font-semibold">{s.label}</h2><p className="text-sm text-ink2">{l.length ? macroLine(totals(l)) : s.hint}</p></div>{l.length > 0 && <IconBtn icon={BookmarkPlus} label={`Save ${s.label.toLowerCase()} as a meal`} onClick={() => setSave(s.id)} />}<IconBtn icon={Plus} label={`Add food to ${s.label.toLowerCase()}`} className="bg-raised text-ink" onClick={() => setAdd(s.id)} /></div>
      {(l.length > 0 || p.length > 0) && <div className="mt-2 border-t border-line"><List>{l.map((x) => <Row key={x.id} title={x.name} sub={x.label} right={<span className="num text-lg">{num(x.kcal)}</span>} onClick={() => setEdit(x)} />)}
        {p.map((x) => { const r = recipeById(x.recipeId); if (!r) return null; const v = resolveMeal(r, x.scale, x.swaps, foods); return <div key={x.recipeId} className="flex items-center gap-2"><Row title={<span className="text-ink2">{mealName(r, x.swaps, foods)}</span>} sub={`Planned, ${macroLine(v.macros)}`} right={<span />} onClick={() => setMeal(x)} /><Btn size="sm" onClick={() => void logMeal(x, date, foods)}>Log</Btn></div> })}</List></div>}</Card> })}
    {hidden.length > 0 && <div className="flex flex-wrap items-center gap-2"><span className="text-sm text-ink2">Add to</span>{hidden.map((s) => <Chip key={s.id} onClick={() => setAdd(s.id)}>{s.label}</Chip>)}</div>}
    <Card><H2 right={<span className="num text-lg">{round(water / 1000, 2)} / {round(T.water / 1000, 1)} L</span>}>Water</H2><Bar label="Water" value={water} max={T.water} tone="s1" /><div className="mt-3 flex gap-2"><Btn size="sm" className="flex-1" onClick={() => pour(250)}>+250 ml</Btn><Btn size="sm" className="flex-1" onClick={() => pour(500)}>+500 ml</Btn><Btn size="sm" disabled={!water} onClick={() => pour(-250)}>-250</Btn></div></Card>
    {add && <AddFood date={date} slot={add} onClose={() => setAdd(null)} />}{edit && <EditLog log={edit} onClose={() => setEdit(null)} />}
    {save && <MealBuilder meal={{ id: uid(), name: '', createdAt: Date.now(), items: logs.filter((l) => l.slot === save).map(({ name, foodId, recipeId, grams, label, cost, kcal, p, c, f, fi }) => ({ name, foodId, recipeId, grams, label, cost, kcal, p, c, f, fi })) }} onClose={() => setSave(null)} />}
    {meal && <MealSheet meal={meal} date={date} onClose={() => setMeal(null)} />}
  </Screen>
}

export const logMeal = (m: PlannedMeal, date: string, foods: Parameters<typeof resolveMeal>[3]) => {
  const r = recipeById(m.recipeId); if (!r) return Promise.resolve()
  const x = resolveMeal(r, m.scale, m.swaps, foods)
  return logItems([{ name: mealName(r, m.swaps, foods), foodId: null, recipeId: r.id, grams: x.grams, label: m.scale === 1 ? '1 portion' : `${m.scale}× portion`, cost: x.cost, ...x.macros }], date, m.slot)
}

/** Recipe with live nutrition and cost. When `onChange` is given it can edit the plan. */
export function MealSheet({ meal, date, onClose, onChange }: { meal: PlannedMeal; date: string; onClose: () => void; onChange?: (m: PlannedMeal) => void }) {
  const { profile, foods, today } = useData(), [m, setM] = useState(meal), [swap, setSwap] = useState<string | null>(null), [alt, setAlt] = useState(false), r = recipeById(m.recipeId)
  if (!r) return null
  const x = resolveMeal(r, m.scale, m.swaps, foods), set = (p: Partial<PlannedMeal>) => { const n = { ...m, ...p }; setM(n); onChange?.(n) }
  return <Sheet title={mealName(r, m.swaps, foods)} onClose={onClose} footer={<Btn full size="lg" variant="primary" icon={Check} onClick={() => { void logMeal(m, date > today ? today : date, foods); onClose() }}>{date > today ? 'Log as eaten today' : `Log to ${slotLabel(m.slot).toLowerCase()}`}</Btn>}><div className="flex flex-col gap-5">
    <div className="grid grid-cols-4 gap-2"><Stat label="Calories" value={num(x.macros.kcal)} /><Stat label="Protein" value={num(x.macros.p)} unit="g" /><Stat label="Cost" value={rupees(x.cost)} /><Stat label="Time" value={r.minutes} unit="min" /></div>
    <Group label="Portion"><div className="flex flex-wrap gap-2">{SCALES.map((s) => <Chip key={s} on={m.scale === s} onClick={() => set({ scale: s })}>{s}×</Chip>)}</div></Group>
    <div><h3 className="mb-1 font-semibold">Ingredients</h3><List>{x.ingredients.map((i) => { const o = i.from ?? i.foodId, can = swapOptions(o, profile, foods).length > 0; return <div key={o} className="flex min-h-12 items-center gap-2 py-1"><span className="flex-1">{i.food.name}</span><span className="num text-ink2">{num(i.g)} {['milk_toned', 'milk_full', 'milk_double', 'soy_milk'].includes(i.foodId) ? 'ml' : 'g'}</span>{can ? <Btn size="sm" variant="ghost" onClick={() => setSwap(o)}>Swap</Btn> : <span className="w-16" />}</div> })}</List></div>
    <div><h3 className="mb-2 font-semibold">Method</h3><ol className="flex flex-col gap-2">{r.steps.map((s, i) => <li key={i} className="flex gap-3 text-ink2"><span className="num w-4 text-lg leading-6 text-ink">{i + 1}</span>{s}</li>)}</ol></div>
    <p className="text-sm text-ink3">Weights are raw. Nutrition and cost are estimates from the ingredient list.</p><Btn icon={RefreshCw} onClick={() => setAlt(true)}>Show other meals</Btn></div>
    {swap && <Sheet title={`Instead of ${foods.get(swap)?.name.toLowerCase()}`} onClose={() => setSwap(null)}><List>{m.swaps[swap] && <Row title={`Back to ${foods.get(swap)?.name.toLowerCase()}`} onClick={() => { const s = { ...m.swaps }; delete s[swap]; set({ swaps: s }); setSwap(null) }} />}{swapOptions(swap, profile, foods).map((s) => { const v = resolveMeal(r, m.scale, { ...m.swaps, [swap]: s.to }, foods); return <Row key={s.to} title={foods.get(s.to)!.name} sub={`${s.note}. Meal becomes ${macroLine(v.macros)}, ${rupees(v.cost)}`} onClick={() => { set({ swaps: { ...m.swaps, [swap]: s.to } }); setSwap(null) }} /> })}</List></Sheet>}
    {alt && <Sheet title={`Other ${slotLabel(m.slot).toLowerCase()} ideas`} onClose={() => setAlt(false)}><List>{alternatives(m.slot, { kcal: x.macros.kcal, p: x.macros.p, cost: x.cost }, profile, foods, [m.recipeId]).map((o) => <Row key={o.recipe.id} title={mealName(o.recipe, o.swaps, foods)} sub={`${macroLine(o.m)}, ${rupees(o.cost)}, ${o.recipe.minutes} min`} onClick={() => { set({ recipeId: o.recipe.id, scale: o.scale, swaps: o.swaps }); setAlt(false) }} />)}</List></Sheet>}
  </Sheet>
}

export function PlanPage() {
  const { profile, calc, foods, today } = useData(), plan = useMealPlan(), [budget, setBudget] = useState<number | null>(null), [busy, setBusy] = useState(false), [di, setDi] = useState<string | null>(null), [open, setOpen] = useState<number | null>(null)
  const perDay = budget ?? Math.round(profile.monthlyBudget / 30)
  const make = () => { setBusy(true); setTimeout(async () => { try { const old = plan, p = generateMealPlan({ profile, targets: calc.targets, foods, start: dayKey(), budgetPerDay: perDay, seed: Date.now() % 1e9 }); await db.transaction('rw', db.mealPlans, async () => { await db.mealPlans.clear(); await db.mealPlans.put(p) }); setDi(null); toast('New 7-day plan ready', old ? () => void db.transaction('rw', db.mealPlans, async () => { await db.mealPlans.clear(); await db.mealPlans.put(old) }) : undefined) } finally { setBusy(false) } }, 30) }
  if (plan === undefined) return null
  const day = plan?.days.find((d) => d.date === (di ?? today)) ?? plan?.days.at(-1), t = day && dayPlanTotals(day.meals, foods), avg = plan && sum(plan.days.map((d) => dayPlanTotals(d.meals, foods).cost)) / Math.max(1, plan.days.length)
  const change = (i: number, m: PlannedMeal) => { if (plan && day) void db.mealPlans.put({ ...plan, days: plan.days.map((d) => (d.date === day.date ? { ...d, meals: d.meals.map((x, n) => (n === i ? m : x)) } : d)) }) }
  return <Screen title="Meal plan" sub={`${num(calc.targets.kcal)} kcal and ${calc.targets.protein} g protein a day`} backTo="/nutrition" right={plan && <IconBtn icon={ShoppingBasket} label="Grocery list" onClick={() => go('/nutrition/grocery')} />}>
    <Card><Group label="Food budget a day (₹)" hint={`${rupees(perDay * 30)} a month. Your profile says ${rupees(profile.monthlyBudget)}.`}><Stepper label="Budget a day" dp={0} step={10} min={20} max={2000} value={perDay} onChange={setBudget} /></Group><Btn full variant={plan ? 'soft' : 'primary'} icon={Sparkles} className="mt-4" disabled={busy} onClick={make}>{busy ? 'Planning…' : plan ? 'Make a new 7-day plan' : 'Make my 7-day plan'}</Btn></Card>
    {!plan && <p className="px-1 text-sm text-ink2">Meals match your diet, allergies, kitchen, time and budget, and reuse ingredients to cut waste. <button className="font-semibold text-accent-text" onClick={() => go('/profile/food')}>Change food settings</button></p>}
    {plan && day && t && <>{plan.notes.map((n) => <p key={n} className="rounded-xl bg-accent-soft p-3 text-sm">{n}</p>)}{plan.days.at(-1)!.date < today && <p className="rounded-xl bg-accent-soft p-3 text-sm">This plan has ended. Make a new one for this week.</p>}
      <div className="scroll-x -mx-4 flex gap-2 px-4">{plan.days.map((d) => <Chip key={d.date} on={d.date === day.date} onClick={() => setDi(d.date)}>{d.date === today ? 'Today' : fmtDate(d.date, { weekday: 'short', day: 'numeric' })}</Chip>)}</div>
      <Card className="grid grid-cols-3 gap-3"><Stat label="Calories" value={num(t.macros.kcal)} /><Stat label="Protein" value={num(t.macros.p)} unit="g" /><Stat label="Cost" value={rupees(t.cost)} sub={`${rupees(avg!)} average`} /></Card>
      {day.meals.map((m, i) => { const r = recipeById(m.recipeId); if (!r) return null; const x = resolveMeal(r, m.scale, m.swaps, foods); return <Card key={i} onClick={() => setOpen(i)}><div className="text-sm text-ink2">{slotLabel(m.slot)}</div><div className="mt-0.5 font-semibold">{mealName(r, m.swaps, foods)}{m.scale !== 1 && <span className="font-normal text-ink2"> ({m.scale}×)</span>}</div><div className="mt-1 text-sm text-ink2">{macroLine(x.macros)}, {rupees(x.cost)}, {r.minutes} min</div></Card> })}
      {open !== null && day.meals[open] && <MealSheet meal={day.meals[open]} date={day.date} onClose={() => setOpen(null)} onChange={(m) => change(open, m)} />}</>}
  </Screen>
}

export function GroceryPage() {
  const { foods, today } = useData(), plan = useMealPlan(), key = `grocery:${plan?.id}`, checks = (useLiveQuery(async () => ((await db.kv.get(key))?.value as string[]) ?? [], [key]) ?? []), [scope, setScope] = useState<'left' | 'all'>('left')
  const items = useMemo(() => (plan ? groceryList(plan, foods, scope === 'left' ? today : undefined) : []), [plan, foods, scope, today])
  if (plan === undefined) return null
  if (!plan) return <Screen title="Grocery list" backTo="/nutrition"><Empty title="Make a meal plan first" text="Your shopping list is built from the meals in your plan." action={<Btn variant="primary" onClick={() => go('/nutrition/plan')}>Go to meal plan</Btn>} /></Screen>
  const toBuy = items.filter((i) => !checks.includes(i.food.id)), cats = [...new Set(items.map((i) => i.food.cat))], toggle = (id: string) => void db.kv.put({ key, value: checks.includes(id) ? checks.filter((x) => x !== id) : [...checks, id] })
  const amt = (g: number) => (g >= 1000 ? `${round(g / 1000, 2)} kg` : `${g} g`), text = toBuy.map((i) => `${i.food.name}: ${amt(i.buy)}`).join('\n')
  const share = async () => { try { if (navigator.share) await navigator.share({ title: 'Grocery list', text }); else { await navigator.clipboard.writeText(text); toast('List copied') } } catch (e) { if ((e as Error).name !== 'AbortError') toast('Sharing is not available here') } }
  return <Screen title="Grocery list" sub={`${plural(toBuy.length, 'item')} to buy`} backTo="/nutrition" right={<IconBtn icon={Share2} label="Share list" disabled={!toBuy.length} onClick={share} />}>
    {items.length > 0 && <Card className="grid grid-cols-2 gap-4"><Stat label="To buy now" value={rupees(groceryCost(toBuy))} sub="In whole packs" /><Stat label="Used by this plan" value={rupees(groceryUsed(items))} sub="The rest carries over" /></Card>}
    <Seg label="Days" value={scope} onChange={setScope} options={[{ id: 'left', label: 'From today' }, { id: 'all', label: 'Whole plan' }]} />
    {!items.length && <Empty title="Nothing to buy" text="This plan has ended or needs no ingredients." action={<Btn onClick={() => go('/nutrition/plan')}>Open meal plan</Btn>} />}
    {cats.map((c) => <Card key={c} className="py-3"><h2 className="font-semibold">{c}</h2><List>{items.filter((i) => i.food.cat === c).map((i) => { const on = checks.includes(i.food.id); return <button key={i.food.id} role="checkbox" aria-checked={on} onClick={() => toggle(i.food.id)} className="flex min-h-14 w-full items-center gap-3 py-2 text-left"><span className={cx('grid size-6 shrink-0 place-items-center rounded-md', on ? 'bg-accent text-on-accent' : 'border-2 border-ink3')}>{on && <Check size={16} aria-hidden />}</span><span className={cx('min-w-0 flex-1', on && 'text-ink3 line-through')}><span className="font-medium">{i.food.name}</span><span className="block text-sm text-ink2">Need {amt(i.need)}{i.perishable ? ', buy fresh every 2-3 days' : ''}</span></span><span className="text-right"><span className="num text-lg">{amt(i.buy)}</span>{i.cost !== null && <span className="block text-sm text-ink2">{rupees(i.cost)}</span>}</span></button> })}</List></Card>)}
    {items.length > 0 && <p className="px-1 text-sm text-ink3">Tick what you already have. Amounts are rounded up to common pack sizes, so leftovers carry into next week. Prices are estimates: edit any food to match your shop.</p>}
  </Screen>
}

export function IdeasPage() {
  const { profile, foods, foodLogs, today, calc } = useData(), [slot, setSlot] = useState<Slot>(slotNow(new Date().getHours())), [open, setOpen] = useState<PlannedMeal | null>(null)
  const t = totals(foodLogs.filter((l) => l.date === today)), k = calc.targets.kcal - t.kcal, p = calc.targets.protein - t.p, order = SLOTS.map((s) => s.id), rest = Math.max(1, slotsFor(profile.mealsPerDay).filter((s) => order.indexOf(s) >= order.indexOf(slot)).length)
  const list = alternatives(slot, { kcal: Math.min(1000, Math.max(200, k / rest)), p: Math.min(50, Math.max(5, p / rest)), cost: profile.monthlyBudget / 30 / profile.mealsPerDay }, profile, foods, [], 12)
  return <Screen title="What to eat" sub={k > 0 ? `${num(k)} kcal and ${num(Math.max(0, p))} g protein left today` : 'You have reached your calories today'} backTo="/nutrition">
    <div className="scroll-x -mx-4 flex gap-2 px-4">{SLOTS.map((s) => <Chip key={s.id} on={slot === s.id} onClick={() => setSlot(s.id)}>{s.label}</Chip>)}</div>
    {!list.length && <Empty title="No recipe fits" text="Your diet, allergies and kitchen settings rule out every recipe for this meal." action={<Btn onClick={() => go('/profile/food')}>Change food settings</Btn>} />}
    {list.map((o) => <Card key={o.recipe.id} onClick={() => setOpen({ slot, recipeId: o.recipe.id, scale: o.scale, swaps: o.swaps })}><div className="font-semibold">{mealName(o.recipe, o.swaps, foods)}{o.scale !== 1 && <span className="font-normal text-ink2"> ({o.scale}×)</span>}</div><div className="mt-1 text-sm text-ink2">{macroLine(o.m)}, {rupees(o.cost)}, {o.recipe.minutes} min</div></Card>)}
    {open && <MealSheet meal={open} date={today} onClose={() => setOpen(null)} />}</Screen>
}

const BUFFERS = [0, 100, 200, 300, 500]
/** Extra calories on top of the goal, with a suggestion from what the logs show. */
function BufferCard() {
  const { profile, calc, foodLogs, today } = useData(), b = calc.buffer, tip = suggestBuffer(foodLogs, calc, today, profile.bufferSince)
  const set = (n: number) => void db.profile.update('me', { kcalBuffer: n, bufferSince: today, updatedAt: Date.now() })
  return <Card><H2 right={b > 0 && <span className="num text-lg">+{num(b)} kcal</span>}>Safety buffer</H2>
    {calc.noBuffer ? <p className="text-sm text-ink2">{calc.noBuffer === 'manual' ? 'Not used while you set calories yourself below. Clear that field to use a buffer.' : 'Not used while losing weight, because it would cancel your deficit.'}</p> : <>
      <p className="mb-3 text-sm text-ink2">Extra calories added to the target you see, so you {calc.mode === 'gain' ? 'stay in surplus' : 'still reach your goal'} even when you miss a bit. Reviews only judge you against the goal.</p>
      <div className="mb-3 flex flex-wrap gap-2">{BUFFERS.map((n) => <Chip key={n} on={b === n} onClick={() => set(n)}>{n ? `+${n}` : 'None'}</Chip>)}</div>
      <Stepper label="Safety buffer in kcal" dp={0} step={50} min={0} max={MAX_BUFFER} value={b} onChange={set} />
      <p className="mt-3 text-sm">Goal {num(calc.goalKcal)}{b > 0 && <> + buffer {num(b)}</>} = <b className="font-semibold">{num(calc.targets.kcal)} kcal shown</b></p>
      {tip && <div className="mt-3 rounded-xl bg-raised p-3 text-sm"><p>{tip.shortfall < 50 ? `You usually reach the full target (${tip.days} full days logged), so you may not need ${tip.kcal ? 'this much' : 'a'} buffer.` : `You usually finish about ${num(tip.shortfall)} kcal under your target (${tip.days} full days logged).`}</p><Btn size="sm" className="mt-2 bg-surface" onClick={() => set(tip.kcal)}>{tip.kcal ? `Use a ${num(tip.kcal)} kcal buffer` : 'Remove the buffer'}</Btn></div>}</>}
  </Card>
}
function PaceCard() {
  const { profile, calc, weight } = useData(), { mode } = calc, up = (p: Partial<Profile>) => void db.profile.update('me', { ...p, updatedAt: Date.now() }), set = profile.weeklyPace, own = profile.proteinPerKg
  const [lo, hi] = paceRange(weight, mode === 'lose' ? 'lose' : 'gain'), auto = Math.abs(calc.autoPace)
  return <Card><H2>Pace and protein</H2><div className="flex flex-col gap-5">
    {mode === 'maintain' ? <p className="text-sm text-ink2">You are at your target weight, so there is no weekly pace to set.</p> : <Group label={`${mode === 'gain' ? 'Gain' : 'Lose'} each week (kg)`} hint={set ? `Limited to ${lo}-${hi} kg a week at your weight.` : `Calculated from your weight and experience: ${auto} kg.`}><AutoOr auto={!set} onAuto={() => up({ weeklyPace: undefined })} onOwn={() => up({ weeklyPace: clamp(round(auto * 20) / 20, lo, hi) })}><Stepper label="Weekly pace in kg" step={0.05} min={lo} max={hi} value={clamp(set ?? lo, lo, hi)} onChange={(n) => up({ weeklyPace: n })} /></AutoOr></Group>}
    <Group label="Protein (g per kg of body weight)" hint={profile.overrides.protein ? 'You set protein in grams below, and that wins.' : own ? '1.6 to 2.2 is the range that supports muscle best.' : `Calculated: ${calc.autoPerKg} g per kg.`}><AutoOr auto={!own} onAuto={() => up({ proteinPerKg: undefined })} onOwn={() => up({ proteinPerKg: calc.autoPerKg })}><Stepper label="Protein per kg" step={0.1} min={PROTEIN_RANGE[0]} max={PROTEIN_RANGE[1]} value={calc.perKg} onChange={(n) => up({ proteinPerKg: n })} /></AutoOr></Group></div></Card>
}

export function TargetsPage() {
  const { profile, calc, body, today } = useData(), T = calc.targets, tr = reviewTrend(body, today, calc.weeklyKg), o = profile.overrides, custom = Object.keys(o).length > 0
  const set = (k: keyof Targets, n: number | null) => { if (k === 'kcal' && n && n < 800) return; const x = { ...o }; if (n && n > 0) x[k] = n; else delete x[k]; void db.profile.update('me', { overrides: x, updatedAt: Date.now() }) }
  const adjust = (n: number) => { const was = profile.kcalAdjust; void db.profile.update('me', { kcalAdjust: n }); toast(n ? `Target adjusted by ${n > 0 ? '+' : ''}${n} kcal` : 'Adjustment removed', () => void db.profile.update('me', { kcalAdjust: was })) }
  return <Screen title="Nutrition targets" sub="Recalculated as your weight and logs change" backTo="/nutrition">
    <Card className="grid grid-cols-2 gap-4"><Stat label="Maintenance (est.)" value={num(calc.maintenance)} unit="kcal" sub={calc.measured ? 'Blended with your logs' : 'From the formula'} /><Stat label={calc.surplus >= 0 ? 'Surplus' : 'Deficit'} value={`${calc.surplus > 0 ? '+' : ''}${calc.surplus}`} unit="kcal" sub={profile.kcalAdjust ? `${profile.kcalAdjust > 0 ? '+' : ''}${profile.kcalAdjust} adjusted` : undefined} /><Stat label="Daily target" value={num(T.kcal)} unit="kcal" sub={calc.buffer ? `Goal ${num(calc.goalKcal)} + ${num(calc.buffer)} buffer` : undefined} /><Stat label="Planned change" value={`${calc.weeklyKg > 0 ? '+' : ''}${calc.weeklyKg}`} unit="kg a week" /></Card>
    {calc.warnings.map((w) => <p key={w} className="rounded-xl bg-accent-soft p-3 text-sm">{w}</p>)}
    <Card><H2>Weight review</H2><p className="text-ink2">{tr.text}</p>{(tr.kcalChange !== 0 || profile.kcalAdjust !== 0) && <div className="mt-3 flex flex-wrap gap-2">{tr.kcalChange < 0 && calc.buffer > 0 ? <Btn size="sm" variant="primary" onClick={() => { const n = Math.max(0, calc.buffer + tr.kcalChange), was = { kcalBuffer: profile.kcalBuffer, bufferSince: profile.bufferSince }; void db.profile.update('me', { kcalBuffer: n, bufferSince: today }); toast(n ? `Buffer lowered to ${n} kcal` : 'Buffer removed', () => void db.profile.update('me', was)) }}>Lower my buffer by {Math.min(calc.buffer, -tr.kcalChange)} kcal</Btn> : tr.kcalChange !== 0 && !o.kcal && <Btn size="sm" variant="primary" onClick={() => adjust(profile.kcalAdjust + tr.kcalChange)}>{tr.kcalChange > 0 ? 'Add' : 'Remove'} {Math.abs(tr.kcalChange)} kcal a day</Btn>}{profile.kcalAdjust !== 0 && <Btn size="sm" onClick={() => adjust(0)}>Remove adjustment</Btn>}</div>}{tr.kcalChange !== 0 && o.kcal && <p className="mt-2 text-sm text-ink3">You set calories yourself below, so change them there.</p>}</Card>
    <BufferCard /><PaceCard />
    <Card><H2 right={custom && <Btn size="sm" variant="ghost" onClick={() => { void db.profile.update('me', { overrides: {} }); toast('Back to calculated targets', () => void db.profile.update('me', { overrides: o })) }}>Use calculated</Btn>}>Set your own</H2><p className="mb-4 text-sm text-ink2">Leave a field empty to use the calculated value.</p>
      <div className="grid grid-cols-2 gap-4">{([['kcal', 'Calories (kcal)'], ['protein', 'Protein (g)'], ['carbs', 'Carbs (g)'], ['fat', 'Fat (g)'], ['fibre', 'Fibre (g)'], ['water', 'Water (ml)']] as const).map(([k, l]) => <label key={k} className="block"><span className="mb-1.5 block text-sm font-medium text-ink2">{l}</span><NumInput dp={0} max={20000} value={o[k]} placeholder={String(calc.auto[k])} onChange={(n) => set(k, n)} /></label>)}</div>
      {o.kcal && o.kcal < calc.bmr ? <p className="mt-3 text-sm text-warn">That is below your estimated resting burn of {num(calc.bmr)} kcal.</p> : null}</Card>
    <Card><H2>How this is calculated</H2><ul className="flex list-disc flex-col gap-2 pl-4 text-sm text-ink2">{calc.assumptions.map((a) => <li key={a}>{a}</li>)}</ul></Card>
  </Screen>
}

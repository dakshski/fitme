import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { db } from '../db/db'
import type { Allergen, Food, FoodLog, Macros, SavedMeal, SavedMealItem, Slot } from '../db/types'
import { FOOD_CATS, FOODS, SOURCE_LABEL } from '../data/foods'
import { slotLabel } from '../data/recipes'
import { scaleMacros, totals } from '../engine/nutrition'
import { useData } from '../store'
import { addDays, num, plural, relDay, round, rupees, sum, uid } from '../util'
import { Btn, Chip, Chips, cx, Field, Group, IconBtn, inputCls, List, NumInput, Row, Seg, Sheet, Stepper, toast } from '../ui/kit'

export const macroLine = (m: Macros) => `${num(m.kcal)} kcal, ${num(m.p)} g protein`
export const itemOf = (f: Food, grams: number, label: string): SavedMealItem => ({ name: f.name, foodId: f.id, recipeId: null, grams: round(grams, 1), label, cost: f.price === null ? null : round((f.price * grams) / 100, 1), ...scaleMacros(f, grams / 100) })
export const logItems = async (items: SavedMealItem[], date: string, slot: Slot) => {
  const rows: FoodLog[] = items.map((i, n) => ({ ...i, id: uid(), date, slot, at: Date.now() + n }))
  await db.foodLogs.bulkAdd(rows); toast(rows.length === 1 ? `${rows[0].name} added` : `${rows.length} foods added`, () => void db.foodLogs.bulkDelete(rows.map((r) => r.id)))
}
const Source = ({ f }: { f: Food }) => <span title={SOURCE_LABEL[f.source].long} className={cx('rounded px-1.5 py-0.5 text-xs font-medium', f.source === 'usda' ? 'bg-accent-soft text-accent-text' : 'bg-raised text-ink2')}>{SOURCE_LABEL[f.source].short}</span>

export function PortionSheet({ food, initial, onClose, onSave, action }: { food: Food; initial?: number; onClose: () => void; onSave: (i: SavedMealItem) => void; action: string }) {
  const exact = initial ? food.servings.findIndex((s) => Math.abs(initial / s.g - Math.round((initial / s.g) * 4) / 4) < 0.01) : 0
  const [si, setSi] = useState(exact), [qty, setQty] = useState(initial && exact >= 0 ? initial / food.servings[exact].g : 1), [g, setG] = useState(initial ?? 100), [edit, setEdit] = useState(false)
  const s = food.servings[si], grams = s ? s.g * qty : g, m = scaleMacros(food, grams / 100), liquid = food.cat === 'Drinks' || food.id.startsWith('milk_') || food.id === 'soy_milk'
  return <Sheet title={food.name} onClose={onClose} footer={<Btn full size="lg" variant="primary" disabled={grams <= 0} onClick={() => onSave(itemOf(food, grams, s ? (qty === 1 ? s.label : `${round(qty, 2)} × ${s.label}`) : `${round(g)} g`))}>{action}</Btn>}><div className="flex flex-col gap-5">
    <div className="flex items-end justify-between"><div><span className="num text-4xl">{num(m.kcal)}</span><span className="ml-1 text-ink2">kcal</span></div><span className="text-ink2">{num(grams)} {liquid ? 'ml' : 'g'}{food.price ? `, about ${rupees((food.price * grams) / 100)}` : ''}</span></div>
    <div className="grid grid-cols-4 gap-2 text-center text-sm">{([['Protein', m.p], ['Carbs', m.c], ['Fat', m.f], ['Fibre', m.fi]] as const).map(([l, v]) => <div key={l} className="rounded-xl bg-raised py-2"><div className="num text-lg">{round(v, 1)} g</div><div className="text-ink2">{l}</div></div>)}</div>
    <Group label="Serving"><div className="flex flex-wrap gap-2">{food.servings.map((x, i) => <Chip key={x.label} on={i === si} onClick={() => { setSi(i); setQty(1) }}>{x.label}{!x.label.includes(String(x.g)) && <span className="font-normal opacity-75"> ({x.g} {liquid ? 'ml' : 'g'})</span>}</Chip>)}<Chip on={si < 0} onClick={() => { setG(round(grams)); setSi(-1) }}>Grams</Chip></div></Group>
    {s ? <Group label="How many"><Stepper label="Servings" value={qty} step={0.5} min={0.25} max={30} onChange={setQty} /></Group> : <Group label="Grams"><Stepper label="Grams" value={g} step={10} min={1} max={3000} dp={0} onChange={setG} /></Group>}
    <div className="flex items-center gap-2 text-sm text-ink2"><Source f={food} /><span className="flex-1">{SOURCE_LABEL[food.source].long}.</span><Btn size="sm" variant="ghost" icon={Pencil} onClick={() => setEdit(true)}>Edit food</Btn></div>
    {edit && <FoodForm base={food} onClose={() => setEdit(false)} onSaved={() => { setEdit(false); onClose() }} />}</div></Sheet>
}

export function FoodForm({ base, name = '', onClose, onSaved }: { base?: Food; name?: string; onClose: () => void; onSaved: (f: Food) => void }) {
  const [f, setF] = useState<Partial<Food> & { name: string }>(base ?? { name, cat: 'Extras', diet: 'veg', allergens: [], price: null }), [sl, setSl] = useState(base?.servings[0]?.label ?? '1 serving'), [sg, setSg] = useState<number | null>(base?.servings[0]?.g ?? 100), [err, setErr] = useState('')
  const set = (p: Partial<Food>) => { setErr(''); setF((x) => ({ ...x, ...p })) }, builtIn = base && FOODS.find((x) => x.id === base.id)
  const save = async () => {
    if (!f.name.trim()) return setErr('Give the food a name')
    if (f.kcal == null || f.p == null) return setErr('Enter at least calories and protein per 100 g')
    const mac = (f.p ?? 0) + (f.c ?? 0) + (f.f ?? 0); if (mac > 105) return setErr('Protein, carbs and fat add up to more than 100 g. Enter values per 100 g')
    if (f.kcal > 900) return setErr('Nothing has more than 900 kcal per 100 g. Check the value')
    const changed = !builtIn || (['kcal', 'p', 'c', 'f', 'fi'] as const).some((k) => round(builtIn[k], 2) !== round(f[k] ?? 0, 2))
    const out: Food = { alt: base?.alt, packG: base?.packG, fdcId: changed ? undefined : base?.fdcId, id: base?.id ?? `f_${uid()}`, name: f.name.trim(), cat: f.cat ?? 'Extras', source: changed ? 'custom' : base!.source, kcal: f.kcal, p: f.p, c: f.c ?? 0, f: f.f ?? 0, fi: f.fi ?? 0, price: f.price ?? null, diet: f.diet ?? 'veg', allergens: f.allergens ?? [], custom: base ? base.custom : true,
      servings: [{ label: sl.trim() || '1 serving', g: sg || 100 }, ...(base ? base.servings.slice(1) : sg === 100 ? [] : [{ label: '100 g', g: 100 }])] }
    await db.foods.put(out); toast(base ? 'Food updated' : 'Food created'); onSaved(out)
  }
  return <Sheet title={base ? 'Edit food' : 'New food'} onClose={onClose} footer={<>{err && <p role="alert" className="mb-2 text-sm text-bad">{err}</p>}<Btn full variant="primary" onClick={save}>Save food</Btn></>}><div className="flex flex-col gap-5">
    <Field label="Name"><input className={inputCls} value={f.name} maxLength={60} onChange={(e) => set({ name: e.target.value })} /></Field>
    <Group label="Per 100 g or 100 ml"><div className="grid grid-cols-2 gap-3">{([['kcal', 'Calories'], ['p', 'Protein (g)'], ['c', 'Carbs (g)'], ['f', 'Fat (g)'], ['fi', 'Fibre (g)']] as const).map(([k, l]) => <Field key={k} label={l}><NumInput dp={1} max={k === 'kcal' ? 2000 : 100} value={f[k]} onChange={(n) => set({ [k]: n ?? undefined })} /></Field>)}<Field label="Price (₹ per 100 g)"><NumInput value={f.price} onChange={(price) => set({ price })} placeholder="optional" /></Field></div></Group>
    <div className="grid grid-cols-2 gap-3"><Field label="Usual serving"><input className={inputCls} value={sl} onChange={(e) => setSl(e.target.value)} /></Field><Field label="Serving weight (g)"><NumInput dp={0} value={sg} max={3000} onChange={setSg} /></Field></div>
    <Field label="Category"><select className={inputCls} value={f.cat} onChange={(e) => set({ cat: e.target.value })}>{FOOD_CATS.map((c) => <option key={c}>{c}</option>)}</select></Field>
    <Group label="Type"><Seg label="Type" value={f.diet ?? 'veg'} onChange={(diet) => set({ diet })} options={[{ id: 'vegan', label: 'Vegan' }, { id: 'veg', label: 'Veg' }, { id: 'egg', label: 'Egg' }, { id: 'meat', label: 'Meat' }]} /></Group>
    <Group label="Contains"><Chips<Allergen> value={f.allergens ?? []} onChange={(allergens) => set({ allergens })} options={[{ id: 'milk', label: 'Milk' }, { id: 'peanut', label: 'Peanut' }, { id: 'tree_nut', label: 'Tree nuts' }, { id: 'gluten', label: 'Gluten' }, { id: 'soy', label: 'Soy' }, { id: 'egg', label: 'Egg' }, { id: 'fish', label: 'Fish' }, { id: 'sesame', label: 'Sesame' }]} /></Group>
    {base && <Btn variant="ghost" icon={Trash2} onClick={async () => { if (base.custom) await db.foods.delete(base.id); else if (await db.foods.get(base.id)) await db.foods.delete(base.id); else { toast('Built-in foods can be edited but not deleted'); return } toast(base.custom ? 'Food deleted' : 'Original values restored', () => void db.foods.put(base)); onSaved(base) }}>{base.custom ? 'Delete food' : 'Restore original values'}</Btn>}
  </div></Sheet>
}

function useFoodSearch() {
  const { foods, foodLogs } = useData(), [q, setQ] = useState('')
  const uses = useMemo(() => { const m = new Map<string, number>(); for (const l of foodLogs) if (l.foodId) m.set(l.foodId, (m.get(l.foodId) ?? 0) + 1); return m }, [foodLogs])
  const words = q.toLowerCase().split(/\s+/).filter(Boolean), rank = (f: Food) => (f.name.toLowerCase().startsWith(words[0] ?? '') ? 0 : 1)
  const list = [...foods.values()].filter((f) => !f.hidden && words.every((w) => `${f.name} ${f.alt ?? ''} ${f.cat}`.toLowerCase().includes(w))).sort((a, b) => (uses.get(b.id) ?? 0) - (uses.get(a.id) ?? 0) || (words.length ? rank(a) - rank(b) : 0) || a.name.localeCompare(b.name))
  const box = <div className="relative"><Search size={18} className="absolute top-3.5 left-3 text-ink3" aria-hidden /><input className={`${inputCls} pl-10`} type="search" placeholder="Search dal, paneer, banana" aria-label="Search food" value={q} onChange={(e) => setQ(e.target.value)} /></div>
  return { q, list, box }
}
const FoodRow = ({ f, onClick }: { f: Food; onClick: () => void }) => { const s = f.servings[0], m = scaleMacros(f, s.g / 100); return <Row title={f.name} sub={<>{s.label}: {macroLine(m)}{f.price ? `, ${rupees((f.price * s.g) / 100)}` : ''}</>} right={<Source f={f} />} onClick={onClick} /> }

export function AddFood({ date, slot, onClose }: { date: string; slot: Slot; onClose: () => void }) {
  const { today, foodLogs } = useData(), s = useFoodSearch(), [tab, setTab] = useState<'search' | 'saved' | 'copy'>('search'), [food, setFood] = useState<Food | null>(null), [create, setCreate] = useState(false), [build, setBuild] = useState<SavedMeal | null>(null)
  const saved = useLiveQuery(() => db.savedMeals.orderBy('createdAt').reverse().toArray()) ?? []
  const past = useMemo(() => { const m = new Map<string, FoodLog[]>(); for (const l of foodLogs) if (l.date < date && l.date >= addDays(date, -21)) { const k = `${l.date}|${l.slot}`; m.set(k, [...(m.get(k) ?? []), l]) } return [...m].sort((a, b) => b[0].localeCompare(a[0])).sort((a, b) => Number(b[0].endsWith(`|${slot}`)) - Number(a[0].endsWith(`|${slot}`))).slice(0, 20) }, [foodLogs, date, slot])
  return <Sheet title={`Add to ${slotLabel(slot).toLowerCase()}`} onClose={onClose}><div className="flex flex-col gap-3">
    <Seg label="Source" value={tab} onChange={setTab} options={[{ id: 'search', label: 'Search' }, { id: 'saved', label: 'My meals' }, { id: 'copy', label: 'Copy previous' }]} />
    {tab === 'search' && <>{s.box}<List>{s.list.slice(0, 40).map((f) => <FoodRow key={f.id} f={f} onClick={() => setFood(f)} />)}</List>{!s.list.length && <p className="py-4 text-center text-ink2">No food matches. Create it below.</p>}<Btn icon={Plus} onClick={() => setCreate(true)}>Create a food</Btn></>}
    {tab === 'saved' && <>{!saved.length && <p className="py-4 text-center text-ink2">Save meals you eat often and log them in one tap.</p>}<List>{saved.map((m) => <div key={m.id} className="flex items-center"><Row title={m.name} sub={`${plural(m.items.length, 'food')}, ${macroLine(totals(m.items))}`} right={<Plus size={20} className="text-accent-text" />} onClick={() => { void logItems(m.items, date, slot); onClose() }} /><IconBtn icon={Pencil} label={`Edit ${m.name}`} onClick={() => setBuild(m)} /></div>)}</List><Btn icon={Plus} onClick={() => setBuild({ id: uid(), name: '', items: [], createdAt: Date.now() })}>Create a meal</Btn></>}
    {tab === 'copy' && <>{!past.length && <p className="py-4 text-center text-ink2">Meals from the last three weeks appear here.</p>}<List>{past.map(([k, l]) => <Row key={k} title={`${slotLabel(l[0].slot)}, ${relDay(l[0].date, today).toLowerCase()}`} sub={`${l.map((x) => x.name).join(', ')}. ${macroLine(totals(l))}`} right={<Plus size={20} className="shrink-0 text-accent-text" />} onClick={() => { void logItems(l.map(({ name, foodId, recipeId, grams, label, cost, kcal, p, c, f, fi }) => ({ name, foodId, recipeId, grams, label, cost, kcal, p, c, f, fi })), date, slot); onClose() }} />)}</List></>}
  </div>
    {food && <PortionSheet food={food} action={`Add to ${slotLabel(slot).toLowerCase()}`} onClose={() => setFood(null)} onSave={(i) => { void logItems([i], date, slot); setFood(null); onClose() }} />}
    {create && <FoodForm name={s.q} onClose={() => setCreate(false)} onSaved={(f) => { setCreate(false); setFood(f) }} />}
    {build && <MealBuilder meal={build} onClose={() => setBuild(null)} />}</Sheet>
}

export function MealBuilder({ meal, onClose }: { meal: SavedMeal; onClose: () => void }) {
  const { foods } = useData(), [m, setM] = useState(meal), [pick, setPick] = useState(false), [food, setFood] = useState<{ f: Food; i?: number } | null>(null), s = useFoodSearch(), t = totals(m.items)
  const save = async () => { if (!m.name.trim()) { toast('Give the meal a name'); return } if (!m.items.length) { toast('Add at least one food'); return } await db.savedMeals.put({ ...m, name: m.name.trim() }); toast('Meal saved'); onClose() }
  return <Sheet title={meal.name ? 'Edit meal' : 'New meal'} onClose={onClose} footer={<Btn full variant="primary" onClick={save}>Save meal</Btn>}><div className="flex flex-col gap-4">
    <Field label="Name"><input className={inputCls} value={m.name} maxLength={50} placeholder="Usual breakfast" onChange={(e) => setM({ ...m, name: e.target.value })} /></Field>
    <List>{m.items.map((i, n) => { const f = i.foodId ? foods.get(i.foodId) : undefined; return <div key={n} className="flex items-center"><Row title={i.name} sub={`${i.label}, ${macroLine(i)}`} onClick={f ? () => setFood({ f, i: n }) : undefined} right={<span />} /><IconBtn icon={Trash2} label={`Remove ${i.name}`} onClick={() => setM({ ...m, items: m.items.filter((_, x) => x !== n) })} /></div> })}</List>
    {m.items.length > 0 && <p className="text-ink2">Total {macroLine(t)}, about {rupees(sum(m.items.map((i) => i.cost ?? 0)))}</p>}<Btn icon={Plus} onClick={() => setPick(true)}>Add food</Btn>
    {meal.name && <Btn variant="ghost" icon={Trash2} onClick={async () => { await db.savedMeals.delete(meal.id); onClose(); toast('Meal deleted', () => void db.savedMeals.put(meal)) }}>Delete meal</Btn>}</div>
    {pick && <Sheet title="Add food" onClose={() => setPick(false)}>{s.box}<List>{s.list.slice(0, 40).map((f) => <FoodRow key={f.id} f={f} onClick={() => setFood({ f })} />)}</List></Sheet>}
    {food && <PortionSheet food={food.f} initial={food.i !== undefined ? m.items[food.i].grams : undefined} action={food.i !== undefined ? 'Update' : 'Add to meal'} onClose={() => setFood(null)} onSave={(i) => { setM({ ...m, items: food.i !== undefined ? m.items.map((x, n) => (n === food.i ? i : x)) : [...m.items, i] }); setFood(null); setPick(false) }} />}</Sheet>
}

export function EditLog({ log, onClose }: { log: FoodLog; onClose: () => void }) {
  const { foods } = useData(), f = log.foodId ? foods.get(log.foodId) : undefined, [k, setK] = useState(1)
  const del = async () => { await db.foodLogs.delete(log.id); onClose(); toast(`${log.name} removed`, () => void db.foodLogs.put(log)) }
  const save = async (p: Partial<FoodLog>) => { await db.foodLogs.update(log.id, p); toast('Updated'); onClose() }
  const m = scaleMacros(log, k)
  return <Sheet title={log.name} onClose={onClose} footer={<div className="flex gap-3"><Btn full icon={Trash2} onClick={del}>Remove</Btn><Btn full variant="primary" onClick={() => (k === 1 ? onClose() : save({ ...m, grams: round(log.grams * k, 1), cost: log.cost === null ? null : round(log.cost * k, 1), label: `${num(log.grams * k)} g` }))}>Save</Btn></div>}><div className="flex flex-col gap-5">
    <p className="text-ink2">{log.label}. {macroLine(m)}, {num(m.c)} g carbs, {num(m.f)} g fat</p><Group label="Amount compared with what you logged"><Stepper label="Portion multiplier" value={k} step={0.25} min={0.25} max={5} onChange={setK} /></Group>
    <Field label="Meal"><select className={inputCls} value={log.slot} onChange={(e) => void save({ slot: e.target.value as Slot })}>{(['breakfast', 'midmorning', 'lunch', 'preworkout', 'postworkout', 'dinner', 'bedtime'] as Slot[]).map((s) => <option key={s} value={s}>{slotLabel(s)}</option>)}</select></Field>
    {f && <p className="text-sm text-ink3">Source: {SOURCE_LABEL[f.source].long}.</p>}</div></Sheet>
}

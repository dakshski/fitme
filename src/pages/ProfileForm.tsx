import { useState } from 'react'
import type { Allergen, Facility, Profile } from '../db/types'
import { EQUIPMENT } from '../data/exercises'
import { Chips, Field, Group, NumInput, Seg, Stepper, inputCls } from '../ui/kit'
import { rupees } from '../util'

export type Draft = Omit<Profile, 'weightKg' | 'heightCm' | 'age' | 'targetWeightKg' | 'startWeightKg'> & { age: number | null; heightCm: number | null; weightKg: number | null; targetWeightKg: number | null; startWeightKg: number | null }
export const emptyDraft = (): Draft => ({
  id: 'me', name: '', age: null, gender: 'male', heightCm: null, weightKg: null, startWeightKg: null, targetWeightKg: null, physique: 'balanced', experience: 'beginner', trainingDays: 4, activity: 'light',
  diet: 'vegetarian', allergies: [], dislikes: [], monthlyBudget: 4500, facilities: ['stove'], equipment: ['barbell', 'dumbbell', 'bench', 'machine', 'cable', 'pullup_bar', 'ez_bar'],
  sleepHours: 7, steps: 6000, prepMinutes: 25, mealsPerDay: 5, overrides: {}, kcalAdjust: 0, createdAt: Date.now(), updatedAt: Date.now(),
})
const range = (v: number | null, lo: number, hi: number, unit: string): string | false => (v === null ? `Enter a value` : v < lo || v > hi ? `Enter ${lo} to ${hi} ${unit}` : false)
export const problems = (d: Draft) => ({ age: range(d.age, 13, 90, 'years'), heightCm: range(d.heightCm, 120, 230, 'cm'), weightKg: range(d.weightKg, 30, 250, 'kg'), targetWeightKg: range(d.targetWeightKg, 30, 250, 'kg') })

const FAC: { id: Facility; label: string }[] = [{ id: 'mess', label: 'Hostel mess or tiffin' }, { id: 'kettle', label: 'Electric kettle' }, { id: 'stove', label: 'Stove or induction' }, { id: 'cooker', label: 'Pressure cooker' }, { id: 'fridge', label: 'Fridge' }, { id: 'mixer', label: 'Mixer' }, { id: 'microwave', label: 'Microwave' }]
const ALG: { id: Allergen; label: string }[] = [{ id: 'milk', label: 'Milk' }, { id: 'peanut', label: 'Peanut' }, { id: 'tree_nut', label: 'Tree nuts' }, { id: 'gluten', label: 'Gluten' }, { id: 'soy', label: 'Soy' }, { id: 'egg', label: 'Egg' }, { id: 'fish', label: 'Fish' }, { id: 'sesame', label: 'Sesame' }]
type P = { d: Draft; set: (p: Partial<Draft>) => void; show?: boolean }

export function BasicsForm({ d, set, show, first }: P & { first?: boolean }) {
  const e = problems(d)
  return <div className="flex flex-col gap-5">
    <Field label="Name (optional)"><input className={inputCls} value={d.name} maxLength={40} autoComplete="given-name" onChange={(x) => set({ name: x.target.value })} /></Field>
    <Group label="Gender" hint="Used only in the calorie formula."><Seg label="Gender" value={d.gender} onChange={(gender) => set({ gender })} options={[{ id: 'male', label: 'Male' }, { id: 'female', label: 'Female' }, { id: 'other', label: 'Other' }]} /></Group>
    <div className="grid grid-cols-2 gap-4">
      <Field label="Age" error={show && e.age}><NumInput dp={0} max={120} value={d.age} onChange={(age) => set({ age })} placeholder="years" /></Field>
      <Field label="Height" error={show && e.heightCm}><NumInput dp={1} max={300} value={d.heightCm} onChange={(heightCm) => set({ heightCm })} placeholder="cm" /></Field>
      {first && <Field label="Current weight" error={show && e.weightKg}><NumInput dp={1} max={400} value={d.weightKg} onChange={(weightKg) => set({ weightKg, startWeightKg: weightKg })} placeholder="kg" /></Field>}
      <Field label="Target weight" error={show && e.targetWeightKg}><NumInput dp={1} max={400} value={d.targetWeightKg} onChange={(targetWeightKg) => set({ targetWeightKg })} placeholder="kg" /></Field>
      {!first && <Field label="Starting weight"><NumInput dp={1} max={400} value={d.startWeightKg} onChange={(n) => n && set({ startWeightKg: n })} /></Field>}
    </div>
    <Group label="Target physique"><Seg label="Target physique" value={d.physique} onChange={(physique) => set({ physique })} options={[{ id: 'lean', label: 'Lean' }, { id: 'balanced', label: 'Balanced' }, { id: 'mass', label: 'Bigger' }, { id: 'strength', label: 'Strong' }]} /></Group>
  </div>
}
export function TrainingForm({ d, set }: P) {
  return <div className="flex flex-col gap-5">
    <Group label="Training experience" hint={{ beginner: 'Under a year of regular lifting.', intermediate: 'One to three years. Weights go up month to month.', advanced: 'Over three years. Progress is slow and planned.' }[d.experience]}><Seg label="Training experience" value={d.experience} onChange={(experience) => set({ experience })} options={[{ id: 'beginner', label: 'Beginner' }, { id: 'intermediate', label: 'Intermediate' }, { id: 'advanced', label: 'Advanced' }]} /></Group>
    <Group label="Training days a week"><Seg label="Training days a week" value={d.trainingDays} onChange={(trainingDays) => set({ trainingDays })} options={[2, 3, 4, 5, 6].map((n) => ({ id: n, label: String(n) }))} /></Group>
    <Group label="Equipment you can use" hint="Plans only use what you select. Bodyweight is always included."><Chips value={d.equipment} onChange={(equipment) => set({ equipment })} options={EQUIPMENT.filter((e) => e.id !== 'bodyweight')} /></Group>
  </div>
}
export function LifestyleForm({ d, set }: P) {
  return <div className="flex flex-col gap-5">
    <Group label="Activity outside the gym" hint={{ sedentary: 'Mostly sitting: lectures, desk, commuting.', light: 'Some walking most days.', moderate: 'On your feet much of the day.', very: 'Physical job or sport on top of the gym.' }[d.activity]}><Seg label="Activity" value={d.activity} onChange={(activity) => set({ activity })} options={[{ id: 'sedentary', label: 'Sitting' }, { id: 'light', label: 'Light' }, { id: 'moderate', label: 'Active' }, { id: 'very', label: 'Very active' }]} /></Group>
    <Group label="Usual sleep (hours)"><Stepper label="Sleep hours" value={d.sleepHours} step={0.5} min={3} max={12} onChange={(sleepHours) => set({ sleepHours })} /></Group>
    <Group label="Usual steps a day"><Stepper label="Steps" value={d.steps} step={500} min={0} max={40000} dp={0} onChange={(steps) => set({ steps })} /></Group>
  </div>
}
export function FoodForm({ d, set }: P) {
  const [text, setText] = useState(d.dislikes.join(', '))
  return <div className="flex flex-col gap-5">
    <Group label="Diet"><Seg label="Diet" value={d.diet} onChange={(diet) => set({ diet })} options={[{ id: 'vegetarian', label: 'Veg' }, { id: 'eggetarian', label: 'Veg + egg' }, { id: 'nonveg', label: 'Non-veg' }, { id: 'vegan', label: 'Vegan' }]} /></Group>
    <Group label="Allergies and restrictions" hint="Meal suggestions leave these out completely."><Chips value={d.allergies} onChange={(allergies) => set({ allergies })} options={ALG} /></Group>
    <Field label="Foods you don't eat" hint="Separate with commas, for example: okra, papaya"><input className={inputCls} value={text} onChange={(e) => { setText(e.target.value); set({ dislikes: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) }) }} /></Field>
    <Group label="Monthly food budget (₹)" hint={`About ${rupees(d.monthlyBudget / 30)} a day. Leave out mess fees you already pay.`}><Stepper label="Monthly food budget" value={d.monthlyBudget} step={250} min={500} max={60000} dp={0} onChange={(monthlyBudget) => set({ monthlyBudget })} /></Group>
    <Group label="What can you cook with?" hint="Select nothing if you have no kitchen. You will get no-cook meals."><Chips value={d.facilities.filter((f) => f !== 'none')} onChange={(f) => set({ facilities: f.length ? f : ['none'] })} options={FAC} /></Group>
    <Group label="Longest you'll spend on a meal (minutes)"><Stepper label="Preparation minutes" value={d.prepMinutes} step={5} min={5} max={60} dp={0} onChange={(prepMinutes) => set({ prepMinutes })} /></Group>
    <Group label="Meals a day" hint="Four or five smaller meals make a surplus easier to eat."><Seg label="Meals a day" value={d.mealsPerDay} onChange={(mealsPerDay) => set({ mealsPerDay })} options={[3, 4, 5, 6, 7].map((n) => ({ id: n, label: String(n) }))} /></Group>
  </div>
}

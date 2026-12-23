export type Muscle =
  | 'chest' | 'back' | 'shoulders' | 'biceps' | 'triceps' | 'forearms'
  | 'quads' | 'hamstrings' | 'glutes' | 'calves' | 'abs' | 'neck_traps'

export type Equipment =
  | 'barbell' | 'dumbbell' | 'cable' | 'machine' | 'bodyweight' | 'pullup_bar' | 'bench' | 'ez_bar' | 'band'
  | 'smith' | 'kettlebell' | 'rings' | 'ball' | 'cardio' | 'other'

export interface Exercise {
  id: string
  name: string
  muscle: Muscle
  secondary: Muscle[]
  equipment: Equipment[]
  category: 'compound' | 'isolation'
  level: 'beginner' | 'intermediate' | 'advanced'
  sets: number
  repMin: number
  repMax: number
  steps: string[]
  mistakes: string[]
  /** Share of body weight moved (pull-up 1, push-up 0.64). Undefined for externally loaded lifts. */
  bwFactor?: number
  /** Reps field holds seconds (planks, carries). */
  timed?: boolean
  /** With `timed`: the reps field holds minutes, not seconds (cardio). */
  minutes?: boolean
  /** Missing means strength. Cardio and mobility never count as muscle sets, volume, records of strength or 1RM. */
  kind?: 'cardio' | 'mobility'
  /** Explosive lifts, where a 1RM estimated from reps means nothing. */
  noMax?: boolean
  /** Other names people search for. */
  alt?: string
  link?: string
  custom?: boolean
  hidden?: boolean
}

export interface PlanItem {
  id: string; exerciseId: string; sets: number; repMin: number; repMax: number; restSec: number; rir: number
}
export interface PlanDay { id: string; name: string; items: PlanItem[] }
export interface Plan {
  id: string; name: string; split: string; days: PlanDay[]
  /** Monday first. Day id, or null for rest. */
  schedule: (string | null)[]
  createdAt: number; updatedAt: number; sample?: boolean
}

export interface SetEntry {
  id: string; kg: number; reps: number; rir: number | null; rpe: number | null
  kind: 'work' | 'warmup'; done: boolean; skipped?: boolean
  restSec: number | null; doneAt: number | null; note?: string
}
export interface WorkoutExercise {
  id: string; exerciseId: string; name: string
  target: { sets: number; repMin: number; repMax: number; restSec: number; rir: number }
  sets: SetEntry[]; notes: string; skipped?: boolean
  /** false when the lifter says form broke down: blocks weight increases. */
  formOk: boolean
  /** The planned exercise this one replaced, so switching back is one tap. */
  from?: string
}
export interface Readiness { sleep: number; energy: number; soreness: number; score: number }
export interface Workout {
  id: string; name: string; planId: string | null; dayId: string | null
  date: string; startedAt: number; endedAt: number | null
  status: 'active' | 'paused' | 'completed' | 'partial'
  pausedMs: number; pausedAt: number | null
  exercises: WorkoutExercise[]; notes: string
  bodyweight: number | null; readiness: Readiness | null; sample?: boolean
}

export type Activity = 'sedentary' | 'light' | 'moderate' | 'very'
export type Diet = 'vegetarian' | 'eggetarian' | 'nonveg' | 'vegan'
export type Facility = 'none' | 'kettle' | 'stove' | 'cooker' | 'fridge' | 'mixer' | 'microwave' | 'mess'
export type Allergen = 'milk' | 'peanut' | 'tree_nut' | 'gluten' | 'soy' | 'egg' | 'fish' | 'sesame'

export interface Targets { kcal: number; protein: number; carbs: number; fat: number; fibre: number; water: number }
export interface Profile {
  id: 'me'; name: string; age: number; gender: 'male' | 'female' | 'other'
  heightCm: number; weightKg: number; startWeightKg: number; targetWeightKg: number
  physique: 'lean' | 'balanced' | 'mass' | 'strength'
  experience: 'beginner' | 'intermediate' | 'advanced'
  trainingDays: number; activity: Activity; diet: Diet
  allergies: Allergen[]; dislikes: string[]
  monthlyBudget: number; facilities: Facility[]; equipment: Equipment[]
  sleepHours: number; steps: number; prepMinutes: number; mealsPerDay: number
  /** Manual overrides win over calculated values. */
  overrides: Partial<Targets>
  /** Calorie nudge applied from weight-trend reviews. */
  kcalAdjust: number
  // Added later, so all optional: older installs and backups don't have them.
  /** Extra kcal shown on top of the goal, so a missed snack still leaves a surplus. */
  kcalBuffer?: number
  /** Day the buffer last changed. Only later days say anything about how well it works. */
  bufferSince?: string
  /** Chosen kg a week, always positive. Missing means calculated from experience. */
  weeklyPace?: number
  proteinPerKg?: number
  /** Exercise ids marked "I do this" and "Never suggest". */
  picks?: string[]; skips?: string[]
  createdAt: number; updatedAt: number
}

export interface Macros { kcal: number; p: number; c: number; f: number; fi: number }
export interface Serving { label: string; g: number }
export type FoodSource = 'usda' | 'label' | 'recipe' | 'custom'
export interface Food extends Macros {
  id: string; name: string; alt?: string; cat: string
  source: FoodSource; fdcId?: number
  servings: Serving[]
  /** Rupees per 100 g as bought; null when unknown. */
  price: number | null
  packG?: number
  diet: 'vegan' | 'veg' | 'egg' | 'meat'
  allergens: Allergen[]
  raw?: boolean
  custom?: boolean; hidden?: boolean
}

export type Slot = 'breakfast' | 'midmorning' | 'lunch' | 'preworkout' | 'postworkout' | 'dinner' | 'bedtime'
export interface FoodLog extends Macros {
  id: string; date: string; slot: Slot; name: string; foodId: string | null; recipeId: string | null
  grams: number; label: string; cost: number | null; at: number; sample?: boolean
}
/** A snapshot, so later edits to a food don't rewrite a saved meal. */
export type SavedMealItem = Macros & Pick<FoodLog, 'name' | 'foodId' | 'recipeId' | 'grams' | 'label' | 'cost'>
export interface SavedMeal { id: string; name: string; items: SavedMealItem[]; createdAt: number }

export interface BodyLog {
  date: string; weight?: number; waist?: number; chest?: number; arms?: number; thighs?: number
  calves?: number; shoulders?: number; neck?: number; sample?: boolean
}
export interface Photo { id: string; date: string; blob: Blob; note: string }
export interface RecoveryLog {
  date: string; sleepHours?: number; sleepQuality?: number; waterMl?: number; steps?: number
  soreness?: number; energy?: number; readiness?: number; restDay?: boolean; sample?: boolean
}
export interface PlannedMeal { slot: Slot; recipeId: string; scale: number; swaps: Record<string, string> }
export interface MealPlanDay { date: string; meals: PlannedMeal[] }
export interface MealPlan { id: string; days: MealPlanDay[]; budgetPerDay: number; notes: string[]; createdAt: number }
export interface KV { key: string; value: unknown }

export type HomeCard = 'food' | 'weight' | 'week' | 'coach' | 'recovery' | 'records' | 'stronger'
/** Defaults for exercises added from now on. null keeps what the library recommends. */
export interface LiftPrefs {
  restCompound: number | null; restIsolation: number | null
  repsCompound: [number, number] | null; repsIsolation: [number, number] | null
}
export interface Settings {
  activePlanId: string | null
  theme: 'dark' | 'light'
  sound: boolean; vibrate: boolean; keepAwake: boolean; autoTimer: boolean
  increments: { barbell: number; dumbbell: number; machine: number; bodyweight: number }
  barKg: number
  lastExportAt: number | null
  homeHidden: HomeCard[]
  lifts: LiftPrefs
}
export const DEFAULT_SETTINGS: Settings = {
  activePlanId: null, theme: 'dark', sound: true, vibrate: true, keepAwake: true, autoTimer: true,
  increments: { barbell: 2.5, dumbbell: 2.5, machine: 5, bodyweight: 2.5 }, barKg: 20, lastExportAt: null,
  homeHidden: [], lifts: { restCompound: null, restIsolation: null, repsCompound: null, repsIsolation: null },
}

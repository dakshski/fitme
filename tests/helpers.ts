import type { BodyLog, FoodLog, Profile, SetEntry, Workout } from '../src/db/types'
import { DEFAULT_SETTINGS } from '../src/db/types'
import { EXERCISES } from '../src/data/exercises'
import { FOODS } from '../src/data/foods'
import { newSet } from '../src/engine/training'
import { fromKey, uid } from '../src/util'
export const exs = new Map(EXERCISES.map((e) => [e.id, e])), foods = new Map(FOODS.map((f) => [f.id, f]))
export const inc = DEFAULT_SETTINGS.increments
export const profile = (p: Partial<Profile> = {}): Profile => ({
  id: 'me', name: 'T', age: 20, gender: 'male', heightCm: 175, weightKg: 60, startWeightKg: 60, targetWeightKg: 70, physique: 'balanced', experience: 'beginner',
  trainingDays: 4, activity: 'light', diet: 'vegetarian', allergies: [], dislikes: [], monthlyBudget: 6000, facilities: ['stove', 'cooker', 'fridge'],
  equipment: ['barbell', 'dumbbell', 'bench', 'machine', 'cable', 'pullup_bar', 'ez_bar'], sleepHours: 7, steps: 7000, prepMinutes: 35, mealsPerDay: 5, overrides: {}, kcalAdjust: 0, createdAt: 0, updatedAt: 0, ...p })
type S = [kg: number, reps: number, rir?: number | null]
export const wk = (date: string, items: Record<string, S[]>, extra: Partial<Workout> = {}): Workout => ({
  id: uid(), name: 'W', planId: null, dayId: null, date, startedAt: fromKey(date).getTime(), endedAt: fromKey(date).getTime() + 36e5, status: 'completed', pausedMs: 0, pausedAt: null, notes: '', bodyweight: 60, readiness: null,
  exercises: Object.entries(items).map(([id, sets]) => ({ id: uid(), exerciseId: id, name: exs.get(id)!.name, notes: '', formOk: true, target: { sets: 3, repMin: 8, repMax: 12, restSec: 90, rir: 2 },
    sets: sets.map(([kg, reps, rir = null]): SetEntry => ({ ...newSet(kg, reps), rir, done: true })) })), ...extra })
export const body = (date: string, weight: number): BodyLog => ({ date, weight })
export const food = (date: string, kcal: number, p = 100): FoodLog => ({ id: uid(), date, slot: 'lunch', name: 'x', foodId: null, recipeId: null, grams: 100, label: '', kcal, p, c: 0, f: 0, fi: 0, cost: 50, at: 0 })

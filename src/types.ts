export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snacks';
export const MEALS: Meal[] = ['breakfast', 'lunch', 'dinner', 'snacks'];
export const MEAL_LABEL: Record<Meal, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snacks: 'Snacks' };

export interface Nutrients { kcal: number; p: number; c: number; f: number; fibre?: number; sugar?: number; satFat?: number; salt?: number; }
export interface Serving { label: string; grams: number; }
export interface RecipeItem { foodId: string; name: string; grams: number; per100: Nutrients; }
export interface Food {
  id: string; name: string; brand?: string; per100: Nutrients; servings: Serving[];
  source: 'builtin' | 'custom' | 'online'; barcode?: string; unit?: 'g' | 'ml'; kcalEstimated?: boolean;
  recipe?: { servings: number; items: RecipeItem[] };
}
export interface FoodEntry {
  id: string; date: string; meal: Meal; foodId?: string; name: string; brand?: string;
  amountLabel: string; grams?: number; kcal: number; p: number; c: number; f: number; createdAt: number;
  fibre?: number; sugar?: number; salt?: number;
}
export interface SavedMeal { id: string; name: string; items: Omit<FoodEntry, 'id' | 'date' | 'meal' | 'createdAt'>[]; }

export type ExerciseKind = 'strength' | 'cardio';
export interface Exercise { id: string; name: string; kind: ExerciseKind; group: string; met?: number; custom?: boolean; note?: string; }
/** `kg` holds the number as typed; `u` is the unit it was typed in (absent = kg). */
export interface WSet { kg: string; reps: string; done: boolean; u?: 'lb'; }
export interface WExercise { exerciseId: string; name: string; kind: ExerciseKind; sets: WSet[]; minutes?: string; distanceKm?: string; superset?: boolean; }
export interface Workout { id: string; date: string; name: string; startedAt: number; endedAt?: number; exercises: WExercise[]; kcal: number; notes?: string; }
export interface Template { id: string; name: string; exerciseIds: string[]; }
export interface WeightEntry { date: string; kg: number; }
export interface Measurement { date: string; waist?: number; chest?: number; hips?: number; arm?: number; thigh?: number; neck?: number; }
export interface ProgressPhoto { id: string; date: string; file: string; note?: string; }
export interface Reminder { id: string; time: string; label: string; on: boolean; screen?: 'food' | 'progress' | 'workouts' | 'today'; }

export interface Settings {
  calorieGoal: number; proteinG: number; carbsG: number; fatG: number;
  workoutsPerWeek: number; addExerciseCalories: boolean; restSeconds: number;
  theme: 'light' | 'dark' | 'system'; startWeightKg?: number; goalWeightKg?: number; onboarded: boolean;
  weightUnit: 'kg' | 'st' | 'lb'; liftUnit: 'kg' | 'lb';
  fibreG: number; sugarG: number; saltG: number; waterGoalMl: number;
  goalDeltaKcal: number; lastCheckInWeek?: string; checkInDismissed?: string;
  plan: (string | null)[]; barKg: number;
  reminders: Reminder[]; tray: boolean; openAtLogin: boolean; backupFolder?: string | null;
}
export interface Data {
  version: 1; settings: Settings; foods: Food[]; entries: FoodEntry[]; savedMeals: SavedMeal[];
  exercises: Exercise[]; templates: Template[]; workouts: Workout[]; weights: WeightEntry[];
  active: Workout | null; recentFoodIds: string[];
  water: Record<string, number>; measurements: Measurement[]; photos: ProgressPhoto[];
  /** Sync bookkeeping: when each record last changed (ms). */
  _stamps?: Record<string, number>;
}

import type { Exercise, Template } from './types';

const S = (id: string, name: string, group: string): Exercise => ({ id, name, group, kind: 'strength' });
const C = (id: string, name: string, met: number): Exercise => ({ id, name, group: 'Cardio', kind: 'cardio', met });

export const DEFAULT_EXERCISES: Exercise[] = [
  S('bench', 'Bench press', 'Chest'), S('incline-db', 'Incline dumbbell press', 'Chest'), S('db-bench', 'Dumbbell bench press', 'Chest'),
  S('pushup', 'Push-up', 'Chest'), S('cable-fly', 'Cable fly', 'Chest'), S('dip', 'Dip', 'Chest'),
  S('deadlift', 'Deadlift', 'Back'), S('row', 'Bent-over row', 'Back'), S('pullup', 'Pull-up', 'Back'), S('chinup', 'Chin-up', 'Back'),
  S('lat-pd', 'Lat pulldown', 'Back'), S('cable-row', 'Seated cable row', 'Back'), S('db-row', 'One-arm dumbbell row', 'Back'),
  S('ohp', 'Overhead press', 'Shoulders'), S('db-shoulder', 'Dumbbell shoulder press', 'Shoulders'), S('lat-raise', 'Lateral raise', 'Shoulders'),
  S('face-pull', 'Face pull', 'Shoulders'), S('rear-fly', 'Rear delt fly', 'Shoulders'),
  S('curl', 'Barbell curl', 'Arms'), S('db-curl', 'Dumbbell curl', 'Arms'), S('hammer', 'Hammer curl', 'Arms'),
  S('pushdown', 'Triceps pushdown', 'Arms'), S('skull', 'Skull crusher', 'Arms'), S('cgbench', 'Close-grip bench press', 'Arms'),
  S('squat', 'Back squat', 'Legs'), S('front-squat', 'Front squat', 'Legs'), S('rdl', 'Romanian deadlift', 'Legs'), S('leg-press', 'Leg press', 'Legs'),
  S('lunge', 'Walking lunge', 'Legs'), S('split-squat', 'Bulgarian split squat', 'Legs'), S('leg-curl', 'Leg curl', 'Legs'),
  S('leg-ext', 'Leg extension', 'Legs'), S('hip-thrust', 'Hip thrust', 'Legs'), S('calf', 'Calf raise', 'Legs'),
  S('plank', 'Plank (seconds as reps)', 'Core'), S('crunch', 'Cable crunch', 'Core'), S('hlr', 'Hanging leg raise', 'Core'),
  C('run', 'Running', 9.8), C('walk', 'Walking', 3.5), C('cycle', 'Cycling', 7.5), C('row-erg', 'Rowing machine', 7),
  C('swim', 'Swimming', 7), C('elliptical', 'Cross-trainer', 5), C('hiit', 'HIIT class', 8), C('stairs', 'Stair climber', 9),
  C('yoga', 'Yoga', 3), C('football', 'Football', 7), C('tennis', 'Tennis', 7.3)
];

export const DEFAULT_TEMPLATES: Template[] = [
  { id: 'tpl-upper-a', name: 'Upper body A', exerciseIds: ['bench', 'row', 'ohp', 'lat-pd', 'curl', 'pushdown'] },
  { id: 'tpl-lower-a', name: 'Lower body A', exerciseIds: ['squat', 'rdl', 'leg-press', 'leg-curl', 'calf'] },
  { id: 'tpl-upper-b', name: 'Upper body B', exerciseIds: ['incline-db', 'pullup', 'db-shoulder', 'cable-row', 'lat-raise', 'hammer'] },
  { id: 'tpl-lower-b', name: 'Lower body B', exerciseIds: ['deadlift', 'front-squat', 'split-squat', 'hip-thrust', 'hlr'] },
  { id: 'tpl-full', name: 'Full body', exerciseIds: ['squat', 'bench', 'row', 'ohp', 'plank'] },
  { id: 'tpl-run', name: 'Easy run', exerciseIds: ['run'] }
];

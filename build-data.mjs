#!/usr/bin/env node
/* eslint-env node */
// Generiert sixpackData.generated.js aus dem lokalen Katalog.
// kb/6pack/ + kb/calisthenics/ sind die Datenquelle,
// dieses Skript ist der einzige Ort, der KB-Inhalte in JS dupliziert. Läuft
// vor jedem Dev-Start und Build (predev/prebuild in package.json), damit neue
// Exercises/Workouts/Skills ohne Code-Änderung auftauchen, sobald sie in der
// KB liegen.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load as yamlLoad } from 'js-yaml';
import { loadMuscles, exerciseContent } from './catalogContent.mjs';
import { validateWorkoutProgram } from './scripts/workout-validation.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = __dirname;
const SIXPACK_DIR = join(REPO_ROOT, 'kb/6pack');
const CALISTHENICS_DIR = join(REPO_ROOT, 'kb/calisthenics');
const OUT_FILE = join(REPO_ROOT, 'sixpackData.generated.js');

// Tag → grobe Learn/Shuffle-Kategorie. Neue Tags fallen auf 'lower' zurück
// (häufigste Kategorie) statt den Build brechen zu lassen.
const TAG_TO_CATEGORY = {
  lower_abs: 'lower',
  upper_abs: 'upper',
  obliques: 'lateral_chain',
  rotation: 'rotation',
  standing: 'rotation',
  plank: 'anti_extension',
  anti_rotation: 'anti_extension',
  conditioning: 'anti_extension',
  full_range: 'upper',
};

const CATEGORY_LABELS = {
  lower: 'Lower Abs',
  anti_extension: 'Plank / Anti-Extension',
  lateral_chain: 'Obliques / Lateral Chain',
  rotation: 'Rotation',
  upper: 'Upper Abs',
};

function categoryFromTags(tags) {
  for (const tag of tags || []) {
    if (TAG_TO_CATEGORY[tag]) return TAG_TO_CATEGORY[tag];
  }
  return 'lower';
}

function loadYaml(path) {
  return yamlLoad(readFileSync(path, 'utf-8'));
}

function isProgramFile(filename) {
  return /_workouts\.yml$/.test(filename);
}

// Namen mit Ziffern, Schrägstrich oder Anführungszeichen ("90/90 Crunch") liest die Sprachausgabe
// unzuverlässig vor. Dann nimmt die Ansage den ersten sprechbaren Alias ("Ninety Ninety Crunch").
const UNSPEAKABLE = /[\d/"]/;

function spokenNameFromAliases(ex) {
  if (!UNSPEAKABLE.test(ex.name)) return null;
  return (ex.aliases || []).find((alias) => alias !== ex.name && !UNSPEAKABLE.test(alias)) || null;
}

function buildExercises() {
  const muscles = loadMuscles(join(REPO_ROOT, 'kb/muscles'));
  const files = readdirSync(SIXPACK_DIR).filter((f) => f.endsWith('.yml') && !isProgramFile(f));
  const exercises = {};
  const coaching = {};
  for (const file of files) {
    const doc = loadYaml(join(SIXPACK_DIR, file));
    const ex = doc.exercises?.[0];
    if (!ex) continue;
    const category = categoryFromTags(ex.tags);
    const spokenName = spokenNameFromAliases(ex);
    exercises[ex.id] = {
      id: ex.id,
      name: ex.name,
      ...(spokenName ? { spokenName } : {}),
      ...exerciseContent(ex, muscles),
      category,
      focusLabel: CATEGORY_LABELS[category] || 'Core',
      ...(ex.video_url ? { videoUrl: ex.video_url } : {}),
    };
    coaching[ex.id] = {
      coachingNotes: textList(ex, 'coaching_notes'),
      commonErrors: textList(ex, 'common_errors'),
      equipment: ex.equipment || [],
    };
  }
  return { exercises, coaching };
}

// Ein unquotierter YAML-Text mit ": " wird zum Objekt und lässt React abstürzen.
function textList(ex, key) {
  const list = ex[key] || [];
  const bad = list.find(item => typeof item !== 'string');
  if (bad !== undefined) throw new Error(`${ex.id}.${key}: Eintrag ist kein Text (YAML-Text mit ": " in Anführungszeichen setzen): ${JSON.stringify(bad)}`);
  return list;
}

function buildWorkouts(exercises) {
  const files = readdirSync(SIXPACK_DIR).filter(isProgramFile);
  const workouts = {};
  for (const file of files) {
    const doc = loadYaml(join(SIXPACK_DIR, file));
    // week{N}_workouts.yml → Woche N, sonst Fallback Woche 1. Absoluter Tag =
    // (Woche-1)*7 + Tag-in-Woche, damit künftige Wochen ohne Code-Änderung
    // an der richtigen Stelle im Programm auftauchen.
    validateWorkoutProgram(doc, exercises, file);
    const weekMatch = file.match(/week(\d+)_workouts\.yml$/);
    const week = weekMatch ? Number(weekMatch[1]) : 1;
    for (const [dayInWeek, dayData] of Object.entries(doc.verified_days || {})) {
      const absoluteDay = (week - 1) * 7 + Number(dayInWeek);
      workouts[absoluteDay] = {
        source: doc.program_id || file,
        totalSeconds: dayData.total_seconds,
        items: (dayData.items || []).map((item) => ({
          type: item.type,
          name: item.type === 'exercise' ? (exercises[item.exercise_id]?.name || item.exercise_id) : 'Rest',
          exerciseId: item.exercise_id,
          seconds: item.duration_seconds,
          ...(exercises[item.exercise_id]?.videoUrl ? { videoUrl: exercises[item.exercise_id].videoUrl } : {}),
          ...(item.notes ? { notes: item.notes } : {}),
        })),
      };
    }
  }
  return workouts;
}

function attachVerifiedDays(exercises, workouts) {
  for (const ex of Object.values(exercises)) ex.verifiedDays = [];
  for (const [day, workout] of Object.entries(workouts)) {
    for (const item of workout.items) {
      if (item.type !== 'exercise') continue;
      const ex = exercises[item.exerciseId];
      if (ex && !ex.verifiedDays.includes(Number(day))) ex.verifiedDays.push(Number(day));
    }
  }
  for (const ex of Object.values(exercises)) ex.verifiedDays.sort((a, b) => a - b);
}

function buildCategories(exercises) {
  const byCategory = {};
  for (const ex of Object.values(exercises)) {
    (byCategory[ex.category] ||= []).push(ex.name);
  }
  return Object.entries(CATEGORY_LABELS).map(([id, label]) => ({
    id,
    label,
    exercises: byCategory[id] || [],
  }));
}

function buildSkills() {
  const files = readdirSync(CALISTHENICS_DIR).filter((f) => f.endsWith('.yml'));
  return files
    .map((file) => loadYaml(join(CALISTHENICS_DIR, file)))
    .map((doc) => ({ id: doc.id, name: doc.name, tier: doc.tier, progressions: doc.progressions || [] }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

const { exercises, coaching } = buildExercises();
const workouts = buildWorkouts(exercises);
attachVerifiedDays(exercises, workouts);
const categories = buildCategories(exercises);
const skills = buildSkills();

const exerciseDetails = Object.fromEntries(
  Object.entries(exercises).sort(([, a], [, b]) => a.name.localeCompare(b.name)),
);

const banner = `// AUTO-GENERATED — nicht manuell editieren.
// Quelle: kb/6pack/ + kb/calisthenics/.
// Neu erzeugen: npm run build:sixpack-data (läuft automatisch vor dev/build).
`;

const out = `${banner}
export const SIXPACK_EXERCISE_DETAILS = ${JSON.stringify(exerciseDetails, null, 2)};

export const SIXPACK_EXERCISE_COACHING = ${JSON.stringify(coaching, null, 2)};

export const SIXPACK_EXERCISE_POOL = ${JSON.stringify(Object.values(exercises).map((e) => e.name), null, 2)};

export const SIXPACK_CATEGORIES = ${JSON.stringify(categories, null, 2)};

export const SIXPACK_VERIFIED_WORKOUTS = ${JSON.stringify(workouts, null, 2)};

export const SIXPACK_CALISTHENICS_SKILLS = ${JSON.stringify(skills, null, 2)};
`;

writeFileSync(OUT_FILE, out);
console.log(`sixpackData.generated.js geschrieben: ${Object.keys(exercises).length} Exercises, ${Object.keys(workouts).length} Workout-Tage, ${skills.length} Skills.`);

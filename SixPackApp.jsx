import CalendarReminderSettings from './CalendarReminderSettings.jsx';
import BackHeader from './BackHeader.jsx';
import { IS_STORE_BUILD, storeText } from './storeBuild.js';
import SelfiesScreen from './SelfiesScreen.jsx';
import ExerciseDetailScreen from './ExerciseDetailScreen.jsx';
import ExerciseVideoPreview from './ExerciseVideoPreview.jsx';
import { equipmentLabel, requiredEquipment, availableExercises, createShuffleWorkout } from './workoutEquipment.js';
import { loadVideoUrls, videoDescriptor } from './exerciseMedia.js';
import { clipLoopHandlers, resolveExercisePlayback } from './exerciseVideo.js';
import { deleteExerciseVideo, uploadExerciseVideo, watchExerciseVideos } from './exerciseVideoCloud.js';
import { cacheVideos, countCachedVideos, getCachedVideoBlobUrl, isCacheableVideo } from './videoCache.js';
import { createPortal } from 'react-dom';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Dumbbell, Shuffle, Check, ChevronLeft, ListChecks, UtensilsCrossed, BookOpen, Star, Camera, Video, Lightbulb, ChevronRight, Settings, RotateCcw } from 'lucide-react';
import { newRunId } from './workoutDoc.js';
import { showWorkoutNotification, clearWorkoutNotification, requestWorkoutNotificationPermission } from './workoutNotification.js';
import { getReminder, reminderSupported, requestReminderPermission } from './reminder.js';
import { mergePrograms, setTrackerDay } from './programSync.js';
import { SIXPACK_CATEGORIES, SIXPACK_EXERCISE_DETAILS, SIXPACK_EXERCISE_POOL, SIXPACK_EXERCISE_COACHING, SIXPACK_CALISTHENICS_SKILLS, SIXPACK_VERIFIED_WORKOUTS } from './sixpackData.js';

const SIXPACK_PROGRAM_KEY = 'fitness-sixpack-program-v1';
const SHUFFLE_EQUIPMENT_KEY = 'fitness-sixpack-shuffle-equipment-v1';
const SIXPACK_FAVORITES_KEY = 'fitness-sixpack-workout-favorites-v1';

export function getFuelUrl({ hostname, protocol } = window.location) {
  if (hostname.endsWith('.web.app') || hostname.endsWith('.firebaseapp.com')) {
    return 'https://fuel-vos.web.app/';
  }
  return `${protocol}//${hostname}:7000/`;
}

const EXERCISE_CATEGORIES = SIXPACK_CATEGORIES;
const EXERCISE_POOL = SIXPACK_EXERCISE_POOL;
const EXERCISE_VIDEOS_BY_NAME = Object.fromEntries(
  Object.values(SIXPACK_EXERCISE_DETAILS).map(exercise => [exercise.name, exercise.videoUrl || ''])
);
const EXERCISE_ID_BY_NAME = Object.fromEntries(
  Object.values(SIXPACK_EXERCISE_DETAILS).map(exercise => [exercise.name, exercise.id])
);
function exerciseIdOf(item) {
  if (!item) return '';
  if (item.exerciseId && SIXPACK_EXERCISE_DETAILS[item.exerciseId]) return item.exerciseId;
  return EXERCISE_ID_BY_NAME[item.name] || '';
}
function playbackFor(item, videoUrls = {}, ownVideos = {}) {
  return resolveExercisePlayback({
    exerciseId: exerciseIdOf(item),
    ownVideos,
    fallbackUrl: videoUrls[item?.name] ?? item?.videoUrl ?? EXERCISE_VIDEOS_BY_NAME[item?.name] ?? '',
  });
}
// Sprechbarer Name für Namen, die die Sprachausgabe schlecht liest ("90/90 Crunch" → Alias aus dem Katalog).
const SPOKEN_NAMES_BY_NAME = Object.fromEntries(
  Object.values(SIXPACK_EXERCISE_DETAILS).filter(exercise => exercise.spokenName).map(exercise => [exercise.name, exercise.spokenName])
);
// "ISO" würde als Wort gelesen → buchstabieren: "I-S-O Reverse Crunches".
const spokenName = (name) => (SPOKEN_NAMES_BY_NAME[name] ?? name).replace(/\bISO\b/gi, 'I-S-O');
// Equipment-Ansage im Intro: Katalog-Werte → sprechbare Namen. "bodyweight" zählt nicht als Equipment.
const SPOKEN_EQUIPMENT = {
  physioball: 'a stability ball', ball: 'a ball', tennis_ball: 'a tennis ball', band: 'a fitness band', resistance_band: 'a fitness band',
  fitness_band: 'a fitness band', pull_up_bar: 'a pull-up bar', pullup_bar: 'a pull-up bar',
};
function equipmentSpeech(items) {
  const names = new Set(items.filter(i => i.type === 'exercise').map(i => i.name));
  const needed = [];
  for (const ex of Object.values(SIXPACK_EXERCISE_DETAILS)) {
    if (!names.has(ex.name)) continue;
    for (const eq of SIXPACK_EXERCISE_COACHING[ex.id]?.equipment || []) {
      if (eq === 'bodyweight') continue;
      const spoken = SPOKEN_EQUIPMENT[eq] || `a ${String(eq).replace(/_/g, ' ')}`;
      if (!needed.includes(spoken)) needed.push(spoken);
    }
  }
  const list = needed.length > 1 ? `${needed.slice(0, -1).join(', ')} and ${needed[needed.length - 1]}` : needed[0];
  return list || 'no equipment required for this workout';
}
// Einmal sortiert statt bei jedem Tastendruck in LearnScreen neu zu sortieren.
const CORE_EXERCISES_SORTED = Object.values(SIXPACK_EXERCISE_DETAILS).sort((a, b) => a.name.localeCompare(b.name));

// Track-Screenshot des Nutzers: Tag 3 und Tag 7 jeder Woche sind REST-Tage.
const REST_DAYS_IN_WEEK = [3, 7];
const DAYS_PER_WEEK = 7;
const PROGRAM_WEEKS = 8;

function formatSeconds(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds || 0));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function shuffleIndices(count) {
  const arr = Array.from({ length: count }, (_, i) => i);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Gleiches Hash-Query-Pattern wie SkillsCard.jsx (getSkillIdFromHash/
// setSkillIdInHash) — bewusst dupliziert statt importiert, damit Timer und
// Skills unabhängig bleiben. Nur der bisherige Host mit onSubNav (ohne
// embedded) schreibt den Hash. Die Shell-Einbettung meldet stattdessen
// onRouteChange('skills/<skillId>') und lässt location.hash in Ruhe.
function setSkillIdInHash(skillId) {
  if (typeof window === 'undefined') return;
  const [pathPart = '', queryPart = ''] = window.location.hash.replace(/^#\/?/, '').split('?');
  const params = new URLSearchParams(queryPart);
  if (skillId) params.set('skill', skillId);
  else params.delete('skill');
  const query = params.toString();
  window.history.replaceState(null, '', `#${pathPart}${query ? `?${query}` : ''}`);
}

function normalizeRoute(value) {
  return String(value ?? '').replace(/^\/+|\/+$/g, '');
}

// Route der Shell / Standalone-Hash:
// '' | track | track/<week> | day/<n> | day/<n>/exercise/<id>
// learn | learn/exercise/<id> | learn/note/<id>
// shuffle[/exercise/<id>] | favorites[/exercise/<id>]
// settings | selfies | eat | skills[/<skillId>]
// Runner bleibt absichtlich ohne Hash (kein Reload mitten im Workout).
const PUBLISHED_SCREENS = new Set(['settings', 'track', 'learn', 'favorites', 'selfies', 'shuffle', 'eat']);
const EMPTY_ROUTE = {
  screen: 'home', day: null, week: null, skillId: null, exerciseId: null, noteId: null, routeKind: 'home', returnScreen: null,
};

function positiveInt(value) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export function screenFromRoute(route) {
  const path = normalizeRoute(route);
  if (!path) return { ...EMPTY_ROUTE };
  const parts = path.split('/').filter(Boolean);
  const [head, a, b, c] = parts;

  if (head === 'skills') {
    return { ...EMPTY_ROUTE, screen: 'learn', skillId: parts.slice(1).join('/') || null, routeKind: 'skills' };
  }
  if (head === 'track') {
    const week = a ? positiveInt(a) : null;
    return { ...EMPTY_ROUTE, screen: 'track', week: week && week <= PROGRAM_WEEKS ? week : null, routeKind: 'track' };
  }
  if (head === 'day') {
    const day = positiveInt(a);
    if (b === 'exercise' && c) {
      return { ...EMPTY_ROUTE, screen: 'exercise', day, exerciseId: c, routeKind: 'exercise', returnScreen: 'day' };
    }
    return { ...EMPTY_ROUTE, screen: 'day', day, routeKind: 'day' };
  }
  if (head === 'learn' && a === 'note' && b) {
    return { ...EMPTY_ROUTE, screen: 'note', noteId: b, routeKind: 'note', returnScreen: 'learn' };
  }
  if ((head === 'learn' || head === 'shuffle' || head === 'favorites') && a === 'exercise' && b) {
    return { ...EMPTY_ROUTE, screen: 'exercise', exerciseId: b, routeKind: 'exercise', returnScreen: head };
  }
  if (head === 'exercise' && a) {
    return { ...EMPTY_ROUTE, screen: 'exercise', exerciseId: a, routeKind: 'exercise', returnScreen: 'learn' };
  }
  if (head === 'note' && a) {
    return { ...EMPTY_ROUTE, screen: 'note', noteId: a, routeKind: 'note', returnScreen: 'learn' };
  }
  if (PUBLISHED_SCREENS.has(head) && !a) {
    return { ...EMPTY_ROUTE, screen: head, routeKind: head };
  }
  return { ...EMPTY_ROUTE };
}

function initialEmbeddedScreen(route) {
  const parsed = screenFromRoute(route);
  return parsed.routeKind === 'skills' ? 'learn' : parsed.screen;
}

export function routeFromState({ screen, viewDay, trackWeek, viewExerciseId, viewNoteId, exerciseReturnScreen }) {
  if (screen === 'home' || screen === 'runner') return '';
  if (screen === 'track') return trackWeek ? `track/${trackWeek}` : 'track';
  if (screen === 'day' && viewDay) return `day/${viewDay}`;
  if (screen === 'exercise' && viewExerciseId) {
    const from = exerciseReturnScreen || 'learn';
    if (from === 'day' && viewDay) return `day/${viewDay}/exercise/${viewExerciseId}`;
    if (from === 'learn' || from === 'shuffle' || from === 'favorites') return `${from}/exercise/${viewExerciseId}`;
    return `exercise/${viewExerciseId}`;
  }
  if (screen === 'note' && viewNoteId) return `learn/note/${viewNoteId}`;
  if (PUBLISHED_SCREENS.has(screen)) return screen;
  return '';
}

function dayInWeek(day) {
  return ((day - 1) % DAYS_PER_WEEK) + 1;
}

function weekOf(day) {
  return Math.floor((day - 1) / DAYS_PER_WEEK) + 1;
}

function isRestDay(day) {
  return REST_DAYS_IN_WEEK.includes(dayInWeek(day));
}

function getVerifiedWorkout(day) {
  const preset = SIXPACK_VERIFIED_WORKOUTS[day];
  if (!preset) return null;
  return {
    day,
    rest: false,
    items: preset.items.map((item) => ({ ...item })),
    source: preset.source,
  };
}

// Generiert einen Tagesplan im Format des Day-8-Screenshots: 4-6 Übungen
// à 30 oder 60 Sekunden. Zwischen jedem Block liegt ein kurzer 5s-Übergang
// (unsichtbar in der Liste). 1-2x pro Workout ein echter Rest-Block (30 oder
// 45s) als eigene Zeile — wie "Rest · 45 Seconds". Davor und danach ebenfalls 5s.
function generateDayWorkout(day) {
  if (isRestDay(day)) return { day, rest: true, exercises: [] };

  const verifiedWorkout = getVerifiedWorkout(day);
  if (verifiedWorkout) return verifiedWorkout;

  const exerciseCount = 4 + Math.floor(Math.random() * 3);
  const exercises = shuffleIndices(EXERCISE_POOL.length)
    .slice(0, exerciseCount)
    .map(i => ({ type: 'exercise', name: EXERCISE_POOL[i], seconds: Math.random() < 0.5 ? 30 : 60 }));

  const gapCount = exercises.length - 1;
  const longRestCount = Math.min(gapCount, 1 + Math.round(Math.random()));
  const longRestGaps = shuffleIndices(gapCount).slice(0, longRestCount);

  const items = [];
  exercises.forEach((ex, idx) => {
    items.push(ex);
    if (longRestGaps.includes(idx)) {
      items.push({ type: 'rest', name: 'Rest', seconds: Math.random() < 0.5 ? 30 : 45 });
    }
  });

  return { day, rest: false, items };
}

// Lokales Kalenderdatum als YYYY-MM-DD (String-Vergleich = Datumsvergleich).
function localDate(date = new Date()) {
  const pad = n => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function addDays(isoDate, days) {
  const [y, m, d] = isoDate.split('-').map(Number);
  return localDate(new Date(y, m - 1, d + days));
}

const EMPTY_PROGRAM = { currentDay: 1, completedDays: [], completedOn: {}, lastCompletedOn: null, restDate: null, workouts: {}, settings: {}, updatedAt: 0 };

function loadProgram() {
  if (typeof window === 'undefined') return EMPTY_PROGRAM;
  try {
    const raw = window.localStorage.getItem(SIXPACK_PROGRAM_KEY);
    if (!raw) return EMPTY_PROGRAM;
    const parsed = JSON.parse(raw);
    return syncProgramToDate({
      currentDay: parsed.currentDay || 1,
      completedDays: Array.isArray(parsed.completedDays) ? parsed.completedDays : [],
      completedOn: parsed.completedOn || {},
      lastCompletedOn: parsed.lastCompletedOn || null,
      restDate: parsed.restDate || null,
      workouts: parsed.workouts || {},
      settings: parsed.settings || {},
      updatedAt: parsed.updatedAt || 0,
    });
  } catch {
    return EMPTY_PROGRAM;
  }
}

// Ein Programm-Tag = ein Kalendertag. Ruhetage (Tag 3/7 jeder Woche) belegen
// den Kalendertag nach dem letzten Workout und gelten am Folgetag automatisch
// als erledigt — sonst bliebe das Programm auf dem Ruhetag stehen.
function syncProgramToDate(program, today = localDate()) {
  let p = program;
  while (isRestDay(p.currentDay)) {
    const restDate = p.restDate || (p.lastCompletedOn ? addDays(p.lastCompletedOn, 1) : today);
    if (restDate >= today) return p.restDate === restDate ? p : { ...p, restDate };
    p = {
      ...p,
      completedDays: p.completedDays.includes(p.currentDay) ? p.completedDays : [...p.completedDays, p.currentDay],
      completedOn: { ...p.completedOn, [p.currentDay]: restDate },
      currentDay: p.currentDay + 1,
      lastCompletedOn: restDate,
      restDate: null,
    };
  }
  return p;
}

function HomeScreen({ program, onOpenToday, onNav, onOpenSkills, eatInApp, hasSettings = true }) {
  const today = localDate();
  // Heute schon trainiert → für den Rest des Tages Rest anzeigen.
  const trainedToday = program.lastCompletedOn === today;
  const restDayToday = !trainedToday && isRestDay(program.currentDay);
  const lastDone = program.currentDay - 1;
  // Store-Build: kein "Eat" (verlinkt auf die externe Fuel-Site, Fuel hat dort einen eigenen Tab) und keine
  // Fortschrittsfotos (Gesundheitsdaten; im Play-Datensicherheitsformular nicht deklariert).
  const menuButtons = [
    { id: 'eat', label: 'Eat', Icon: UtensilsCrossed, href: eatInApp ? undefined : getFuelUrl() },
    { id: 'track', label: storeText('Track', 'Verlauf'), Icon: ListChecks },
    { id: 'learn', label: storeText('Learn', 'Lernen'), Icon: BookOpen },
    { id: 'shuffle', label: storeText('Shuffle', 'Zufall'), Icon: Shuffle },
    { id: 'favorites', label: storeText('Favorites', 'Favoriten'), Icon: Star },
    { id: 'selfies', label: 'Selfies', Icon: Camera },
  ].filter(({ id }) => !(IS_STORE_BUILD && (id === 'eat' || id === 'selfies')));
  const menuColumns = menuButtons.length % 3 === 0 ? 3 : 2;

  return (
    <div className="flex h-full min-h-0 w-full flex-1 flex-col" style={{ width: '100%', maxWidth: 'none' }}>
      <div className="flex min-h-0 flex-1 basis-0 flex-col">
      <div className="px-5 py-4 flex items-center justify-between shrink-0" style={{ background: '#111' }}>
        {onOpenSkills ? (
          <button type="button" onClick={onOpenSkills} aria-label="Zu Skills wechseln"
            className="min-h-11 flex items-center gap-2 text-xs font-black" style={{ color: '#e2001a' }}>
            <span className="tracking-[0.3em]">6PP</span><span aria-hidden="true">⇄</span><span>Skills</span>
          </button>
        ) : <div className="text-xs font-black tracking-[0.3em]" style={{ color: '#e2001a' }}>6PP</div>}
        <div className="flex items-center gap-3">
          <div className="text-[11px] font-bold" style={{ color: 'var(--dim)' }}>
            {trainedToday
              ? `Woche ${weekOf(lastDone)} · Tag ${dayInWeek(lastDone)} ✓`
              : `Woche ${weekOf(program.currentDay)} · Tag ${dayInWeek(program.currentDay)}`}
          </div>
          {hasSettings && (
            <button onClick={() => onNav('settings')} aria-label="Einstellungen" className="p-1">
              <Settings size={16} color="#e2001a" />
            </button>
          )}
        </div>
      </div>

      <button
        onClick={onOpenToday}
        className="w-full text-left flex-1 min-h-0 flex flex-col"
        style={{ background: 'linear-gradient(135deg, #1a1a1a, #0a0a0a)' }}
      >
        <div className="flex-1 min-h-28 flex items-center justify-center" style={{ background: 'radial-gradient(circle at 30% 30%, #2a2a2a, #0a0a0a)' }}>
          {trainedToday || restDayToday
            ? <span className="text-5xl font-black tracking-[0.25em]" style={{ color: '#333' }}>{storeText('REST', 'RUHETAG')}</span>
            : <Dumbbell size={72} color="#333" />}
        </div>
        <div className="px-4 py-2.5 text-center text-sm font-black uppercase tracking-[0.12em]" style={{ background: '#e2001a', color: '#fff' }}>
          {trainedToday ? storeText('Rest', 'Ruhetag') : restDayToday ? storeText('Rest Day', 'Ruhetag') : storeText("Today's Workout", 'Heutiges Workout')}
        </div>
        {(trainedToday || restDayToday) && (
          <div className="px-4 py-2 text-center text-[11px] font-bold" style={{ background: '#111', color: 'var(--dim)' }}>
            {trainedToday
              ? `Tag ${dayInWeek(lastDone)} erledigt ✓ · Morgen: ${isRestDay(program.currentDay) ? storeText('Rest Day', 'Ruhetag') : `Tag ${dayInWeek(program.currentDay)}`}`
              : `Erholung · Morgen: Tag ${dayInWeek(program.currentDay + 1)}`}
          </div>
        )}
      </button>
      </div>

      <div className={`mt-px grid min-h-0 flex-1 basis-0 ${menuColumns === 3 ? 'grid-cols-3' : 'grid-cols-2'} grid-rows-2 gap-px`} style={{ background: 'var(--line)' }}>
        {menuButtons.map(({ id, label, Icon, href }) => {
          const Element = href ? 'a' : 'button';
          return (
            <Element key={id} href={href} onClick={href ? undefined : () => onNav(id)} className="flex flex-col items-center justify-center gap-2" style={{ background: '#141414' }}>
              <Icon size={26} color="#e2001a" />
              <span className="text-[11px] font-black uppercase tracking-[0.1em] text-fit-ink">{label}</span>
            </Element>
          );
        })}
      </div>
    </div>
  );
}


// Fuel-Schnelleinstieg "Shutter" (Build unter public/eat/, siehe scripts/import-fuel-eat.mjs).
// Der lokale Einstieg teilt die Firebase-Anmeldung von 6Pack.
function EatScreen({ onBack, remote }) {
  const [useLocal, setUseLocal] = useState(!remote);
  const localUrl = `${import.meta.env.BASE_URL}eat/index.html`;
  const src = useLocal ? localUrl : 'https://vos-fuel.web.app/embed/eat/index.html';
  return (
    <div className="h-full flex flex-col">
      <BackHeader label="Eat" onBack={onBack} />
      <div className="flex shrink-0 flex-wrap justify-end gap-x-4 px-4 py-2 text-sm">
        {!useLocal && <button type="button" className="underline" onClick={() => setUseLocal(true)}>Mit 6Pack-Anmeldung öffnen</button>}
        <a href="https://fuel-vos.web.app/" className="underline">Fuel direkt öffnen</a>
      </div>
      <iframe
        title="Eat"
        src={src}
        allow="camera; microphone"
        className="flex-1 min-h-0 w-full border-0"
        style={{ background: '#080b12' }}
      />
    </div>
  );
}

function LearnScreen({ onBack, onOpenSkill, onOpenExercise, onOpenNote, coachingNotes, ownVideos = {} }) {
  const [query, setQuery] = useState('');

  const visibleCore = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return CORE_EXERCISES_SORTED;
    return CORE_EXERCISES_SORTED.filter((ex) => [ex.id, ex.name, ex.category, ex.focusLabel].join(' ').toLowerCase().includes(q));
  }, [query]);

  const visibleSkills = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SIXPACK_CALISTHENICS_SKILLS;
    return SIXPACK_CALISTHENICS_SKILLS.filter((skill) => [skill.id, skill.name, skill.tier, ...skill.progressions].join(' ').toLowerCase().includes(q));
  }, [query]);

  const visibleNotes = useMemo(() => {
    const list = coachingNotes;
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter((n) => [n.id, n.title, ...(n.tags || [])].join(' ').toLowerCase().includes(q));
  }, [query, coachingNotes]);

  return (
    <div className="h-full overflow-y-auto">
      <BackHeader label={storeText('Learn', 'Lernen')} onBack={onBack} />
      <div className="px-4 py-2 text-[11px] font-bold" style={{ color: 'var(--dim)' }}>
        Core-Übungen aus dem 6-Pack-Programm{onOpenSkill ? ' + Calisthenics-Skill-Progressionen.' : '.'}
      </div>
      <div className="px-4 pb-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={storeText('Exercise oder Skill suchen...', 'Übung oder Skill suchen …')}
          className="w-full rounded-xl px-3 py-2 text-sm"
          style={{ background: '#141414', color: '#fff', border: '1px solid #2a2a2a' }}
        />
      </div>

      <div className="px-4 pt-2 pb-1 text-[10px] font-black uppercase tracking-[0.14em]" style={{ color: '#e2001a' }}>
        Core ({visibleCore.length}){CORE_EXERCISES_SORTED.some(ex => ownVideos[ex.id]?.url) && <span style={{ color: 'var(--dim)' }}> · {CORE_EXERCISES_SORTED.filter(ex => ownVideos[ex.id]?.url).length} mit eigenem Video</span>}
      </div>
      <div>
        {visibleCore.map((exercise) => (
          <div key={exercise.id} className="flex items-center gap-3 pr-4" style={{ background: '#1a1a1a', borderBottom: '1px solid #000' }}>
          <button
            onClick={() => onOpenExercise?.(exercise.id)}
            className="min-w-0 flex-1 pl-4 py-3 text-left"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="text-sm font-bold" style={{ color: '#fff' }}>{exercise.name}</div>
                <div className="text-[10px] font-black uppercase tracking-[0.1em] mt-1" style={{ color: '#e2001a' }}>
                  {exercise.focusLabel}
                </div>
                <div className="mt-1 text-xs" style={{ color: '#bbb' }}>{requiredEquipment(SIXPACK_EXERCISE_COACHING[exercise.id]).map(equipmentLabel).join(' · ') || 'Ohne Equipment'}</div>
              </div>
              <div className="flex items-center gap-1.5 text-[10px] font-bold shrink-0" style={{ color: 'var(--dim)' }}>
                {ownVideos[exercise.id]?.url && <Video size={13} aria-label="Eigenes Video" style={{ color: '#e2001a' }} />}
                <BookOpen size={13} />
                {exercise.verifiedDays.length > 0 ? `Tag ${exercise.verifiedDays.join(', ')}` : 'Pool'}
              </div>
            </div>
          </button>
          <ExerciseVideoPreview key={`${exercise.id}:${playbackFor({ exerciseId: exercise.id, name: exercise.name }, loadVideoUrls(), ownVideos).url}`} name={exercise.name} playback={playbackFor({ exerciseId: exercise.id, name: exercise.name }, loadVideoUrls(), ownVideos)} />
          </div>
        ))}
      </div>

      {onOpenSkill && <>
        <div className="px-4 pt-4 pb-1 text-[10px] font-black uppercase tracking-[0.14em]" style={{ color: '#e2001a' }}>
          Calisthenics Skills ({visibleSkills.length})
        </div>
        <div>{visibleSkills.map((skill) => (
          <button
            key={skill.id}
            onClick={() => onOpenSkill?.(skill.id)}
            className="w-full px-4 py-3 text-left"
            style={{ background: '#1a1a1a', borderBottom: '1px solid #000' }}
          >
            <div>
              <div className="text-sm font-bold" style={{ color: '#fff' }}>{skill.name}</div>
              <div className="text-[11px] mt-1" style={{ color: 'var(--dim)' }}>
                {skill.progressions.join(' → ')}
              </div>
            </div>
          </button>
        ))}</div>
      </>}

      {visibleNotes.length > 0 && (
        <>
          <div className="px-4 pt-4 pb-1 text-[10px] font-black uppercase tracking-[0.14em]" style={{ color: '#e2001a' }}>
            Wisdom ({visibleNotes.length})
          </div>
          <div>
            {visibleNotes.map((note) => (
              <button
                key={note.id}
                onClick={() => onOpenNote?.(note.id)}
                className="w-full px-4 py-3 text-left flex items-start gap-2.5"
                style={{ background: '#1a1a1a', borderBottom: '1px solid #000' }}
              >
                <Lightbulb size={15} color="#e2001a" className="mt-0.5 shrink-0" />
                <div>
                  <div className="text-sm font-bold" style={{ color: '#fff' }}>{note.title}</div>
                  {note.summary && (
                    <div className="text-[11px] mt-1 line-clamp-2" style={{ color: 'var(--dim)' }}>
                      {note.summary.trim()}
                    </div>
                  )}
                </div>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function NoteDetailScreen({ note, onBack }) {
  if (!note) return null;
  return (
    <div className="h-full overflow-y-auto">
      <BackHeader label={note.title} onBack={onBack} />
      <div className="px-4 py-3">
        {note.summary && (
          <div className="text-sm font-bold mb-4" style={{ color: '#fff', background: '#1a1a1a', borderRadius: '0.75rem', padding: '0.7rem 0.9rem' }}>
            {note.summary.trim()}
          </div>
        )}
        {note.body && (
          <div className="text-sm whitespace-pre-line mb-4" style={{ color: 'var(--dim)', lineHeight: 1.6 }}>
            {note.body.trim()}
          </div>
        )}
        {note.follow_up?.length > 0 && (
          <div className="pb-6">
            <div className="text-[10px] font-black uppercase tracking-[0.14em] mb-2" style={{ color: '#e2001a' }}>
              Häufige Rückfragen
            </div>
            <ul className="space-y-2">
              {note.follow_up.map((fu, i) => (
                <li key={i} className="text-sm" style={{ background: '#1a1a1a', borderRadius: '0.75rem', padding: '0.6rem 0.8rem' }}>
                  <div className="font-bold" style={{ color: '#fff' }}>{fu.question}</div>
                  <div className="mt-1" style={{ color: 'var(--dim)' }}>{fu.answer?.trim?.() || fu.answer}</div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

function loadFavorites() {
  if (typeof window === 'undefined') return [];
  try {
    const stored = JSON.parse(window.localStorage.getItem(SIXPACK_FAVORITES_KEY) || '[]');
    return Array.isArray(stored) ? stored.filter(favorite =>
      typeof favorite?.id === 'string' && typeof favorite?.label === 'string' &&
      Array.isArray(favorite.workout?.items) && favorite.workout.items.length > 0 &&
      favorite.workout.items.every(item => item && ['exercise', 'rest'].includes(item.type) &&
        typeof item.name === 'string' && Number.isFinite(item.seconds) && item.seconds > 0)
    ) : [];
  } catch {
    return [];
  }
}

function workoutFavoriteId(workout) {
  return JSON.stringify([workout.day ?? null, workout.items.map(({ type, name, seconds }) => [type, name, seconds])]);
}

function FavoriteWorkoutButton({ active, onClick }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className="w-full px-4 py-3 flex items-center justify-center gap-2 text-sm font-bold"
      style={{ background: '#1a1a1a', color: '#fff' }}>
      <Star size={18} color="#e2001a" fill={active ? '#e2001a' : 'none'} />
      {active ? 'Workout aus Favoriten entfernen' : 'Workout favorisieren'}
    </button>
  );
}

function WorkoutEquipment({ items }) {
  const equipment = [...new Set(items.filter(item => item.type === 'exercise').flatMap(item => requiredEquipment(SIXPACK_EXERCISE_COACHING[exerciseIdOf(item)])))];
  return <p className="px-4 py-3 text-xs font-bold" style={{ color: '#bbb', background: '#151515' }}>Equipment: {equipment.length ? equipment.map(equipmentLabel).join(' · ') : 'Ohne Equipment'}</p>;
}

function WorkoutExerciseRow({ item, onOpen, ownVideos = {} }) {
  const equipment = requiredEquipment(SIXPACK_EXERCISE_COACHING[exerciseIdOf(item)]);
  const content = <div className="min-w-0">
    {item.category && <div className="text-[10px] font-black uppercase tracking-widest" style={{ color: '#e2001a' }}>{item.category}</div>}
    <div className="text-sm font-bold" style={{ color: '#fff' }}>{item.name}{item.notes ? ` (${item.notes})` : ''}</div>
    <div className="text-xs font-bold" style={{ color: '#e2001a' }}>{item.seconds} {storeText('Seconds', 'Sekunden')}</div>
    {item.type === 'exercise' && <div className="mt-1 text-xs" style={{ color: '#bbb' }}>{equipment.length ? equipment.map(equipmentLabel).join(' · ') : 'Ohne Equipment'}</div>}
  </div>;
  const style = { background: item.type === 'rest' ? '#151515' : '#1e1e1e', borderBottom: '1px solid #000' };
  if (item.type !== 'exercise') return <div className="w-full px-4 py-3.5" style={style}>{content}</div>;
  return <div className="w-full flex items-center gap-3 pr-4" style={style}>
    <button type="button" className="min-w-0 flex-1 pl-4 py-3.5 flex items-center justify-between gap-2 text-left" aria-label={`Details zu ${item.name}`} onClick={event => onOpen(item, event?.currentTarget)}>
      {content}<ChevronRight size={20} className="shrink-0" aria-hidden="true" style={{ color: '#e2001a' }} />
    </button>
    <ExerciseVideoPreview key={`${exerciseIdOf(item)}:${playbackFor(item, loadVideoUrls(), ownVideos).url}`} name={item.name} playback={playbackFor(item, loadVideoUrls(), ownVideos)} />
  </div>;
}

function FavoritesScreen({ ownVideos = {}, favorites, onBack, onStart, onRemove, onOpenExercise }) {
  return (
    <div className="h-full overflow-y-auto">
      <BackHeader label={storeText('Favorites', 'Favoriten')} onBack={onBack} />
      <div>
        {favorites.length === 0 && (
          <div className="p-6 text-center text-sm" style={{ color: 'var(--dim)' }}>
            Noch keine Lieblingsworkouts. Markiere ein Workout bei {storeText('Today’s Workout, Track oder Shuffle', 'Heutiges Workout, Verlauf oder Zufall')} mit dem Stern.
          </div>
        )}
        {favorites.map(({ id, label, workout }) => (
          <div key={id} className="px-4 py-4" style={{ background: '#1a1a1a', borderBottom: '1px solid #000' }}>
            <details>
              <summary className="cursor-pointer text-sm font-bold" style={{ color: '#fff' }}>
                {label} · {workout.items.filter(item => item.type === 'exercise').length} Übungen · {formatSeconds(workoutTotalSeconds(workout.items))}
              </summary>
              <ol className="mt-3 space-y-1 text-sm" style={{ color: 'var(--dim)' }}>
                {workout.items.map((item, index) => <li key={index}><WorkoutExerciseRow item={item} ownVideos={ownVideos} onOpen={onOpenExercise} /></li>)}
              </ol>
            </details>
            <div className="flex gap-3 mt-3">
              <button onClick={() => onStart(workout)} className="flex-1 py-3 text-sm font-black" style={{ background: '#e2001a', color: '#fff' }}>{storeText('Start Workout', 'Workout starten')}</button>
              <button onClick={() => onRemove(id)} aria-label={`${label} aus Favoriten entfernen`} className="px-3">
                <Star size={18} color="#e2001a" fill="#e2001a" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ShuffleScreen({ onBack, onStart, favorites, onToggleFavorite, onOpenExercise, ownVideos = {} }) {
  const options = useMemo(() => [...new Set(Object.values(SIXPACK_EXERCISE_COACHING).flatMap(requiredEquipment))].sort((a, b) => equipmentLabel(a).localeCompare(equipmentLabel(b))), []);
  const [available, setAvailable] = useState(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(SHUFFLE_EQUIPMENT_KEY) || '[]');
      return Array.isArray(saved) ? saved.filter(key => options.includes(key)) : [];
    } catch { return []; }
  });
  const [revision, setRevision] = useState(0);
  const eligible = useMemo(() => availableExercises(EXERCISE_CATEGORIES, SIXPACK_EXERCISE_DETAILS, SIXPACK_EXERCISE_COACHING, available), [available]);
  const workout = useMemo(() => createShuffleWorkout(eligible), [eligible, revision]);
  function toggleEquipment(key) {
    const next = available.includes(key) ? available.filter(value => value !== key) : [...available, key];
    setAvailable(next);
    try { window.localStorage.setItem(SHUFFLE_EQUIPMENT_KEY, JSON.stringify(next)); } catch { /* Choice still applies for this visit. */ }
  }
  return (
    <div className="h-full overflow-y-auto">
      <BackHeader label={storeText('Shuffle', 'Zufall')} onBack={onBack} />
      <fieldset className="px-4 py-4" style={{ background: '#151515', color: '#fff' }}>
        <legend className="pt-4 text-sm font-bold">Welches Equipment hast du?</legend>
        <p className="text-xs mb-2" style={{ color: '#bbb' }}>Ohne Auswahl: nur Übungen ohne Equipment.</p>
        <div className="flex flex-wrap gap-x-5 gap-y-1">{options.map(key => <label key={key} className="flex items-center gap-2 min-h-11 text-sm cursor-pointer">
          <input type="checkbox" checked={available.includes(key)} onChange={() => toggleEquipment(key)} style={{ accentColor: '#e2001a', width: 18, height: 18 }} />{equipmentLabel(key)}
        </label>)}</div>
      </fieldset>
      {workout.items.length > 0 && <FavoriteWorkoutButton active={favorites.some(favorite => favorite.id === workoutFavoriteId(workout))} onClick={() => onToggleFavorite(workout)} />}
      <div className="px-4 py-3 flex items-center justify-between gap-3">
        <p className="text-xs" style={{ color: '#bbb' }}>Eine passende Übung je verfügbarer Kategorie.</p>
        <button type="button" onClick={() => setRevision(value => value + 1)} className="shrink-0 px-3 py-3 text-sm font-bold" style={{ color: '#fff' }}>Neu mischen</button>
      </div>
      <WorkoutEquipment items={workout.items} />
      {workout.items.map((item, index) => <WorkoutExerciseRow key={index} item={item} ownVideos={ownVideos} onOpen={onOpenExercise} />)}
      {!workout.items.length && <p role="status" className="p-4 text-sm">Keine Übungen für diese Auswahl verfügbar. Wähle weiteres Equipment aus.</p>}
      <button disabled={!workout.items.length} onClick={() => onStart(workout)}
        className="w-full py-4 text-center text-sm font-black uppercase tracking-[0.16em] sticky bottom-0 disabled:opacity-50"
        style={{ background: '#e2001a', color: '#fff', paddingBottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))' }}>
        {storeText('Start Workout', 'Workout starten')}
      </button>
    </div>
  );
}

// Veröffentlichte Haupt- und Mini-Apps; Quellverzeichnisse: jeweiliges docs/apps.json.
const VOS_APP_GROUPS = [
  {
    "name": "Training & Bewegung",
    "apps": [
      {
        "name": "Training",
        "description": "Dein Trainingsplan von deinem Coach — Klienten-App, simpel auf dem Handy",
        "href": "https://vos-training.web.app/"
      },
      {
        "name": "Logbuch",
        "description": "Logbuch und Chronik der Trainingswochen — als eigene App",
        "href": "https://vos-logbuch.web.app/"
      },
      {
        "name": "Review",
        "description": "Wochenreview, Muskeln, Readiness — Review-Tab als eigene App",
        "href": "https://vos-review.web.app/"
      },
      {
        "name": "Atlas",
        "description": "Übungsdatenbank durchsuchen — Atlas als eigene App",
        "href": "https://vos-atlas.web.app/"
      },
      {
        "name": "Radtouren",
        "description": "Radtouren planen und loggen — als eigene App",
        "href": "https://vos-touren.web.app/"
      },
      {
        "name": "Setup",
        "description": "Einstellungen — Setup-Tab als eigene App",
        "href": "https://vos-setup.web.app/"
      },
      {
        "name": "Anamnese",
        "description": "Anamnese erfassen — als eigene App",
        "href": "https://vos-anamnese.web.app/"
      },
      {
        "name": "Fokus",
        "description": "Fokus-Ebenen — als eigene App",
        "href": "https://vos-fokus.web.app/"
      },
      {
        "name": "Core Skills",
        "description": "Calisthenics, Skills und Progressionen",
        "href": "https://vos-skills.web.app/"
      },
      {
        "name": "Fitness",
        "description": "Training planen und dokumentieren",
        "href": "https://fitness-aos.web.app/"
      }
    ]
  },
  {
    "name": "Ernährung",
    "apps": [
      {
        "name": "Fuel",
        "description": "Ernährung und Mahlzeiten",
        "href": "https://vos-fuel.web.app/"
      },
      {
        "name": "Fuel Log",
        "description": "Mahlzeiten loggen, Tagessumme und Makros — der Log-Tab von Fuel als eigene App",
        "href": "https://vos-fuel-log.web.app/"
      },
      {
        "name": "Supplements",
        "description": "Deine Supplement-Routine: Einnahmen, Wochenplan und persönlicher Katalog",
        "href": "https://vos-fuel-supplements.web.app/"
      },
      {
        "name": "Mikros",
        "description": "Mikronährstoffe als Wochenheatmap gegen die DACH-Referenzwerte — der Mikros-Tab von Fuel als eigene App",
        "href": "https://vos-fuel-mikros.web.app/"
      },
      {
        "name": "Protokoll",
        "description": "Abgabefertiges 7-/14-Tage-Ernährungsprotokoll mit Druck/PDF — der Protokoll-Tab von Fuel als eigene App",
        "href": "https://vos-fuel-protokoll.web.app/"
      }
    ]
  },
  {
    "name": "Entspannung",
    "apps": [
      {
        "name": "Relax",
        "description": "Entspannung und Atemübungen",
        "href": "https://vos-relax.web.app/"
      }
    ]
  },
  {
    "name": "Planung & Alltag",
    "apps": [
      {
        "name": "Plan",
        "description": "Deine Woche planen",
        "href": "https://vos-plan.web.app/"
      },
      {
        "name": "Journal",
        "description": "Reflexion und tägliche Routinen",
        "href": "https://vos-journal.web.app/"
      },
      {
        "name": "Door",
        "description": "Solo-Icon (gleiche Origin) — Door Potential/Plan/Production/Profit",
        "href": "https://vos-journal.web.app/mini/door/"
      },
      {
        "name": "Voice",
        "description": "Solo-Icon — Voice Mental-Mastery",
        "href": "https://vos-journal.web.app/mini/voice/"
      },
      {
        "name": "Game",
        "description": "Solo-Icon — Game Frame/Freedom/Focus/Fire",
        "href": "https://vos-journal.web.app/mini/game/"
      },
      {
        "name": "Tent",
        "description": "Solo-Icon — General's Tent",
        "href": "https://vos-journal.web.app/mini/tent/"
      },
      {
        "name": "Habits",
        "description": "Solo-Icon — Habits (#v2/habits)",
        "href": "https://vos-journal.web.app/mini/habits/"
      },
      {
        "name": "Frame",
        "description": "Frame Map unter vos-journal (gleiche Origin)",
        "href": "https://vos-journal.web.app/mini/game/frame/"
      },
      {
        "name": "Freedom",
        "description": "Freedom Map unter vos-journal",
        "href": "https://vos-journal.web.app/mini/game/freedom/"
      },
      {
        "name": "Focus",
        "description": "Focus Map unter vos-journal",
        "href": "https://vos-journal.web.app/mini/game/focus/"
      },
      {
        "name": "Fire",
        "description": "Fire Map unter vos-journal",
        "href": "https://vos-journal.web.app/mini/game/fire/"
      }
    ]
  }
];

function SettingsScreen({ uid, reminder, onChange, onBack, enablePush, pushState, localReminders, setupContent, reminderAvailable = true, videoSources = [] }) {
  const [videoStatus, setVideoStatus] = useState(null);
  const videoKey = videoSources.join('|');
  useEffect(() => {
    if (!videoSources.length) return undefined;
    let alive = true;
    const refresh = () => countCachedVideos(videoSources).then(status => { if (alive) setVideoStatus(status); });
    refresh();
    const id = window.setInterval(refresh, 3000);
    return () => { alive = false; window.clearInterval(id); };
  }, [videoKey]);
  const [permission, setPermission] = useState(localReminders ? 'default' : reminderSupported() ? Notification.permission : 'unsupported');
  const blocked = permission === 'denied' || permission === 'unsupported';

  const [notice, setNotice] = useState('');

  async function activate() {
    setNotice('');
    try {
      const result = localReminders ? 'granted' : await requestReminderPermission();
      setPermission(result);
      if (result !== 'granted') return;
      await enablePush();
      onChange({ ...reminder, enabled: true });
    } catch (err) {
      setNotice(err?.message || 'Push-Registrierung fehlgeschlagen.');
    }
  }

  function toggle() {
    if (reminder.enabled) return onChange({ ...reminder, enabled: false });
    return activate();
  }

  return (
    <div className="h-full overflow-y-auto">
      <BackHeader label={storeText('Settings', 'Einstellungen')} onBack={onBack} />
      {setupContent && <>
        <div className="px-4 pt-4 pb-1 text-[10px] font-black uppercase tracking-[0.14em]" style={{ color: '#e2001a' }}>Konto & Workout-Sync</div>
        {setupContent}
      </>}
      {videoStatus && videoStatus.total > 0 && <>
        <div className="px-4 pt-4 pb-1 text-[10px] font-black uppercase tracking-[0.14em]" style={{ color: '#e2001a' }}>Offline-Videos</div>
        <div className="px-4 py-3.5 flex items-center justify-between" style={{ background: '#1a1a1a', borderBottom: '1px solid #000' }}>
          <span className="text-sm font-bold" style={{ color: '#fff' }}>Offline bereit</span>
          <span className="text-sm font-black" style={{ color: videoStatus.cached === videoStatus.total ? '#4ade80' : '#fff' }}>{videoStatus.cached} von {videoStatus.total}</span>
        </div>
      </>}
      {reminderAvailable && <>
      <div className="px-4 pt-4 pb-1 text-[10px] font-black uppercase tracking-[0.14em]" style={{ color: '#e2001a' }}>Erinnerung</div>
      <div className="px-4 py-3.5 flex items-center justify-between" style={{ background: '#1a1a1a', borderBottom: '1px solid #000' }}>
        <span className="text-sm font-bold" style={{ color: '#fff' }}>Tägliche Benachrichtigung</span>
        <button
          role="switch"
          aria-checked={reminder.enabled}
          onClick={toggle}
          aria-label="Tägliche Trainingserinnerung"
          disabled={pushState.status === 'registering'}
          className="relative w-12 h-7 rounded-full transition-colors"
          style={{ background: reminder.enabled ? '#e2001a' : '#444' }}
        >
          <span className="absolute top-0.5 w-6 h-6 rounded-full bg-white transition-all" style={{ left: reminder.enabled ? 22 : 2 }} />
        </button>
      </div>
      <div className="px-4 py-3.5 flex items-center justify-between" style={{ background: '#1a1a1a', borderBottom: '1px solid #000' }}>
        <span className="text-sm font-bold" style={{ color: '#fff' }}>Uhrzeit</span>
        <input
          type="time"
          value={reminder.time}
          onChange={e => e.target.value && onChange({ ...reminder, time: e.target.value })}
          className="rounded px-2 py-1 text-sm font-bold"
          style={{ background: '#000', color: '#fff', border: '1px solid #333' }}
        />
      </div>
      <div className="px-4 py-3.5 flex items-center justify-between gap-4" style={{ background: '#1a1a1a', borderBottom: '1px solid #000' }}>
        <div>
          <div className="text-sm font-bold" style={{ color: '#fff' }}>Streak-Warnung</div>
          <div className="mt-1 text-[11px] font-bold" style={{ color: 'var(--dim)' }}>Hinweis ab 2 aktiven Tagen, wenn heute noch offen ist.</div>
        </div>
        <button
          role="switch"
          aria-checked={reminder.streakEnabled}
          onClick={() => onChange({ ...reminder, streakEnabled: !reminder.streakEnabled })}
          aria-label="Streak-Warnung"
          disabled={!reminder.enabled}
          className="relative w-12 h-7 shrink-0 rounded-full transition-colors disabled:opacity-40"
          style={{ background: reminder.streakEnabled ? '#e2001a' : '#444' }}
        >
          <span className="absolute top-0.5 w-6 h-6 rounded-full bg-white transition-all" style={{ left: reminder.streakEnabled ? 22 : 2 }} />
        </button>
      </div>
      <div role="status" className="px-4 pt-3 text-[11px] font-bold" style={{ color: 'var(--dim)' }}>
        {pushState.status === 'registering' ? 'Erinnerung wird eingerichtet …'
          : reminder.enabled && pushState.status === 'ready' ? localReminders ? 'Offline-Erinnerungen für die nächsten 60 Tage auf diesem Gerät geplant.' : 'Dieses Gerät ist für Hintergrund-Push registriert.'
          : reminder.enabled ? 'Erinnerung auf diesem Gerät noch nicht bestätigt.' : 'Erinnerung ausgeschaltet.'}
        {pushState.error && <div>{pushState.error}</div>}
      </div>
      {reminder.enabled && pushState.status !== 'ready' && <button onClick={activate} disabled={pushState.status === 'registering'} className="px-4 pt-3 text-sm underline">Erinnerung auf diesem Gerät aktivieren</button>}
      {notice && <div className="px-4 pt-3 text-[11px] font-bold" style={{ color: '#e2001a' }}>{notice}</div>}
      <div className="px-4 py-3 text-[11px] font-bold" style={{ color: 'var(--dim)' }}>
        {localReminders ? 'Erinnert dich anhand deines Tracks auch ohne Internet und bei geschlossener App. Nach Training, Track- oder Uhrzeitänderung wird der Geräteplan erneuert. Ruhetage bleiben frei.' : blocked
          ? 'Benachrichtigungen sind für diese App blockiert oder nicht verfügbar. Bitte in den Browser-/System-Einstellungen erlauben.'
          : 'Erinnert dich zur gewählten Uhrzeit, wenn du heute noch nicht trainiert hast (nicht an Ruhetagen). Push kommt auch bei geschlossener App an. Dieses Gerät muss angemeldet, registriert und mit dem Internet verbunden sein. Auf dem iPhone die App zum Home-Bildschirm hinzufügen und dort öffnen.'}
      </div>
      </>}
      <details className="mx-4 my-4 rounded-2xl" style={{ background: 'var(--bg2)', border: '1px solid var(--line)' }}>
        <summary className="px-4 py-4 min-h-12 cursor-pointer text-sm font-black text-fit-ink">Mehr Apps</summary>
        <nav aria-label="Weitere VitalOS-Apps" className="px-4 pb-2">
          {VOS_APP_GROUPS.map(group => (
            <section key={group.name} aria-label={group.name}>
              <h3 className="pt-4 pb-2 text-xs font-black uppercase tracking-wide" style={{ color: 'var(--dim)' }}>{group.name}</h3>
              {group.apps.map(app => (
                <a key={app.href} href={app.href} target="_blank" rel="noopener noreferrer"
                  className="min-h-12 py-3 flex items-center justify-between gap-3 text-fit-ink"
                  style={{ borderTop: '1px solid var(--line)' }}>
                  <span><span className="block text-sm font-bold">{app.name}</span>
                    {app.description && <span className="block text-xs mt-1" style={{ color: 'var(--dim)' }}>{app.description}</span>}</span>
                  <span aria-hidden="true">↗</span>
                </a>
              ))}
            </section>
          ))}
        </nav>
      </details>
      {/* Store-Build: Google-Kalender-Anbindung ist im Produkt-Backend nicht eingerichtet (Sackgasse) und nicht deklariert. */}
      {!IS_STORE_BUILD && <CalendarReminderSettings uid={uid} />}
    </div>
  );
}

function dayTrackStatus(program, day) {
  const rest = isRestDay(day);
  const done = program.completedDays?.includes(day);
  const current = day === program.currentDay;
  if (rest) return { rest: true, done: false, current, label: storeText('Rest', 'Ruhetag'), tone: 'rest' };
  if (done) return { rest: false, done: true, current, label: storeText('Done', 'Erledigt'), tone: 'done' };
  if (current) return { rest: false, done: false, current: true, label: storeText('Today', 'Aktuell'), tone: 'current' };
  if (day < program.currentDay) return { rest: false, done: false, current: false, label: storeText('Open', 'Offen'), tone: 'open' };
  return { rest: false, done: false, current: false, label: storeText('Upcoming', 'Geplant'), tone: 'upcoming' };
}

function TrackScreen({ program, week, onWeekChange, onBack, onOpenDay }) {
  const currentWeek = weekOf(program.currentDay);
  const activeWeek = week || currentWeek;
  const days = Array.from({ length: DAYS_PER_WEEK }, (_, i) => (activeWeek - 1) * DAYS_PER_WEEK + i + 1);
  const trainDays = days.filter(day => !isRestDay(day));
  const doneCount = trainDays.filter(day => program.completedDays?.includes(day)).length;
  const weekSeconds = trainDays.reduce((sum, day) => {
    const workout = getVerifiedWorkout(day) || program.workouts?.[day];
    return sum + (workout?.items ? workoutTotalSeconds(workout.items) : 0);
  }, 0);

  return (
    <div className="h-full overflow-y-auto">
      <div className="px-4 py-3 flex items-center gap-3 sticky top-0 z-10" style={{ background: '#111' }}>
        <button onClick={onBack} className="text-[#e2001a] flex items-center gap-1 text-sm font-bold">
          <ChevronLeft size={18} /> Home
        </button>
        <div className="flex-1 text-center text-sm font-black text-fit-ink">{storeText('Track', 'Verlauf')}</div>
        <div style={{ width: 60 }} />
      </div>

      <div className="px-4 py-3" style={{ background: '#0e0e0e', borderBottom: '1px solid #222' }}>
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-black text-fit-ink">{storeText(`Week ${activeWeek}`, `Woche ${activeWeek}`)}</div>
            <div className="text-[11px] font-bold mt-0.5" style={{ color: 'var(--dim)' }}>
              {doneCount}/{trainDays.length} {storeText('sessions', 'Einheiten')}
              {weekSeconds ? ` · ${formatSeconds(weekSeconds)}` : ''}
            </div>
          </div>
          {activeWeek !== currentWeek && (
            <button type="button" onClick={() => onWeekChange(currentWeek)} className="text-[11px] font-bold underline" style={{ color: '#e2001a' }}>
              {storeText('Current week', 'Aktuelle Woche')}
            </button>
          )}
        </div>
        <div className="mt-2 h-1.5 rounded-full overflow-hidden" style={{ background: '#222' }} aria-hidden>
          <div className="h-full rounded-full" style={{ width: `${trainDays.length ? (doneCount / trainDays.length) * 100 : 0}%`, background: '#e2001a' }} />
        </div>
      </div>

      <div className="flex overflow-x-auto" style={{ background: '#0e0e0e' }}>
        {Array.from({ length: PROGRAM_WEEKS }, (_, i) => i + 1).map(w => {
          const weekDays = Array.from({ length: DAYS_PER_WEEK }, (_, i) => (w - 1) * DAYS_PER_WEEK + i + 1).filter(day => !isRestDay(day));
          const weekDone = weekDays.filter(day => program.completedDays?.includes(day)).length;
          const selected = w === activeWeek;
          return (
            <button
              key={w}
              type="button"
              onClick={() => onWeekChange(w)}
              className="relative flex-1 shrink-0 px-2 py-2.5 text-xs font-black uppercase tracking-[0.08em]"
              style={{ color: selected ? '#e2001a' : 'var(--dim)', borderBottom: selected ? '2px solid #e2001a' : '2px solid transparent' }}
              aria-current={selected ? 'true' : undefined}
              aria-label={`Woche ${w}, ${weekDone} von ${weekDays.length} erledigt`}
            >
              <span className="block">W{w}</span>
              <span className="mt-1 flex justify-center gap-0.5" aria-hidden>
                {weekDays.map(day => (
                  <span key={day} className="block h-1 w-1 rounded-full" style={{ background: program.completedDays?.includes(day) ? '#e2001a' : '#333' }} />
                ))}
              </span>
            </button>
          );
        })}
      </div>

      <div>
        {days.map(day => {
          const status = dayTrackStatus(program, day);
          const workout = !status.rest ? (getVerifiedWorkout(day) || program.workouts?.[day]) : null;
          const seconds = workout?.items ? workoutTotalSeconds(workout.items) : 0;
          const doneOn = program.completedOn?.[day];
          const bg = status.tone === 'current' ? '#e2001a' : status.tone === 'done' ? '#1a1515' : '#1a1a1a';
          return (
            <div key={day} className="flex items-stretch" style={{ background: bg, borderBottom: '1px solid #000' }}>
              <button
                type="button"
                onClick={() => !status.rest && onOpenDay(day)}
                disabled={status.rest}
                className="flex-1 px-4 py-3.5 flex items-center gap-3 disabled:cursor-default text-left"
              >
                <span className="w-8 text-center text-sm font-black tabular-nums" style={{ color: '#fff' }}>{dayInWeek(day)}</span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-bold" style={{ color: '#fff' }}>
                    {status.rest ? storeText('Rest Day', 'Ruhetag') : `${storeText('Day', 'Tag')} ${dayInWeek(day)}`}
                  </span>
                  <span className="block text-[11px] font-bold mt-0.5" style={{ color: status.tone === 'current' ? 'rgba(255,255,255,.85)' : 'var(--dim)' }}>
                    {status.label}
                    {!status.rest && seconds ? ` · ${formatSeconds(seconds)}` : ''}
                    {doneOn ? ` · ${doneOn}` : ''}
                  </span>
                </span>
                {status.done && <Check size={16} color="#fff" aria-hidden />}
                {!status.rest && !status.done && <ChevronRight size={16} color={status.tone === 'current' ? '#fff' : '#666'} aria-hidden />}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function DayScreen({ ownVideos = {}, day, workout, onBack, onStart, isFavorite, onToggleFavorite, onOpenExercise }) {
  const totalSeconds = workoutTotalSeconds(workout.items);

  return (
    <div className="h-full overflow-y-auto">
      <div className="px-4 py-3 flex items-center gap-3 sticky top-0 z-10" style={{ background: '#111' }}>
        <button onClick={onBack} className="text-[#e2001a] flex items-center gap-1 text-sm font-bold">
          <ChevronLeft size={18} /> {storeText('Track', 'Verlauf')}
        </button>
        <div className="flex-1 text-center text-sm font-black text-fit-ink">{storeText('Day', 'Tag')} {dayInWeek(day)}</div>
        <div style={{ width: 60 }} />
      </div>

      <div className="py-3 text-center text-sm font-black" style={{ background: '#4a4a4a', color: '#fff' }}>
        Total Workout Time: {formatSeconds(totalSeconds)}
      </div>
      <WorkoutEquipment items={workout.items} />
      <FavoriteWorkoutButton active={isFavorite} onClick={() => onToggleFavorite(workout)} />

      <div>
        {workout.items.map((item, i) => <WorkoutExerciseRow key={i} item={item} ownVideos={ownVideos} onOpen={onOpenExercise} />)}
      </div>

      <button
        onClick={onStart}
        className="w-full py-4 text-center text-sm font-black uppercase tracking-[0.16em] sticky bottom-0"
        style={{ background: '#e2001a', color: '#fff', paddingBottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))' }}
      >
        {storeText('Start Workout', 'Workout starten')}
      </button>
    </div>
  );
}

// Musik anderer Apps (Spotify etc.) darf NIE pausieren — weder beim Öffnen der App noch beim
// Start einer Übung. iOS: Kategorie "ambient" mischt mit laufender Musik; sie muss gesetzt sein,
// BEVOR irgendein Audio (AudioContext, Sprachausgabe) startet. Darum schon beim Laden des Moduls,
// vor jedem Audio-Start und nach jeder Rückkehr in die App (iOS setzt sie dabei gern zurück).
function keepMusicPlaying() {
  try {
    if (typeof navigator !== 'undefined' && navigator.audioSession) navigator.audioSession.type = 'ambient';
  } catch {
    // ältere Browser ohne Audio Session API: nichts zu tun
  }
}
keepMusicPlaying();
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') keepMusicPlaying();
  });
  window.addEventListener('pageshow', keepMusicPlaying);
}

// Audio direkt im Tap auf "Start Workout" freischalten (iOS verlangt eine Nutzergeste), damit der
// Runner danach ohne zweiten Tap loslaufen kann.
let primedAudioContext = null;
let primedSpeech = false;
function primeAudio() {
  try {
    keepMusicPlaying();
    requestWorkoutNotificationPermission();
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass && !primedAudioContext) primedAudioContext = new AudioContextClass();
    primedAudioContext?.resume();
    if ('speechSynthesis' in window && !primedSpeech) {
      const unlock = new SpeechSynthesisUtterance(' ');
      unlock.volume = 0;
      window.speechSynthesis.speak(unlock);
      primedSpeech = true;
    }
  } catch {
    // Audio ist optional — der Timer läuft auch ohne.
  }
}

// Cachebare Datei-Video-URLs eines Workouts (Embeds gehen nicht). Gleiche Auflösung wie im Runner.
function workoutVideoSources(workout, videoUrls = {}, ownVideos = {}) {
  return (workout?.items || [])
    .filter(i => i.type === 'exercise')
    .map(i => videoDescriptor(playbackFor(i, videoUrls, ownVideos).url))
    .filter(v => v?.kind === 'file' && isCacheableVideo(v.src))
    .map(v => v.src);
}

// Genau fünf Timer-Sekunden vor der nächsten Übung. Rest beginnt direkt.
const TRANSITION_SECONDS = 5;
// "30/10 seconds left": langsamer sprechen und entsprechend früher (Sekunden vor der Marke) beginnen.
const HINT_SPEECH_RATE = 1.06;
const HINT_LEAD_SECONDS = 1;
// Übung + Dauer + begin in, danach Countdown im verbleibenden Zeitfenster; bei 1 beginnt die Übung.
// Sprachausgabe darf den Timer weder anhalten noch zurücksetzen.

function needsTransition(items, index) {
  return Boolean(items[index]) && items[index + 1]?.type === 'exercise';
}

// Text der Wechsel-Ansage. Pause: "45 seconds rest". Übung: Name plus Dauer.
// "begin in" nur im Start-Intro (countdown).
// Ohne onend/onerror (keine Stimme, iOS lässt das Ereignis aus) bliebe das
// Intro stehen und der Timer startet nie. Die Grenze ist länger als der Satz;
// ein echtes Ende räumt sie ab.
export function speechEndBudget(text, rate = 1) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean).length || 1;
  return Math.min(12000, Math.max(1200, Math.round((words / 2.2) * 1000 / Math.max(0.5, rate)) + 600));
}

export function armSpeechEnd(utterance, onend, text, rate = 1) {
  let finished = false;
  const done = () => {
    if (finished) return;
    finished = true;
    window.clearTimeout(timer);
    onend?.();
  };
  utterance.onend = done;
  utterance.onerror = done;
  const timer = window.setTimeout(done, speechEndBudget(text, rate));
  return done;
}

function blockSpeech(item, { sideSwitch = false, countdown = false, side = '', spoken = item?.name || '' } = {}) {
  if (sideSwitch && item.type === 'exercise') return countdown ? 'Change directions in' : 'Change directions';
  const secondsLabel = `${item.seconds} ${item.seconds === 1 ? 'second' : 'seconds'}`;
  const text = item.type === 'rest'
    ? `${secondsLabel} rest`
    : `${spoken}${side ? `, ${side}` : ''} for ${secondsLabel}`;
  return countdown ? `${text}, begin in` : text;
}

function workoutTotalSeconds(items) {
  // Nur Übungszeit und reguläre Rest-Blöcke; die Wechsel zählen nicht zur Workout-Dauer.
  return items.reduce((sum, item) => sum + item.seconds, 0);
}

function createRunnerState(workout) {
  return {
    itemIndex: 0,
    remaining: workout.items[0]?.seconds || 0,
    transition: false,
    running: false,
    done: workout.items.length === 0,
    repeatCount: 0,
  };
}

function advanceRunnerState(state, workout) {
  if (!state.running || state.done) return state;
  const remaining = state.remaining - 1;
  if (remaining > 0) return { ...state, remaining };
  if (!state.transition && needsTransition(workout.items, state.itemIndex)) {
    return { ...state, transition: true, remaining: TRANSITION_SECONDS };
  }
  const nextIndex = state.itemIndex + 1;
  if (nextIndex >= workout.items.length) return { ...state, remaining: 0, transition: false, running: false, done: true };
  return { ...state, itemIndex: nextIndex, transition: false, remaining: workout.items[nextIndex].seconds };
}

function RunnerScreen({ workout, onFinish, onBack, onCamera, autoStart = false, ownVideos = {}, contained = false }) {
  const [state, setState] = useState(() => createRunnerState(workout));
  const [abortConfirmationOpen, setAbortConfirmationOpen] = useState(false);
  const completionReported = useRef(false);
  const startedAtRef = useRef(Date.now());
  const runIdRef = useRef(newRunId());
  const announcedStep = useRef(null);
  const lastCountdownCall = useRef(null);
  // Schritt, der durch manuelles Wischen/Tippen/Wiederholen entstanden ist: Name + Dauer werden komplett neu angesagt.
  const manualAnnounceStep = useRef(null);
  const audioContext = useRef(primedAudioContext);
  const speechUnlocked = useRef(primedSpeech);
  // Start-Intro: Willkommen, Equipment und erste Übung; bei der 1 läuft die Zeit.
  const [intro, setIntro] = useState(false);
  const introTimers = useRef([]);
  const introDone = useRef(false);
  const introToken = useRef(0); // macht abgebrochene Intros wirkungslos (speechSynthesis.cancel() feuert onend/onerror)
  const [videoUrls] = useState(loadVideoUrls);
  const [videoError, setVideoError] = useState(false);
  const abortCancelButton = useRef(null);
  const abortConfirmButton = useRef(null);

  function beep(frequency = 880, { duration = 0.18, delay = 0 } = {}) {
    const context = audioContext.current;
    if (!context) return;
    if (context.state !== 'running') {
      // iOS unterbricht den AudioContext z.B. durch Embeds/Anrufe — wieder aufwecken statt still zu bleiben.
      context.resume?.().then(() => { if (context.state === 'running') beep(frequency, { duration, delay }); }).catch(() => {});
      return;
    }
    keepMusicPlaying();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const start = context.currentTime + delay;
    oscillator.frequency.value = frequency;
    oscillator.type = 'square';
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(0.18, start + 0.01);
    gain.gain.setValueAtTime(0.18, start + Math.max(0.01, duration - 0.03));
    gain.gain.linearRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + duration);
  }

  // Ton am Ende von Übung und Rest; kein zusätzlicher Startton.
  // shortBeep ersetzt Countdown-Zahlen ohne Sprachausgabe.
  const shortBeep = () => beep(1000, { duration: 0.12 });
  const endBeep = () => beep(700, { duration: 0.8 });

  // Beste verfügbare Stimme je Sprache: Online-/Premium-Stimmen (Google
  // "Natural", Apple "Enhanced"/"Premium") klingen deutlich weniger blechern
  // als der mechanische Offline-Default. `getVoices()` liefert auf manchen
  // Plattformen erst nach dem `voiceschanged`-Event etwas — Cache einmalig
  // befüllen, nicht pro Ansage neu auflösen.
  const voicesCache = useRef(null);
  // Einmal gewählte Stimme je Sprache festhalten, damit Tempo und Klang während
  // der Session gleich bleiben (sonst wechselt sie, sobald die Liste nachlädt).
  const voicePick = useRef({});
  useEffect(() => {
    if (!('speechSynthesis' in window)) return undefined;
    const synth = window.speechSynthesis;
    const reload = () => { voicesCache.current = synth.getVoices(); voicePick.current = {}; };
    synth.addEventListener?.('voiceschanged', reload);
    return () => synth.removeEventListener?.('voiceschanged', reload);
  }, []);
  function bestVoice(lang) {
    if (!('speechSynthesis' in window)) return null;
    if (voicePick.current[lang]) return voicePick.current[lang];
    const picked = pickVoice(lang);
    if (picked) voicePick.current[lang] = picked;
    return picked;
  }
  function pickVoice(lang) {
    // getVoices() liefert vor dem `voiceschanged`-Event oft [] — dann nicht
    // dauerhaft leer cachen, sonst bleibt die App für die ganze Session auf
    // der blechernen Default-Stimme stehen.
    if (!voicesCache.current || voicesCache.current.length === 0) voicesCache.current = window.speechSynthesis.getVoices();
    const available = voicesCache.current.filter(v => v.lang === lang || v.lang.startsWith(lang.split('-')[0]));
    const exact = available.filter(v => v.lang.toLowerCase() === lang.toLowerCase());
    const voices = exact.length ? exact : available;
    if (voices.length === 0) return null;
    const natural = voices.find(v => /natural|neural|enhanced|premium/i.test(v.name));
    if (natural) return natural;
    const google = voices.find(v => /google/i.test(v.name));
    if (google) return google;
    const expressive = voices.find(v => /samantha|ava|serena|aria|jenny|allison/i.test(v.name));
    if (expressive) return expressive;
    return voices[0];
  }

  function speak(text, lang, { pitch = 1, rate = 1.06, onend, onstart } = {}) {
    keepMusicPlaying();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.pitch = pitch;
    utterance.rate = rate;
    if (onstart) utterance.onstart = onstart;
    if (onend) armSpeechEnd(utterance, onend, text, rate);
    const voice = bestVoice(lang);
    if (voice) utterance.voice = voice;
    window.speechSynthesis.speak(utterance);
  }

  // Zwei direkt aufeinanderfolgende Items mit gleichem Namen = dieselbe
  // Übung für die zweite Seite (z.B. "Side Plank Lifts" zweimal in Folge).
  function isSideSwitch(index) {
    const item = workout.items[index];
    const previous = workout.items[index - 1];
    return item?.type === 'exercise' && previous?.type === 'exercise' && previous.name === item.name;
  }

  // Name + Dauer in einer Utterance, z.B. "I-S-O Reverse Crunches for 30 seconds" bzw. "45 seconds rest".
  // Bei Seitenwechsel ("Side Plank Lifts" → "Side Plank Lifts") wird statt Name + Dauer nur
  // "Change directions" angesagt (User-Vorgabe 2026-10-24).
  // `countdown`: Ansage vor dem Start ("… , begin in"); nur im Start-Intro. Beim Übungswechsel wird ohne "begin in" angesagt.
  // `full`: immer Name + Dauer, auch bei der zweiten Seite (manuelles Überspringen/Wiederholen).
  function announce(item, index, { countdown = false, full = false, side = '', onend } = {}) {
    if (!('speechSynthesis' in window)) { onend?.(); return; }
    window.speechSynthesis.cancel();
    // Zweite Seite: nur "Change directions" statt Name + Dauer (die Übung ist ja dieselbe).
    const text = blockSpeech(item, {
      sideSwitch: !full && index != null && isSideSwitch(index),
      countdown,
      side,
      spoken: item.type === 'rest' ? '' : spokenName(item.name),
    });
    speak(text, 'en-US', { onend });
  }

  // Kurze Ansage genau zum Zeitpunkt (Countdown-Zahl, "go"): läuft noch eine Ansage, wird sie
  // abgebrochen, damit der Takt hält. Ohne Sprachausgabe ersetzt ein kurzer Piep die Zahl.
  function callOut(text, rate = 1.06) {
    if (!('speechSynthesis' in window)) {
      shortBeep();
      return;
    }
    if (window.speechSynthesis.speaking || window.speechSynthesis.pending) window.speechSynthesis.cancel();
    speak(text, 'en-US', { rate });
  }

  // Seite bei einseitigen Übungen (dieselbe Übung zweimal direkt hintereinander): erste Hälfte = linke Seite.
  function firstSideLabel(index) {
    const item = workout.items[index];
    const following = workout.items[index + 1];
    return item?.type === 'exercise' && following?.type === 'exercise' && following.name === item.name ? 'left side' : '';
  }

  function clearIntroTimers() {
    introTimers.current.forEach(window.clearTimeout);
    introTimers.current = [];
  }

  function cancelIntro() {
    introToken.current += 1;
    clearIntroTimers();
    window.speechSynthesis?.cancel();
    introDone.current = false; // beim nächsten Start wieder von vorn
    setIntro(false);
  }

  useEffect(() => {
    if (!abortConfirmationOpen) return undefined;
    abortCancelButton.current?.focus();
    const onKeyDown = event => {
      if (event.key === 'Escape') setAbortConfirmationOpen(false);
      if (event.key === 'Tab' && event.shiftKey && document.activeElement === abortCancelButton.current) {
        event.preventDefault();
        abortConfirmButton.current?.focus();
      } else if (event.key === 'Tab' && !event.shiftKey && document.activeElement === abortConfirmButton.current) {
        event.preventDefault();
        abortCancelButton.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [abortConfirmationOpen]);

  function confirmAbort() {
    setAbortConfirmationOpen(false);
    onBack();
  }

  const abortDialog = abortConfirmationOpen && (
    <div className="absolute inset-0 z-20 flex items-center justify-center p-6" style={{ background: 'rgba(0,0,0,0.78)' }}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="runner-abort-title" aria-describedby="runner-abort-description" className="w-full max-w-sm rounded-2xl p-5" style={{ background: 'var(--bg2)', border: '1px solid var(--line)' }}>
        <h2 id="runner-abort-title" className="text-lg font-black text-fit-ink">Workout abbrechen?</h2>
        <p id="runner-abort-description" className="text-sm mt-2" style={{ color: 'var(--dim)' }}>Der bisherige Fortschritt dieses Workouts wird nicht gespeichert.</p>
        <div className="flex justify-end gap-2 mt-5">
          <button ref={abortCancelButton} type="button" onClick={() => setAbortConfirmationOpen(false)} className="min-h-12 px-4 rounded-xl text-sm font-bold text-fit-ink" style={{ background: 'var(--bg)', border: '1px solid var(--line)' }}>Weiter trainieren</button>
          <button ref={abortConfirmButton} type="button" onClick={confirmAbort} className="min-h-12 px-4 rounded-xl text-sm font-black" style={{ background: '#e2001a', color: '#fff' }}>Abbrechen</button>
        </div>
      </div>
    </div>
  );

  // Welcome → Equipment → kurze Satzpause → Übungsansage + Begin in 5, 4, 3, 2, 1.
  // Bei der 1 startet der Timer, ohne zusätzlichen Startton.
  function startIntro() {
    introDone.current = true;
    const token = (introToken.current += 1);
    const alive = () => token === introToken.current;
    setIntro(true);
    const first = workout.items[0];
    const side = firstSideLabel(0);
    const later = (fn, ms) => introTimers.current.push(window.setTimeout(fn, ms));
    let started = false;

    const go = () => {
      if (!alive() || started) return;
      started = true;
      // Intro hat die erste Übung bereits angesagt → der normale Start-Effekt soll sie nicht doppelt ansagen.
      announcedStep.current = '0:false';
      lastCountdownCall.current = null;
      callOut('1');
      setIntro(false);
      setState(s => ({ ...s, running: true }));
    };
    const exerciseLeadIn = () => {
      if (!alive()) return;
      const beginFiveSeconds = () => {
        if (!alive()) return;
        [5, 4, 3, 2].forEach((n, i) => later(() => callOut(String(n)), (i + 1) * 1000));
        later(go, TRANSITION_SECONDS * 1000);
      };
      if (first) announce(first, 0, { countdown: true, side, onend: beginFiveSeconds });
      else beginFiveSeconds();
    };
    if (!('speechSynthesis' in window)) {
      exerciseLeadIn();
      return;
    }
    window.speechSynthesis.cancel();
    let continued = false;
    const proceed = () => {
      if (continued || !alive()) return;
      continued = true;
      later(exerciseLeadIn, 650);
    };
    const equipment = equipmentSpeech(workout.items);
    const noEquipment = equipment === 'no equipment required for this workout';
    const equipmentLine = noEquipment
      ? "Today's workout will require the following pieces of equipment."
      : `Today's workout will require the following pieces of equipment: ${equipment}.`;
    const welcome = "Welcome to Six Pack Promise.";
    let equipmentScheduled = false;
    const speakNoEquipment = () => {
      if (alive()) speak('No equipment required for this workout.', 'en-US', { onend: proceed });
    };
    const speakEquipment = () => {
      if (!alive() || equipmentScheduled) return;
      equipmentScheduled = true;
      later(() => {
        if (!alive()) return;
        speak(equipmentLine, 'en-US', {
          onend: noEquipment ? () => later(speakNoEquipment, 650) : proceed,
        });
      }, 650);
    };
    speak(welcome, 'en-US', { onend: speakEquipment });
  }

  useEffect(() => {
    if (!state.running && !state.done) return;
    const step = state.done ? 'done' : `${state.itemIndex}:${state.transition}`;
    if (announcedStep.current === step) return;
    const previousStep = announcedStep.current;
    announcedStep.current = step;
    lastCountdownCall.current = null;
    setVideoError(false);
    const manual = manualAnnounceStep.current === step;
    if (manual) manualAnnounceStep.current = null;
    // Ton am Ende jedes Blocks: Übung und Rest. Kein Ton beim Übungsstart.
    const previousIndex = previousStep === null ? -1 : Number(previousStep.split(':')[0]);
    const previousItemEnded = previousStep !== null && !previousStep.endsWith(':true');
    if (previousItemEnded && workout.items[previousIndex]) endBeep();
    if (state.done) {
      if ('speechSynthesis' in window) speak("Great work! You've completed today's workout.", 'en-US');
      return;
    }
    if (state.transition) return;

    const item = workout.items[state.itemIndex];
    if (!item) return;
    if (item.type === 'exercise' && previousStep === `${state.itemIndex - 1}:true`) callOut('1');
    // Nach einem Übergang wurde die Übung bereits angesagt; keine Wiederholung beim Start.
    if (previousStep === `${state.itemIndex - 1}:true`) return;
    announce(item, state.itemIndex, { full: manual });
  }, [state.itemIndex, state.transition, state.running, state.done, state.repeatCount, workout]);

  // Sprachansage "30 seconds left": langsam gesprochen und eine Sekunde früher (bei 31 s Restzeit) gestartet,
  // damit sie ungefähr bei 30 s endet. Nur bei Übungen, die länger als 31 s dauern (sonst wäre es der Start)
  // bei Übungen und Rest, nicht im Wechsel.
  const announcedThirtySecondsStep = useRef(null);
  useEffect(() => {
    const item = workout.items[state.itemIndex];
    const step = `${state.itemIndex}:${state.transition}`;
    if (!state.running || state.transition || !item || item.seconds <= HINT_LEAD_SECONDS + 30) return;
    if (state.remaining !== HINT_LEAD_SECONDS + 30) {
      if (state.remaining > HINT_LEAD_SECONDS + 30) announcedThirtySecondsStep.current = null;
      return;
    }
    if (announcedThirtySecondsStep.current === step) return;
    announcedThirtySecondsStep.current = step;
    speak('30 seconds left', 'en-US', { rate: HINT_SPEECH_RATE });
  }, [state.itemIndex, state.transition, state.remaining, state.running, workout]);

  // "10 seconds left" während Übung und Rest (nicht im Wechsel), eine Sekunde früher
  // (bei 11 s Restzeit) — Zeit genug, den letzten Rep anzusetzen statt vom Ende überrascht zu werden.
  const announcedTenSecondsStep = useRef(null);
  useEffect(() => {
    const item = workout.items[state.itemIndex];
    const step = `${state.itemIndex}:${state.transition}`;
    if (!state.running || state.transition || !item || item.seconds <= HINT_LEAD_SECONDS + 10) return;
    if (state.remaining !== HINT_LEAD_SECONDS + 10) {
      if (state.remaining > HINT_LEAD_SECONDS + 10) announcedTenSecondsStep.current = null;
      return;
    }
    if (announcedTenSecondsStep.current === step) return;
    announcedTenSecondsStep.current = step;
    speak('10 seconds left', 'en-US', { rate: HINT_SPEECH_RATE });
  }, [state.itemIndex, state.transition, state.remaining, state.running, workout]);

  // Ansage und Countdown teilen sich dasselbe feste Fünf-Sekunden-Fenster.
  // Erst verständlich den Namen sprechen, danach die Zahlen gleichmäßig im Restfenster.
  useEffect(() => {
    if (!state.running || !state.transition || state.done) return undefined;
    const nextIndex = state.itemIndex + 1;
    const nextItem = workout.items[nextIndex];
    if (!nextItem) return undefined;
    const deadline = Date.now() + state.remaining * 1000;
    let cancelled = false;
    const timers = [];
    const countdown = () => {
      if (cancelled) return;
      const available = deadline - Date.now();
      if (available <= 0) return;
      const count = Math.min(4, Math.floor(available / 350));
      if (!count) return;
      const spacing = available / count;
      const rate = Math.min(2, Math.max(1.06, 550 / spacing));
      [5, 4, 3, 2].slice(4 - count).forEach((number, index) => {
        timers.push(window.setTimeout(() => {
          if (!cancelled && Date.now() < deadline) callOut(String(number), rate);
        }, index * spacing));
      });
    };
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const text = blockSpeech(nextItem, {
        sideSwitch: isSideSwitch(nextIndex), countdown: true, spoken: spokenName(nextItem.name),
      });
      speak(text, 'en-US', { rate: 1.2, onend: countdown });
    } else countdown();
    return () => { cancelled = true; timers.forEach(window.clearTimeout); };
  }, [state.itemIndex, state.transition, state.running, state.done, state.repeatCount, workout]);

  // Dauerhafte Benachrichtigung nur ab echtem Timerstart; das Intro darf keinen
  // vorläufigen Hinweis für Übung 1 erzeugen, der beim Start doppelt erscheint.
  // Aktualisiert bei Übungswechsel, nicht jede Sekunde (Akku, kein Flackern).
  const notifiedRunnerStep = useRef(null);
  useEffect(() => {
    if (!state.running || state.done) {
      if (!state.running) notifiedRunnerStep.current = null;
      return;
    }
    const step = `${state.itemIndex}:${state.transition}`;
    if (notifiedRunnerStep.current === step) return;
    notifiedRunnerStep.current = step;
    const item = workout.items[state.itemIndex];
    const following = workout.items[state.itemIndex + 1];
    if (!item) return;
    const nextName = following ? ` · Danach: ${following.type === 'rest' ? 'Pause' : following.name}` : '';
    const label = state.transition ? `Wechsel → ${following?.name ?? ''}` : item.type === 'rest' ? `Pause · ${item.seconds} s` : `${item.name} · ${item.seconds} s`;
    const position = `${workout.items.slice(0, state.itemIndex + 1).filter(i => i.type === 'exercise').length}/${workout.items.filter(i => i.type === 'exercise').length}`;
    showWorkoutNotification({
      title: `6Pack läuft · Übung ${position}`,
      body: `${label}${state.transition ? '' : nextName}`,
    });
  }, [state.itemIndex, state.transition, state.running, state.done, workout]);

  useEffect(() => { if (state.done) clearWorkoutNotification(); }, [state.done]);
  useEffect(() => () => { clearWorkoutNotification(); }, []);

  useEffect(() => () => {
    introToken.current += 1;
    // StrictMode spielt den Start-Effekt ein zweites Mal. Das abgebrochene
    // Intro muss neu beginnen, sonst bleibt der Timer auf der ersten Übung stehen.
    introDone.current = false;
    introTimers.current.forEach(window.clearTimeout);
    introTimers.current = [];
    window.speechSynthesis?.cancel();
    // Der vorab freigeschaltete AudioContext gehört dem Modul (primeAudio) und wird beim nächsten Workout
    // wiederverwendet — schließen würde dort alle Töne stumm machen.
    if (audioContext.current !== primedAudioContext) audioContext.current?.close();
  }, []);

  // Bildschirm während des Workouts anlassen (Screen Wake Lock API). Der Lock
  // fällt bei App-/Tab-Wechsel automatisch weg → bei Rückkehr neu anfordern.
  useEffect(() => {
    if (state.done || !('wakeLock' in navigator)) return undefined;
    let lock = null;
    let cancelled = false;
    async function acquire() {
      if (document.visibilityState !== 'visible' || (lock && !lock.released)) return;
      try {
        const acquired = await navigator.wakeLock.request('screen');
        if (cancelled) acquired.release();
        else lock = acquired;
      } catch {
        // z.B. Energiesparmodus — dann geht der Screen eben nach System-Timeout aus.
      }
    }
    acquire();
    document.addEventListener('visibilitychange', acquire);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', acquire);
      lock?.release();
    };
  }, [state.done, state.running]);

  // iOS can suspend Web Audio and speech while the app is obscured. Restore them
  // when it becomes visible again; the workout clock remains wall-clock based.
  useEffect(() => {
    if ((!state.running && !intro) || state.done) return undefined;
    const restoreAudio = () => {
      if (document.visibilityState !== 'visible') return;
      keepMusicPlaying();
      if (audioContext.current?.state === 'suspended') audioContext.current.resume?.().catch(() => {});
      window.speechSynthesis?.resume?.();
    };
    document.addEventListener('visibilitychange', restoreAudio);
    window.addEventListener('pageshow', restoreAudio);
    return () => {
      document.removeEventListener('visibilitychange', restoreAudio);
      window.removeEventListener('pageshow', restoreAudio);
    };
  }, [state.running, state.done, intro]);

  useEffect(() => {
    if (!state.running || state.done) return undefined;
    // Zeit aus der Uhr ableiten: wird der Timer gedrosselt (iOS, Sperrbildschirm, schwere
    // Iframes), holt der nächste Tick die verpassten Sekunden nach, statt stehen zu bleiben.
    let lastTick = Date.now();
    const interval = window.setInterval(() => {
      const now = Date.now();
      const steps = Math.max(1, Math.floor((now - lastTick) / 1000));
      lastTick += steps * 1000;
      setState(s => {
        let next = s;
        for (let i = 0; i < steps; i += 1) next = advanceRunnerState(next, workout);
        return next;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [state.running, state.done, workout]);

  useEffect(() => {
    if (state.done && !completionReported.current) {
      completionReported.current = true;
      onFinish({ startedAt: startedAtRef.current, runId: runIdRef.current });
    }
  }, [state.done, onFinish]);

  const current = workout.items[state.itemIndex];
  const next = workout.items[state.itemIndex + 1];
  const exercisePositions = workout.items
    .map((item, index) => item.type === 'exercise' ? index : -1)
    .filter(index => index >= 0);
  const activeExercisePosition = Math.max(0, exercisePositions.filter(index => index <= state.itemIndex).length - 1);
  const swipeStart = useRef(null);

  function goToExercise(position) {
    const itemIndex = exercisePositions[position];
    if (itemIndex == null || itemIndex === state.itemIndex) return;
    if (intro) cancelIntro();
    window.speechSynthesis?.cancel();
    manualAnnounceStep.current = state.running ? `${itemIndex}:false` : null;
    announcedStep.current = null;
    announcedThirtySecondsStep.current = null;
    announcedTenSecondsStep.current = null;
    lastCountdownCall.current = null;
    setVideoError(false);
    setState(s => ({ ...s, itemIndex, remaining: workout.items[itemIndex].seconds, transition: false, done: false }));
  }

  function handleSwipeStart(event) {
    if (event.touches.length !== 1) { swipeStart.current = null; return; }
    swipeStart.current = { x: event.touches[0].clientX, y: event.touches[0].clientY };
  }

  function handleSwipeEnd(event) {
    if (!swipeStart.current || !event.changedTouches.length) return;
    const start = swipeStart.current;
    swipeStart.current = null;
    const dx = event.changedTouches[0].clientX - start.x;
    const dy = event.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) < 55 || Math.abs(dx) < Math.abs(dy) * 1.25) return;
    goToExercise(activeExercisePosition + (dx < 0 ? 1 : -1));
  }

  const exerciseNavigator = exercisePositions.length > 1 && (
    <div className="flex items-center justify-center gap-2 mt-3" aria-label="Übungsnavigation">
      {exercisePositions.map((itemIndex, position) => (
        <button
          key={`${itemIndex}-${position}`}
          type="button"
          onClick={() => goToExercise(position)}
          aria-label={`Zu Übung ${position + 1}: ${workout.items[itemIndex].name}`}
          aria-current={position === activeExercisePosition ? 'step' : undefined}
          className="rounded-full p-1.5"
          style={{ touchAction: 'manipulation' }}
        >
          <span className="block rounded-full transition-all" style={{ width: position === activeExercisePosition ? 18 : 7, height: 7, background: position === activeExercisePosition ? '#e2001a' : 'var(--line)' }} />
        </button>
      ))}
    </div>
  );
  const videoExercise = state.transition ? next : current;
  const playback = videoExercise?.type === 'exercise' ? playbackFor(videoExercise, videoUrls, ownVideos) : { url: '', clip: null };
  const selectedVideoUrl = playback.url;
  const videoClip = playback.clip;
  const video = videoDescriptor(selectedVideoUrl);
  const remoteVideoUrl = video?.src;
  const videoRef = useRef(null);
  const [cachedVideo, setCachedVideo] = useState({ url: '', blob: '' });
  useEffect(() => { setVideoError(false); }, [remoteVideoUrl]);
  const [checkedVideo, setCheckedVideo] = useState('');
  // Cache zuerst: Ist die Datei gecacht, geht der Runner nie ans Netz. Die Cache-Abfrage dauert Millisekunden;
  // erst danach (nicht gecacht / Fehler) wird die Netz-URL als Quelle gesetzt. Video darf den Runner nie aufhalten.
  useEffect(() => {
    if (video?.kind !== 'file' || !isCacheableVideo(remoteVideoUrl)) return undefined;
    let cancelled = false;
    let blob = '';
    getCachedVideoBlobUrl(remoteVideoUrl).then(next => {
      if (cancelled || !next) { if (next) URL.revokeObjectURL(next); if (!cancelled) setCheckedVideo(remoteVideoUrl); return; }
      blob = next;
      setCachedVideo({ url: remoteVideoUrl, blob: next });
      setCheckedVideo(remoteVideoUrl);
    }).catch(() => { if (!cancelled) setCheckedVideo(remoteVideoUrl); });
    return () => { cancelled = true; if (blob) URL.revokeObjectURL(blob); };
  }, [remoteVideoUrl, video?.kind]);
  const cacheLookupPending = video?.kind === 'file' && isCacheableVideo(remoteVideoUrl) && checkedVideo !== remoteVideoUrl;
  const videoUrl = video?.kind === 'file' && cachedVideo.url === remoteVideoUrl && cachedVideo.blob ? cachedVideo.blob : (cacheLookupPending ? '' : remoteVideoUrl);
  // Loop startet automatisch (stumm); play() nach Quellwechsel, falls autoPlay allein nicht greift.
  useEffect(() => {
    const el = videoRef.current;
    if (el) el.play?.().catch(() => {});
  }, [videoUrl, state.itemIndex]);

  function toggleRunning() {
    if (intro) {
      // Tippen während des Intros = abbrechen (wie Pause)
      cancelIntro();
      return;
    }
    if (!state.running) {
      window.speechSynthesis?.cancel();
      // iOS Safari: Töne/Ansagen mit laufender Musik (Spotify etc.) mischen,
      // statt sie zu stoppen. Ohne das übernimmt Web Audio die Audio-Session.
      keepMusicPlaying();
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass && !audioContext.current) audioContext.current = new AudioContextClass();
      audioContext.current?.resume();
      // iOS Safari gibt Sprachausgabe erst frei, wenn speak() direkt im Tap
      // aufgerufen wurde — die eigentlichen Ansagen laufen aber im useEffect.
      if ('speechSynthesis' in window && !speechUnlocked.current) {
        const unlock = new SpeechSynthesisUtterance(' ');
        unlock.volume = 0;
        window.speechSynthesis.speak(unlock);
        speechUnlocked.current = true;
      }
    } else {
      window.speechSynthesis?.cancel();
      if ('speechSynthesis' in window) {
        speak('Vom vielen Pausieren hat noch niemand ein Sixpack bekommen.', 'de-DE', { rate: 1 });
      }
    }
    // Erster Start des Workouts: erst das Intro (Willkommen, erste Übung, 3-2-1), dann läuft die Zeit.
    if (!state.running && !introDone.current && state.itemIndex === 0 && !state.transition) {
      startIntro();
      return;
    }
    setState(s => ({ ...s, running: !s.running }));
  }

  // Der Tap auf "Start Workout" hat das Workout schon gewollt: Intro + Zeit starten ohne zweiten Tap.
  useEffect(() => {
    if (!autoStart || introDone.current) return undefined;
    toggleRunning();
    return undefined;
  }, []);

  function repeatCurrent() {
    const exercise = workout.items[state.itemIndex];
    if (!exercise) return;
    if (intro) cancelIntro();
    window.speechSynthesis?.cancel();
    manualAnnounceStep.current = `${state.itemIndex}:false`;
    announcedStep.current = null;
    announcedThirtySecondsStep.current = null;
    announcedTenSecondsStep.current = null;
    lastCountdownCall.current = null;
    setState(s => ({
      ...s,
      remaining: exercise.seconds,
      transition: false,
      running: true,
      done: false,
      repeatCount: s.repeatCount + 1,
    }));
  }

  const exerciseVideo = (
    videoExercise?.type === 'exercise' && (
        <div className="mt-4 flex-1 min-h-0 flex flex-col">
          <div className="flex-1 min-h-0 rounded-2xl overflow-hidden flex items-center justify-center text-center" style={{ background: '#111', border: '1px solid var(--line)' }}>
            {videoUrl && !videoError ? (
              video.kind === 'embed' ? <iframe key={videoUrl} src={videoUrl} title={`Übungsvideo: ${videoExercise.name}`} className="w-full h-full border-0" allow="encrypted-media; fullscreen; picture-in-picture" allowFullScreen /> : <video key={`${remoteVideoUrl}:${videoClip?.start ?? ''}:${videoClip?.end ?? ''}`} ref={videoRef} src={videoUrl} autoPlay muted loop={!videoClip} playsInline preload="auto" controls className="w-full h-full object-contain" onError={() => setVideoError(true)} {...clipLoopHandlers(videoClip)} />
            ) : (
              <span className="text-xs px-4" style={{ color: 'var(--dim)' }}>
                {videoError ? 'Video konnte nicht geladen werden.' : 'Noch kein Video für diese Übung hinterlegt.'}
              </span>
            )}
          </div>
          {video?.kind === 'embed' && selectedVideoUrl && (
            <a href={selectedVideoUrl} target="_blank" rel="noopener noreferrer" className="block text-xs font-bold mt-2 text-center" style={{ color: 'var(--dim)' }}>
              Video lässt sich nicht abspielen? In neuem Tab öffnen
            </a>
          )}
        </div>
      )
  );

  if (state.done || !current) {
    return (
      <div className="p-6 text-center">
        <Check size={32} color="#e2001a" className="mx-auto mb-3" />
        <div className="text-lg font-black text-fit-ink">Workout fertig</div>
        {onCamera && (
          <button onClick={onCamera} className="mt-5 min-h-12 px-6 rounded-2xl text-sm font-black inline-flex items-center justify-center gap-2" style={{ background: '#e2001a', color: '#fff' }}>
            <Camera size={18} /> Foto aufnehmen
          </button>
        )}
        <button onClick={onBack} className={`${onCamera ? 'mt-3 block mx-auto text-fit-ink' : 'mt-5'} min-h-12 px-6 rounded-2xl text-sm font-black`} style={onCamera ? { background: 'var(--bg2)', border: '1px solid var(--line)' } : { background: '#e2001a', color: '#fff' }}>
          Zurück
        </button>
      </div>
    );
  }

  const isRest = current.type === 'rest';
  const pauseButton = (
    <button type="button" onClick={toggleRunning}
      className="min-h-12 px-4 rounded-2xl text-sm font-black text-fit-ink"
      style={{ background: 'var(--bg2)', border: '1px solid var(--line)' }}>
      {state.running || intro ? 'Pausieren' : 'Fortsetzen'}
    </button>
  );
  const repeatButton = (
    <button
      type="button"
      onClick={repeatCurrent}
      aria-label={isRest ? 'Pause von vorn starten' : `Übung ${current.name} wiederholen`}
      title={isRest ? 'Pause von vorn starten' : 'Aktuelle Übung von vorn starten'}
      className="min-h-12 px-3 rounded-2xl flex items-center gap-1.5 text-xs font-black text-fit-ink"
      style={{ background: 'var(--bg2)', border: '1px solid var(--line)' }}
    >
      <RotateCcw size={15} strokeWidth={2.5} /> Wiederholen
    </button>
  );

  if (state.transition) {
    return placeRunner(
      <div {...runnerFrameProps(contained)} onTouchStart={handleSwipeStart} onTouchEnd={handleSwipeEnd}>
        <button onClick={() => setAbortConfirmationOpen(true)} className="text-[#e2001a] flex items-center gap-1 text-sm font-bold mb-6 self-start">
          <ChevronLeft size={18} /> Abbrechen
        </button>
        <div className="text-center">
          <div className="text-[11px] font-black uppercase tracking-[0.2em]" style={{ color: '#e2001a' }}>Wechsel</div>
          <div className="text-sm font-bold mt-2" style={{ color: 'var(--dim)' }}>Als Nächstes</div>
          <div className="text-2xl font-black text-fit-ink mt-1">{next?.name}</div>
          {exerciseNavigator}
        </div>
        {exerciseVideo}
        <div className="flex justify-center gap-2 mt-6">
          {pauseButton}
          {repeatButton}
        </div>
        {abortDialog}
      </div>,
      contained
    );
  }

  return placeRunner(
    <div {...runnerFrameProps(contained)} onTouchStart={handleSwipeStart} onTouchEnd={handleSwipeEnd}>
      <button onClick={() => setAbortConfirmationOpen(true)} className="text-[#e2001a] flex items-center gap-1 text-sm font-bold mb-3 self-start">
        <ChevronLeft size={18} /> Abbrechen
      </button>

      <div className="text-center">
        <div className="text-[11px] font-black uppercase tracking-[0.2em]" style={{ color: '#e2001a' }}>
          {isRest ? storeText('Rest', 'Pause') : `Übung ${workout.items.slice(0, state.itemIndex + 1).filter(i => i.type === 'exercise').length}`}
        </div>
        <div className="text-2xl font-black text-fit-ink mt-2">{current.name}</div>
        <div className="text-5xl font-black tabular-nums text-fit-ink mt-4">{formatSeconds(state.remaining)}</div>
        {exerciseNavigator}
      </div>

      {exerciseVideo}

      {next && (
        <div className="text-center text-[11px] font-bold mt-3" style={{ color: 'var(--dim)' }}>
          Als Nächstes: {next.name}
        </div>
      )}

      <div className="flex justify-center gap-2 mt-3">
        {pauseButton}
          {repeatButton}
      </div>
      {abortDialog}
    </div>,
    contained
  );
}

// Runner füllt den ganzen sichtbaren Bildschirm (kein Scrollen): Video nimmt den Restplatz.
// Per Portal an document.body, damit er auch in der Fitness-Einbettung (transformierte Eltern) wirklich
// den ganzen Bildschirm belegt. In der VitalOS-Shell (contained) bleibt er im Baum, damit
// --sixpack-top/--sixpack-nav gelten, und unter der Shell-Navigation (Tab-Leiste z-60, Sidebar z-50).
// Volle Viewport-Fläche, Safe Area nur als Innenabstand (border-box, Hintergrund läuft darunter).
const SCREEN_FRAME = {
  boxSizing: 'border-box',
  width: '100%',
  maxWidth: 'none',
  height: '100dvh',
  minHeight: '100dvh',
  margin: 0,
  background: '#0a0a0a',
  paddingTop: 'env(safe-area-inset-top, 0px)',
  paddingRight: 'env(safe-area-inset-right, 0px)',
  paddingBottom: 'env(safe-area-inset-bottom, 0px)',
  paddingLeft: 'env(safe-area-inset-left, 0px)',
};

const RUNNER_FRAME = 'fixed inset-0 z-[100] flex flex-col overflow-hidden';
const RUNNER_FRAME_STYLE = {
  boxSizing: 'border-box',
  width: '100%',
  maxWidth: 'none',
  background: 'var(--bg, #0a0a0a)',
  paddingTop: 'calc(env(safe-area-inset-top, 0px) + 12px)',
  paddingRight: 'calc(env(safe-area-inset-right, 0px) + 20px)',
  paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 12px)',
  paddingLeft: 'calc(env(safe-area-inset-left, 0px) + 20px)',
};

// Shell-Tab-Leiste ist z-60, ihr Sheet z-56, die Desktop-Sidebar z-50.
// 40 bleibt darunter, füllt aber die Breite zwischen Rahmenoberkante und Tab-Leiste.
function runnerFrameProps(contained) {
  if (!contained) return { className: RUNNER_FRAME, style: RUNNER_FRAME_STYLE, 'data-no-swipe': 'true' };
  return {
    'data-no-swipe': 'true',
    className: 'fixed inset-x-0 flex w-full max-w-none flex-col overflow-hidden',
    style: {
      ...RUNNER_FRAME_STYLE,
      top: 'var(--sixpack-top, 0px)',
      bottom: 'var(--sixpack-nav, 0px)',
      left: 0,
      right: 0,
      zIndex: 40,
      width: '100%',
      maxWidth: 'none',
    },
  };
}

function placeRunner(node, contained) {
  if (contained) return node;
  return createPortal(node, document.body);
}

// Fitness bekommt ein HIIT-ABS-Element; die einzelnen Moves bleiben dessen Detaildaten.
function coreHiitActivity(items, runId) {
  const exercises = items
    .filter(item => item.type === 'exercise')
    .map(({ name, seconds }) => ({ name, seconds: Number(seconds) || 0 }));
  return {
    slot: 'hiit-abs',
    runId,
    type: 'hiit',
    muscleTarget: 'core',
    muscles: ['core'],
    primaryMuscles: [],
    duration: Math.max(1, Math.round(workoutTotalSeconds(items) / 60)),
    label: 'HIIT ABS',
    exercises,
  };
}

export default function SixPackPromiseCard({ onSubNav, coachingNotes = [], uid, onWorkoutComplete, loadRemoteProgram, saveRemoteProgram, enablePush, localReminders, setupContent, embedded = false, standaloneEat = false, route = '', onRouteChange, onNavigate }) {
  const [program, setProgram] = useState(() => loadProgram());
  const [favorites, setFavorites] = useState(loadFavorites);
  const [ownVideos, setOwnVideos] = useState({});
  const [videoSource, setVideoSource] = useState(null);
  useEffect(() => { setVideoSource(null); }, [uid]);
  const [adhocReturnScreen, setAdhocReturnScreen] = useState('shuffle');

  useEffect(() => {
    let stop;
    try {
      stop = watchExerciseVideos(next => setOwnVideos(next || {}));
    } catch {
      return undefined;
    }
    return typeof stop === 'function' ? stop : undefined;
  }, [uid]);

  // App bleibt auf dem iPhone oft über Nacht offen → beim Zurückkehren und
  // jede Minute auf den neuen Kalendertag nachziehen (Ruhetag abschließen).
  useEffect(() => {
    const sync = () => setProgram(p => syncProgramToDate(p));
    document.addEventListener('visibilitychange', sync);
    const interval = window.setInterval(sync, 60_000);
    return () => {
      document.removeEventListener('visibilitychange', sync);
      window.clearInterval(interval);
    };
  }, []);
  // Fortschritt pro User in Firestore: nach Login einmal laden + mergen, danach
  // jede Änderung (entprellt) zurückschreiben. Ohne Host-Callbacks nur lokal.
  const remoteReady = useRef(null);
  useEffect(() => {
    remoteReady.current = null;
    if (!uid || uid === 'local' || !loadRemoteProgram) return undefined;
    let cancelled = false;
    loadRemoteProgram(uid)
      .then(remote => {
        if (cancelled) return;
        remoteReady.current = uid;
        // Also publish an unchanged local Track when this account has no remote
        // document yet, so the calendar can plan immediately after connecting.
        setProgram(p => ({ ...syncProgramToDate(mergePrograms(p, remote)) }));
      })
      .catch(err => console.warn('[sixpack] Programm laden fehlgeschlagen:', err));
    return () => { cancelled = true; };
  }, [uid, loadRemoteProgram]);

  useEffect(() => {
    if (!saveRemoteProgram || remoteReady.current !== uid) return undefined;
    const timer = window.setTimeout(() => {
      Promise.resolve(saveRemoteProgram(uid, program)).catch(err => console.warn('[sixpack] Programm speichern fehlgeschlagen:', err));
    }, 800);
    return () => window.clearTimeout(timer);
  }, [program, uid, saveRemoteProgram]);

  const bootRoute = screenFromRoute(route);
  const [screen, setScreen] = useState(() => (embedded || route ? initialEmbeddedScreen(route) : 'home'));
  const [viewDay, setViewDay] = useState(() => bootRoute.day);
  const [trackWeek, setTrackWeek] = useState(() => bootRoute.week || weekOf(bootRoute.day || 1));
  const routeMirror = useRef(normalizeRoute(route));
  // Store-Build ohne Push-/Offline-Erinnerung des Hosts: kein Schalter, der nur eine Fehlermeldung liefert.
  const reminderAvailable = !IS_STORE_BUILD || Boolean(enablePush || localReminders);
  const hasSettings = reminderAvailable || Boolean(setupContent);
  const [adhocWorkout, setAdhocWorkout] = useState(null);
  const [viewExerciseId, setViewExerciseId] = useState(() => bootRoute.exerciseId);
  const [viewExerciseItem, setViewExerciseItem] = useState(() => (bootRoute.exerciseId ? { exerciseId: bootRoute.exerciseId } : null));
  const [exerciseReturnScreen, setExerciseReturnScreen] = useState(() => bootRoute.returnScreen || 'learn');
  const exerciseTrigger = useRef(null);
  const [viewNoteId, setViewNoteId] = useState(() => bootRoute.noteId);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    window.localStorage.setItem(SIXPACK_PROGRAM_KEY, JSON.stringify(program));
    return undefined;
  }, [program]);

  function toggleFavorite(workout) {
    const id = workoutFavoriteId(workout);
    const next = favorites.some(favorite => favorite.id === id)
      ? favorites.filter(favorite => favorite.id !== id)
      : [...favorites, {
        id,
        label: workout.day ? `Woche ${weekOf(workout.day)} · Tag ${dayInWeek(workout.day)}` : 'Shuffle Workout',
        workout: { ...workout, items: workout.items.map(item => ({ ...item })) },
      }];
    window.localStorage.setItem(SIXPACK_FAVORITES_KEY, JSON.stringify(next));
    setFavorites(next);
  }

  function removeFavorite(id) {
    const next = favorites.filter(favorite => favorite.id !== id);
    window.localStorage.setItem(SIXPACK_FAVORITES_KEY, JSON.stringify(next));
    setFavorites(next);
  }

  function getWorkout(day) {
    if (program.workouts[day]) return program.workouts[day];
    const workout = generateDayWorkout(day);
    setProgram(p => ({ ...p, workouts: { ...p.workouts, [day]: workout } }));
    return workout;
  }

  function publishRoute(next) {
    // Nur Hosts mit onRouteChange (Standalone-Root / Shell-Embed) schreiben die URL.
    // Legacy onSubNav ohne Route-Prop bleibt beim bisherigen Hash (z. B. #sixpack?skill=…).
    if (!onRouteChange) return;
    const value = normalizeRoute(next);
    if (value === routeMirror.current) return;
    routeMirror.current = value;
    onRouteChange(value);
  }

  function showScreen(next, explicitRoute, patch = {}) {
    const nextDay = patch.viewDay !== undefined ? patch.viewDay : viewDay;
    const nextWeek = patch.trackWeek !== undefined ? patch.trackWeek : trackWeek;
    const nextExerciseId = patch.viewExerciseId !== undefined ? patch.viewExerciseId : viewExerciseId;
    const nextNoteId = patch.viewNoteId !== undefined ? patch.viewNoteId : viewNoteId;
    const nextReturn = patch.exerciseReturnScreen !== undefined ? patch.exerciseReturnScreen : exerciseReturnScreen;
    if (patch.viewDay !== undefined) setViewDay(patch.viewDay);
    if (patch.trackWeek !== undefined) setTrackWeek(patch.trackWeek);
    if (patch.viewExerciseId !== undefined) setViewExerciseId(patch.viewExerciseId);
    if (patch.viewExerciseItem !== undefined) setViewExerciseItem(patch.viewExerciseItem);
    if (patch.exerciseReturnScreen !== undefined) setExerciseReturnScreen(patch.exerciseReturnScreen);
    if (patch.viewNoteId !== undefined) setViewNoteId(patch.viewNoteId);
    setScreen(next);
    if (next === 'runner') return; // kein Hash mitten im Workout
    if (!onRouteChange && !embedded) return;
    const nextRoute = explicitRoute !== undefined ? explicitRoute : routeFromState({
      screen: next, viewDay: nextDay, trackWeek: nextWeek, viewExerciseId: nextExerciseId, viewNoteId: nextNoteId, exerciseReturnScreen: nextReturn,
    });
    publishRoute(nextRoute);
  }

  function applyParsedRoute(parsed) {
    if (parsed.routeKind === 'skills') {
      setScreen('learn');
      return;
    }
    if (parsed.day) {
      getWorkout(parsed.day);
      setViewDay(parsed.day);
      setTrackWeek(weekOf(parsed.day));
      setAdhocWorkout(null);
    }
    if (parsed.week) setTrackWeek(parsed.week);
    if (parsed.exerciseId) {
      setViewExerciseId(parsed.exerciseId);
      setViewExerciseItem({ exerciseId: parsed.exerciseId });
      setExerciseReturnScreen(parsed.returnScreen || 'learn');
    }
    if (parsed.noteId) setViewNoteId(parsed.noteId);
    if (parsed.routeKind === 'track' && !parsed.week) setTrackWeek(weekOf(program.currentDay));
    setScreen(parsed.screen);
  }

  function handleNav(id) {
    if (id === 'eat' && !standaloneEat && (embedded || onNavigate)) {
      onNavigate?.('fuel');
      return;
    }
    if (id === 'track') {
      const week = weekOf(program.currentDay);
      showScreen('track', `track/${week}`, { trackWeek: week });
      return;
    }
    showScreen(id);
  }

  useEffect(() => {
    if (!onRouteChange && !embedded) return undefined;
    const incoming = normalizeRoute(route);
    if (incoming === routeMirror.current) return undefined;
    routeMirror.current = incoming;
    applyParsedRoute(screenFromRoute(incoming));
    return undefined;
  }, [route, embedded, onRouteChange]);

  function openDay(day) {
    getWorkout(day);
    setAdhocWorkout(null);
    showScreen('day', `day/${day}`, { viewDay: day, trackWeek: weekOf(day) });
  }

  // Track-View: Antippen macht den Tag zum aktuellen und zeigt dessen Übungsliste.
  function openTrackDay(day) {
    if (day !== program.currentDay) setProgram(p => setTrackerDay(p, day, isRestDay(day), localDate()));
    openDay(day);
  }

  function goHome() {
    showScreen('home', '');
  }

  function goTrack(week = trackWeek || weekOf(program.currentDay)) {
    showScreen('track', `track/${week}`, { trackWeek: week });
  }

  const reminder = getReminder(program);
  function changeReminder(next) {
    setProgram(p => ({ ...p, settings: { ...p.settings, reminder: next }, updatedAt: Date.now() }));
  }

  // Bestehende Einstellungen migrieren und Geräte-Token nach Login/Netzrückkehr
  // erneuern. Kein Timer-Fallback: ein App-Start ist keine Push-Zustellung.
  const [pushState, setPushState] = useState({ status: 'idle', error: '' });
  const pushAttempt = useRef(null);
  const reminderProgram = useRef(program);
  reminderProgram.current = program;
  const registerPush = useCallback(() => {
    if (localReminders) {
      setPushState({ status: 'registering', error: '' });
      const snapshot = reminderProgram.current;
      return localReminders.sync({ ...snapshot, settings: { ...snapshot.settings, reminder: { ...getReminder(snapshot), enabled: true } } }, true)
        .then(() => setPushState({ status: 'ready', error: '' }))
        .catch(err => { setPushState({ status: 'error', error: err.message }); throw err; });
    }
    if (!uid || uid === 'local') return Promise.reject(new Error('Bitte zuerst anmelden.'));
    if (!enablePush) return Promise.reject(new Error('Dieser Host unterstützt noch keine 6Pack-Push-Registrierung.'));
    if (pushAttempt.current?.uid === uid) return pushAttempt.current.promise;
    setPushState({ status: 'registering', error: '' });
    const attempt = { uid };
    attempt.promise = Promise.resolve().then(() => enablePush(uid)).then(() => {
      if (pushAttempt.current === attempt) setPushState({ status: 'ready', error: '' });
    }).catch(err => {
      if (pushAttempt.current === attempt) setPushState({ status: 'error', error: err?.message || 'Push konnte nicht registriert werden.' });
      throw err;
    }).finally(() => {
      if (pushAttempt.current === attempt) pushAttempt.current = null;
    });
    pushAttempt.current = attempt;
    return attempt.promise;
  }, [uid, enablePush, localReminders]);

  useEffect(() => {
    if (localReminders) return undefined;
    pushAttempt.current = null;
    setPushState({ status: 'idle', error: '' });
    const refresh = () => {
      if (localReminders) return;
      if (!reminder.enabled || !reminderSupported() || Notification.permission !== 'granted') return;
      if (document.visibilityState === 'hidden') return;
      registerPush().catch(() => {}); // Fehler sichtbar in Settings, kein lokaler Ersatz.
    };
    refresh();
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      pushAttempt.current = null;
      window.removeEventListener('online', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [reminder.enabled, registerPush, localReminders]);

  useEffect(() => {
    if (!localReminders) return;
    let cancelled = false;
    const refresh = () => {
      localReminders.sync(program).then(() => {
        if (!cancelled) setPushState({ status: 'ready', error: '' });
      }).catch(err => {
        if (!cancelled) setPushState({ status: 'error', error: err.message });
      });
    };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => { cancelled = true; document.removeEventListener('visibilitychange', refresh); };
  }, [localReminders, program]);

  function startWorkout() {
    primeAudio();
    showScreen('runner');
  }

  // Eingebettet: Route skills/<skillId> an die Shell, ohne location.hash.
  // Bisheriger Host (onSubNav, nicht embedded): Skill-Query in den Hash und
  // Subtab "skills", damit SkillsCard die ID noch vor dem Hash-Overwrite liest.
  function openSkill(skillId) {
    if (embedded) {
      publishRoute(skillId ? `skills/${skillId}` : 'skills');
      if (!onRouteChange) onSubNav?.('skills');
      return;
    }
    setSkillIdInHash(skillId);
    onSubNav?.('skills');
  }

  function openExercise(value, returnScreen = 'learn', trigger = null) {
    exerciseTrigger.current = trigger;
    const item = typeof value === 'string' ? { exerciseId: value } : value;
    const exercise = SIXPACK_EXERCISE_DETAILS[item.exerciseId] || Object.values(SIXPACK_EXERCISE_DETAILS).find(ex => ex.name === item.name);
    const id = exercise?.id || null;
    showScreen('exercise', undefined, {
      viewExerciseId: id,
      viewExerciseItem: item,
      exerciseReturnScreen: returnScreen,
      viewDay: returnScreen === 'day' ? viewDay : viewDay,
    });
  }

  function closeExercise() {
    if (exerciseReturnScreen === 'day' && viewDay) showScreen('day', `day/${viewDay}`);
    else showScreen(exerciseReturnScreen || 'learn');
    window.requestAnimationFrame?.(() => exerciseTrigger.current?.focus?.({ preventScroll: true }));
  }

  function openNote(noteId) {
    showScreen('note', `learn/note/${noteId}`, { viewNoteId: noteId, exerciseReturnScreen: 'learn' });
  }

  function startAdhoc(workout, returnScreen = 'shuffle') {
    setAdhocReturnScreen(returnScreen);
    setAdhocWorkout(workout);
    setViewDay(null);
    primeAudio();
    showScreen('runner');
  }

  async function finishWorkout({ startedAt, runId } = {}) {
    const doneWorkout = adhocWorkout || (viewDay ? getWorkout(viewDay) : null);
    if (doneWorkout && onWorkoutComplete) {
      const activity = coreHiitActivity(doneWorkout.items || [], runId);
      try {
        await onWorkoutComplete({
          block: 'HIIT ABS',
          source: 'sixpack',
          modality: 'core',
          program: adhocWorkout ? { id: 'sixpack', adhoc: true } : { id: 'sixpack', day: viewDay },
          runId,
          startedAt: startedAt || Date.now(),
          endedAt: Date.now(),
          notes: `${adhocWorkout ? '6Pack · freies Workout' : `6Pack · Tag ${viewDay}`} · Core HIIT ${activity.duration} min`,
          activity,
          // Details live inside the HIIT-ABS slot, never as ordinary session exercises.
        });
      } catch (err) {
        console.error('[sixpack] Workout-Session konnte nicht gespeichert werden:', err);
        window.alert('Workout nicht gespeichert. Prüfe die Verbindung oder melde dich an und wiederhole den Lauf. Der 6Pack-Fortschritt wurde nicht weitergeschaltet.');
        return;
      }
    }
    if (adhocWorkout) return;
    const today = localDate();
    setProgram(p => {
      const advances = viewDay >= p.currentDay;
      return syncProgramToDate({
        ...p,
        completedDays: p.completedDays.includes(viewDay) ? p.completedDays : [...p.completedDays, viewDay],
        completedOn: { ...p.completedOn, [viewDay]: today },
        currentDay: advances ? viewDay + 1 : p.currentDay,
        lastCompletedOn: advances ? today : p.lastCompletedOn,
        restDate: null,
        updatedAt: Date.now(),
      }, today);
    });
  }

  const activeWorkout = adhocWorkout || (viewDay ? getWorkout(viewDay) : null);

  // Videos liegen im Cache, bevor das Workout startet: das heutige Workout schon beim Öffnen der App,
  // jedes geöffnete Tages-/Shuffle-/Favoriten-Workout sofort. Nacheinander im Hintergrund (cacheVideos).
  const precacheDay = program.currentDay;
  useEffect(() => {
    // Store-Build: keine Hintergrundabrufe bei Dritt-Hosts ohne Nutzeraktion (Videos laden erst beim Öffnen/Start).
    if (IS_STORE_BUILD || !precacheDay || isRestDay(precacheDay)) return undefined;
    const timer = window.setTimeout(() => {
      const workout = getWorkout(precacheDay);
      cacheVideos(workoutVideoSources(workout, loadVideoUrls(), ownVideos)).catch(() => {});
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [precacheDay, ownVideos]);
  // Danach alle übrigen cachefähigen Übungsvideos des Katalogs (andere Tage, Shuffle, Favoriten, Learn):
  // leise im Hintergrund, nacheinander, nach dem heutigen Workout — der Start wartet nie darauf.
  const catalogVideoSources = useMemo(() => {
    const urls = loadVideoUrls();
    return CORE_EXERCISES_SORTED
      .map(ex => videoDescriptor(playbackFor({ exerciseId: ex.id, name: ex.name }, urls, ownVideos).url))
      .filter(v => v?.kind === 'file' && isCacheableVideo(v.src))
      .map(v => v.src);
  }, [ownVideos]);
  useEffect(() => {
    if (IS_STORE_BUILD) return undefined;
    const timer = window.setTimeout(() => { cacheVideos(catalogVideoSources).catch(() => {}); }, 8000);
    return () => window.clearTimeout(timer);
  }, [catalogVideoSources]);
  useEffect(() => {
    if (activeWorkout && screen !== 'runner') cacheVideos(workoutVideoSources(activeWorkout, loadVideoUrls(), ownVideos)).catch(() => {});
  }, [activeWorkout, ownVideos, screen === 'runner']);

  // Standalone/PWA: ganze App auf Rot/Schwarz (documentElement).
  // Eingebettet (embedded) und der bisherige Shell-Host (onSubNav) lassen
  // documentElement, theme-color und html.style unangetastet — die Shell
  // wrappt selbst mit [data-theme=sixpack].
  const inShell = embedded || Boolean(onSubNav);
  useEffect(() => {
    if (inShell) return undefined;
    const root = document.documentElement;
    const previous = root.getAttribute('data-theme');
    root.setAttribute('data-theme', 'sixpack');
    return () => {
      if (previous) root.setAttribute('data-theme', previous);
      else root.removeAttribute('data-theme');
    };
  }, [inShell]);

  // Stille SW-Aktualisierung: der Worker übernimmt per skipWaiting selbst; wir stoßen nur die
  // Prüfung an, wenn die App aus dem Hintergrund zurückkehrt (iOS-PWA navigiert dabei nicht neu).
  // Kein Dialog, kein Reload — die neue Version gilt ab dem nächsten Start.
  useEffect(() => {
    if (inShell || !('serviceWorker' in navigator)) return undefined;
    const check = () => {
      if (document.visibilityState === 'hidden') return;
      navigator.serviceWorker.getRegistration().then(reg => reg?.update()).catch(() => {});
    };
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, [inShell]);

  return (
    <section className="flex w-full flex-col overflow-x-hidden overflow-y-auto" style={SCREEN_FRAME}>
        {screen === 'home' && <HomeScreen program={program} onOpenToday={() => openDay(program.currentDay)} onNav={handleNav} onOpenSkills={onRouteChange || onSubNav ? () => openSkill() : undefined} eatInApp={embedded || !onSubNav} hasSettings={hasSettings} />}
        {screen === 'settings' && <SettingsScreen videoSources={catalogVideoSources} uid={uid} reminder={reminder} onChange={changeReminder} onBack={goHome} enablePush={registerPush} pushState={pushState} localReminders={localReminders} setupContent={setupContent} reminderAvailable={reminderAvailable} />}

        {screen === 'track' && <TrackScreen program={program} week={trackWeek} onWeekChange={week => goTrack(week)} onBack={goHome} onOpenDay={openTrackDay} />}
        {screen === 'learn' && <LearnScreen onBack={goHome} onOpenSkill={embedded || onSubNav ? openSkill : null} onOpenExercise={openExercise} onOpenNote={openNote} coachingNotes={coachingNotes} ownVideos={ownVideos} />}
        {screen === 'exercise' && (
          <ExerciseDetailScreen
            exercise={SIXPACK_EXERCISE_DETAILS[viewExerciseId] || (viewExerciseItem?.name ? { name: viewExerciseItem.name, focusLabel: 'Core' } : null)}
            coaching={SIXPACK_EXERCISE_COACHING[viewExerciseId]}
            item={viewExerciseItem}
            ownVideos={ownVideos}
            signedIn={Boolean(uid && uid !== 'local')}
            uid={uid && uid !== 'local' ? uid : ''}
            videoSource={videoSource?.uid === uid ? videoSource : null}
            onVideoSourceChange={source => setVideoSource(source ? { ...source, uid } : null)}
            onUploadExerciseVideo={uploadExerciseVideo}
            onDeleteExerciseVideo={deleteExerciseVideo}
            backLabel={exerciseReturnScreen === 'learn' ? storeText('Learn', 'Lernen') : exerciseReturnScreen === 'day' ? storeText('Day', 'Tag') : 'Workout'}
            onBack={closeExercise}
          />
        )}
        {screen === 'note' && (
          <NoteDetailScreen
            note={coachingNotes.find((n) => n.id === viewNoteId)}
            onBack={() => showScreen('learn', 'learn')}
          />
        )}
        {(screen === 'favorites' || (screen === 'exercise' && exerciseReturnScreen === 'favorites')) && <div hidden={screen !== 'favorites'} className="h-full"><FavoritesScreen ownVideos={ownVideos} favorites={favorites} onBack={goHome} onStart={workout => startAdhoc(workout, 'favorites')} onRemove={removeFavorite} onOpenExercise={(item, trigger) => openExercise(item, 'favorites', trigger)} /></div>}
        {screen === 'eat' && <EatScreen onBack={goHome} remote={standaloneEat} />}
        {screen === 'selfies' && !IS_STORE_BUILD && <SelfiesScreen key={uid} onBack={goHome} uid={uid} />}
        {(screen === 'shuffle' || (screen === 'exercise' && exerciseReturnScreen === 'shuffle')) && <div hidden={screen !== 'shuffle'} className="h-full"><ShuffleScreen ownVideos={ownVideos} onBack={goHome} onStart={startAdhoc} favorites={favorites} onToggleFavorite={toggleFavorite} onOpenExercise={(item, trigger) => openExercise(item, 'shuffle', trigger)} /></div>}
        {(screen === 'day' || (screen === 'exercise' && exerciseReturnScreen === 'day')) && activeWorkout && (
          <div hidden={screen !== 'day'} className="h-full">{
          activeWorkout.rest ? (
            <div className="p-6 text-center">
              <button onClick={() => goTrack(weekOf(viewDay || program.currentDay))} className="text-[#e2001a] flex items-center gap-1 text-sm font-bold mb-6">
                <ChevronLeft size={18} /> {storeText('Track', 'Verlauf')}
              </button>
              <div className="text-lg font-black text-fit-ink">{storeText('Rest Day', 'Ruhetag')}</div>
            </div>
          ) : (
            <DayScreen ownVideos={ownVideos} day={viewDay} workout={activeWorkout} onBack={() => goTrack(weekOf(viewDay || program.currentDay))} onStart={startWorkout} onOpenExercise={(item, trigger) => openExercise(item, 'day', trigger)} isFavorite={favorites.some(favorite => favorite.id === workoutFavoriteId(activeWorkout))} onToggleFavorite={toggleFavorite} />
          )}</div>
        )}
        {screen === 'runner' && activeWorkout && (
          <RunnerScreen contained={embedded} autoStart ownVideos={ownVideos} workout={activeWorkout} onBack={() => showScreen(adhocWorkout ? adhocReturnScreen : 'day', adhocWorkout ? adhocReturnScreen : (viewDay ? `day/${viewDay}` : 'track'))} onFinish={finishWorkout} onCamera={IS_STORE_BUILD ? undefined : () => showScreen('selfies', 'selfies')} />

        )}
    </section>
  );
}

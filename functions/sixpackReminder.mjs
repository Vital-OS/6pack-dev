// 6Pack-Training-Erinnerung (Push) — rein, ohne Firebase.
// Quellen:
//   users/{uid}/meta/sixpack      → Programm-Fortschritt + settings.reminder {enabled, time}
//   users/{uid}/meta/sixpackPush  → tokens[] (von der 6Pack-App registriert), lastReminderDate
// Gleiche Regeln wie die lokale Erinnerung in der App (reminder.js).

const REST_DAYS_IN_WEEK = [3, 7];
const DAYS_PER_WEEK = 7;
export const WINDOW_MINUTES = 5;
export const STREAK_WARNING_MIN_DAYS = 2;

export const dayInWeek = (day) => ((day - 1) % DAYS_PER_WEEK) + 1;
export const weekOf = (day) => Math.floor((day - 1) / DAYS_PER_WEEK) + 1;

const validDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))
  && Number.isFinite(Date.parse(`${value}T00:00:00Z`));

function previousDate(date) {
  return new Date(Date.parse(`${date}T00:00:00Z`) - 86400000).toISOString().slice(0, 10);
}

// Match CoachDeck: completed program days (including automatically checked
// rest days) keep a streak alive; a missing day only breaks it after that day.
export function currentStreak(program, today, sessions = []) {
  const active = new Set(
    Object.values(program?.completedOn || {}).map(value => String(value || '').slice(0, 10)).filter(validDate),
  );
  if (validDate(program?.lastCompletedOn)) active.add(program.lastCompletedOn);
  for (const session of sessions) {
    const date = String(session?.date || '').slice(0, 10);
    if (validDate(date)) active.add(date);
  }
  let cursor = active.has(today) ? today : previousDate(today);
  let streak = 0;
  while (active.has(cursor)) {
    streak += 1;
    cursor = previousDate(cursor);
  }
  return streak;
}

function toMinutes(text) {
  const match = /^(\d{2}):(\d{2})$/.exec(String(text || ''));
  if (!match) return null;
  const minutes = Number(match[1]) * 60 + Number(match[2]);
  return minutes < 24 * 60 ? minutes : null;
}

// Datum und Minuten seit Mitternacht in der angegebenen Zeitzone.
export function getLocalDateParts(date = new Date(), timeZone = 'Europe/Berlin') {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(date);
  const byType = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return {
    date: `${byType.year}-${byType.month}-${byType.day}`,
    minutes: Number(byType.hour) * 60 + Number(byType.minute),
  };
}

// Entscheidet, ob jetzt eine 6Pack-Erinnerung rausgehen soll.
// `push` = Dokument sixpackPush; `local` = { date: "YYYY-MM-DD", minutes } (getLocalDateParts).
export function sixpackReminderDecision({ program, push, local, sessions = [] }) {
  const no = (why) => ({ send: false, why });
  const reminder = program?.settings?.reminder;
  if (!reminder?.enabled) return no('aus');
  if (!Array.isArray(push?.tokens) || push.tokens.length === 0) return no('keine-geraete');

  const target = toMinutes(reminder.time);
  if (target == null) return no('zeit-ungueltig');
  const delta = local.minutes - target;
  if (delta < 0 || delta >= WINDOW_MINUTES) return no('nicht-faellig');

  if (push.lastReminderDate === local.date) return no('schon-gesendet');
  if (program.lastCompletedOn === local.date) return no('heute-trainiert');
  if (sessions.some(session => String(session?.date || '').slice(0, 10) === local.date)) return no('heute-aktiv');

  const currentDay = Number(program.currentDay) || 1;
  if (REST_DAYS_IN_WEEK.includes(dayInWeek(currentDay))) return no('ruhetag');

  const streak = reminder.streakEnabled !== false ? currentStreak(program, local.date, sessions) : 0;
  return {
    send: true,
    why: streak >= STREAK_WARNING_MIN_DAYS ? 'streak-in-gefahr' : 'ok',
    vars: { week: weekOf(currentDay), day: dayInWeek(currentDay), streak: streak >= STREAK_WARNING_MIN_DAYS ? streak : 0 },
  };
}

export function sixpackReminderText({ week, day, streak = 0 }) {
  if (streak >= STREAK_WARNING_MIN_DAYS) {
    return {
      title: '6Pack · Streak in Gefahr',
      body: `Deine ${streak}-Tage-Streak ist heute noch offen. Ein Training hält sie am Leben.`,
    };
  }
  return { title: '6Pack', body: `Zeit fürs Training — Woche ${week} · Tag ${day}` };
}

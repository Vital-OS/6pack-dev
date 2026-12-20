import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

// Benachrichtigung während des Workouts: nur im nativen Android-Build (Capacitor, ongoing/sticky).
// Die PWA zeigt keine, weil das Web keine dauerhafte Lockscreen-Meldung kennt.
// ID liegt außerhalb des Reminder-Bereichs (localReminderPlan: 620000+), damit syncNativeReminders sie nie abräumt.
const NOTIFICATION_ID = 610000;
const CHANNEL_ID = 'sixpack-workout-live';
const native = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
let ready = null;

function ensureNativeReady() {
  if (!ready) {
    ready = (async () => {
      let permission = await LocalNotifications.checkPermissions();
      if (permission.display !== 'granted') permission = await LocalNotifications.requestPermissions();
      if (permission.display !== 'granted') return false;
      // Niedrige Wichtigkeit = lautlos: Töne und Ansagen kommen vom Runner, nicht von der Notification.
      await LocalNotifications.createChannel({ id: CHANNEL_ID, name: 'Workout läuft', importance: 2, visibility: 1 });
      return true;
    })().catch(() => false);
  }
  return ready;
}

// Direkt im Tap auf "Start Workout" aufrufen: Browser verlangen für die Berechtigungsfrage eine Nutzergeste.
export async function requestWorkoutNotificationPermission() {
  try {
    // PWA: keine Workout-Benachrichtigung (Web kann nichts Dauerhaftes am Lockscreen) — also auch keine Berechtigungsfrage.
    return native ? await ensureNativeReady() : false;
  } catch {
    return false;
  }
}

// Gleiche ID/Tag = vorhandene Benachrichtigung wird ersetzt, nicht gestapelt.
export async function showWorkoutNotification({ title, body }) {
  try {
    if (native) {
      if (!(await ensureNativeReady())) return;
      await LocalNotifications.schedule({
        notifications: [{ id: NOTIFICATION_ID, title, body, channelId: CHANNEL_ID, ongoing: true, autoCancel: false, extra: { app: 'sixpack', kind: 'workout-live' } }],
      });
      return;
    }
    // Web/PWA: bewusst nichts anzeigen, nur der native Build zeigt die dauerhafte Meldung.
  } catch {
    // Die Benachrichtigung ist optional — der Runner läuft auch ohne.
  }
}

export async function clearWorkoutNotification() {
  try {
    if (native) {
      await LocalNotifications.cancel({ notifications: [{ id: NOTIFICATION_ID }] });
    }
  } catch {
    // nichts zu entfernen
  }
}

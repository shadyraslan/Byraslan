// الانصراف الأوتوماتيك (شادي ٢٢ ديسمبر):
// - طول ما الموظف حاضر، التطبيق بيبعت مكانه كل ٥ دقايق حتى والتطبيق مقفول (staff_track) — السيرفر بيحسب خرج ولا رجع.
// - كمان بيراقب المكان (Geofence) عشان الخروج يتسجّل في ساعته.
// - لو الموبايل فصل أكتر من ٣٠ دقيقة والموظف مش في البريك، السيرفر بيسجّل انصراف (att_away_tick).
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { Linking, Platform } from "react-native";
import { sb } from "./supabase";

export const FENCE_TASK = "byraslan-work-fence";
export const TRACK_TASK = "byraslan-work-track";
const EVERY_MS = 5 * 60 * 1000;
let lastSent = 0;

if (Platform.OS !== "web") {
  // لازم تتعرّف وقت ما الملف يتحمّل (حتى لو التطبيق اتفتح في الخلفية عشان الحدث)
  TaskManager.defineTask(FENCE_TASK, async ({ data, error }) => {
    if (error || !data) return;
    const { eventType } = data as { eventType: Location.GeofencingEventType };
    const kind = eventType === Location.GeofencingEventType.Exit ? "exit" : eventType === Location.GeofencingEventType.Enter ? "enter" : null;
    if (!kind) return;
    try { await sb.rpc("staff_geo_event", { p_kind: kind, p_at: new Date().toISOString() }); } catch { /* */ }
  });
  TaskManager.defineTask(TRACK_TASK, async ({ data, error }) => {
    if (error || !data) return;
    const locs = (data as { locations?: Location.LocationObject[] }).locations ?? [];
    const l = locs[locs.length - 1];
    if (!l || Date.now() - lastSent < EVERY_MS - 30_000) return;
    lastSent = Date.now();
    try {
      const { data: r } = await sb.rpc("staff_track", { p_lat: l.coords.latitude, p_lng: l.coords.longitude, p_acc: l.coords.accuracy ?? null, p_perm: "always" });
      if (r && (r as { track: boolean }).track === false) await stopAll();
    } catch { /* هيتعاد مع الإشارة الجاية */ }
  });
}

async function stopAll() {
  try { if (await Location.hasStartedGeofencingAsync(FENCE_TASK)) await Location.stopGeofencingAsync(FENCE_TASK); } catch { /* */ }
  try { if (await Location.hasStartedLocationUpdatesAsync(TRACK_TASK)) await Location.stopLocationUpdatesAsync(TRACK_TASK); } catch { /* */ }
}

/** هل التطبيق واخد إذن الموقع «طول الوقت»؟ (لازم عشان يسجّل حضور) */
export async function hasAlways(): Promise<boolean> {
  if (Platform.OS === "web") return true;
  try { return (await Location.getBackgroundPermissionsAsync()).granted; } catch { return false; }
}

/** يطلب إذن «طول الوقت»؛ لو اترفض قبل كده يفتح إعدادات التطبيق */
export async function askAlways(): Promise<boolean> {
  if (Platform.OS === "web") return true;
  const fg = await Location.requestForegroundPermissionsAsync();
  if (!fg.granted) { Linking.openSettings(); return false; }
  const bg = await Location.getBackgroundPermissionsAsync();
  if (bg.granted) return true;
  if (!bg.canAskAgain) { Linking.openSettings(); return false; }
  try { return (await Location.requestBackgroundPermissionsAsync()).granted; } catch { Linking.openSettings(); return false; }
}

/** يشغّل المتابعة لو الموظف حاضر، ويقفلها غير كده */
export async function syncFence(_ask = false): Promise<void> {
  if (Platform.OS === "web") return;
  let need = false;
  try { const { data } = await sb.rpc("my_track_needed"); need = !!data; } catch { return; }
  if (!need) { await stopAll(); return; }
  if (!(await hasAlways())) return;
  // إشارة فورية
  try {
    const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    lastSent = Date.now();
    await sb.rpc("staff_track", { p_lat: p.coords.latitude, p_lng: p.coords.longitude, p_acc: p.coords.accuracy ?? null, p_perm: "always" });
  } catch { /* */ }
  try {
    if (!(await Location.hasStartedLocationUpdatesAsync(TRACK_TASK))) {
      await Location.startLocationUpdatesAsync(TRACK_TASK, {
        accuracy: Location.Accuracy.Balanced, timeInterval: EVERY_MS, distanceInterval: 0, deferredUpdatesInterval: EVERY_MS,
        pausesUpdatesAutomatically: false, showsBackgroundLocationIndicator: true,
        foregroundService: { notificationTitle: "باي رسلان — الحضور شغال", notificationBody: "انصرافك هيتسجّل لوحده لما تسيب مكان الشغل", notificationColor: "#F5C800", killServiceOnDestroy: false },
      });
    }
  } catch (e) {
    // نعرف ليه المتابعة ما اشتغلتش على الموبايل ده (بيظهر في att_track.perm)
    try { await sb.rpc("staff_track", { p_lat: null, p_lng: null, p_acc: null, p_perm: "err: " + String((e as Error)?.message ?? e).slice(0, 180) }); } catch { /* */ }
  }
  try {
    const { data: f } = await sb.rpc("my_fence");
    const fz = f as { lat: number; lng: number; radius: number } | null;
    if (fz) await Location.startGeofencingAsync(FENCE_TASK, [{ identifier: "work", latitude: fz.lat, longitude: fz.lng, radius: Math.max(fz.radius, 100), notifyOnEnter: true, notifyOnExit: true }]);
  } catch { /* */ }
}

export async function stopFence() { await stopAll(); }

// الانصراف الأوتوماتيك: التطبيق بيراقب المكان اللي الموظف سجّل منه حضور (حتى والتطبيق مقفول).
// خرج / رجع → بيبلّغ السيرفر، والسيرفر هو اللي بيحسب البريك ويسجّل الانصراف (att_away_tick).
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { Alert, Platform } from "react-native";
import { sb } from "./supabase";

export const FENCE_TASK = "byraslan-work-fence";

// لازم تتعرّف وقت ما الملف يتحمّل (حتى لو التطبيق اتفتح في الخلفية عشان الحدث)
if (Platform.OS !== "web") TaskManager.defineTask(FENCE_TASK, async ({ data, error }) => {
  if (error || !data) return;
  const { eventType } = data as { eventType: Location.GeofencingEventType };
  const kind = eventType === Location.GeofencingEventType.Exit ? "exit" : eventType === Location.GeofencingEventType.Enter ? "enter" : null;
  if (!kind) return;
  try { await sb.rpc("staff_geo_event", { p_kind: kind, p_at: new Date().toISOString() }); } catch { /* هيتعاد مع الحدث الجاي */ }
});

type Fence = { name: string; lat: number; lng: number; radius: number; break_min: number; used_min: number } | null;

async function stop() {
  try { if (await Location.hasStartedGeofencingAsync(FENCE_TASK)) await Location.stopGeofencingAsync(FENCE_TASK); } catch { /* */ }
}

/** يشغّل المراقبة لو الموظف حاضر ومحتاج، ويقفلها غير كده. ask = اطلب إذن «طول الوقت» لو مش موجود */
export async function syncFence(ask = false): Promise<void> {
  if (Platform.OS === "web") return;
  let f: Fence = null;
  try { const { data } = await sb.rpc("my_fence"); f = (data ?? null) as Fence; } catch { return; }
  if (!f) { await stop(); return; }
  let bg = await Location.getBackgroundPermissionsAsync();
  if (!bg.granted && ask) {
    await new Promise<void>((done) => Alert.alert("الانصراف الأوتوماتيك",
      `عشان انصرافك يتسجّل لوحده لما تسيب «${f!.name}»، اختار «السماح طول الوقت» للموقع في الشاشة الجاية.\nالبريك المسموح برّه المكان ${f!.break_min} دقيقة في اليوم.`,
      [{ text: "تمام", onPress: () => done() }], { cancelable: false }));
    try { bg = await Location.requestBackgroundPermissionsAsync(); } catch { /* */ }
  }
  if (!bg.granted) return;
  try {
    await Location.startGeofencingAsync(FENCE_TASK, [{ identifier: "work", latitude: f.lat, longitude: f.lng, radius: Math.max(f.radius, 100), notifyOnEnter: true, notifyOnExit: true }]);
  } catch { /* */ }
}

export async function stopFence() { await stop(); }

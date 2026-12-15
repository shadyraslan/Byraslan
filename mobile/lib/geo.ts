import * as Location from "expo-location";
import { sb } from "./supabase";

export type Spot = { ok: boolean; reason?: string; branch?: string; branch_name?: string; district?: number; km?: number; fee?: number; max_km?: number };

/** مكان الموبايل / المتصفح دلوقتي (null لو العميل مارضيش أو مقدرناش) */
export async function myPosition(): Promise<{ lat: number; lng: number } | null> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== "granted") return null;
    const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return { lat: p.coords.latitude, lng: p.coords.longitude };
  } catch { return null; }
}

/** مكان → أقرب فرع وسعر التوصيل (من السيستم) */
export async function spotOf(lat: number, lng: number): Promise<Spot> {
  const { data } = await sb.rpc("delivery_by_location", { p_lat: lat, p_lng: lng });
  return (data ?? { ok: false, reason: "error" }) as Spot;
}

export const whyNot = (s: Spot | null) =>
  !s ? "" : s.reason === "far" ? `مكانك بعيد عن فروعنا (حوالي ${s.km} كم) — لا نوصّل هناك بعد` : s.reason === "no_branch_location" ? "ما زلنا نجهّز التوصيل لمنطقتك" : "مقدرناش نحدد مكانك";

import { useEffect, useState } from "react";
import { sb } from "./supabase";
import { useApp } from "./store";
import type { Quote } from "./types";

/** حساب السلة من السيستم: سعر الصنف بعد العروض، والتوصيل (ومجاني لأول طلب)، وكود الخصم */
export function useQuote(code: string, points = 0) {
  const { district, cart, profile, tokens, geo } = useApp();
  // مكان التوصيل: دبوس العنوان الأساسي في المنطقة دي، وإلا مكان الموبايل
  const a = profile.addresses.find((x) => x.district_id === district?.id && x.is_default && x.lat != null) ?? profile.addresses.find((x) => x.district_id === district?.id && x.lat != null);
  const pt = a?.lat != null ? { lat: a.lat, lng: a.lng } : geo && !geo.general ? { lat: geo.lat, lng: geo.lng } : null;
  const [q, setQ] = useState<Quote | null>(null);
  const key = JSON.stringify(cart) + (district?.id ?? "") + code + profile.phone + points + (pt ? `${pt.lat},${pt.lng}` : "");
  useEffect(() => {
    if (!district?.branch) { setQ(null); return; }
    const lines = Object.entries(cart).map(([id, qty]) => ({ item_id: Number(id), qty }));
    let alive = true;
    sb.rpc("app_quote", { p_district: district.id, p_phone: profile.phone, p_lines: lines, p_code: code || null, p_points: points, p_tokens: tokens, p_lat: pt?.lat ?? null, p_lng: pt?.lng ?? null }).then(({ data }) => { if (alive && data) setQ(data as Quote); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return q;
}

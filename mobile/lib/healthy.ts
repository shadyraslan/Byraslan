import type { Config, MenuItem } from "./types";

// «أكل صحي ورجيم»: مجموعة من كل الأقسام بكلمات في اسم الصنف (الكلمات بتتعدّل من إعدادات السيستم app.healthy)
const norm = (s: string) => s.replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/\s+/g, " ").trim();
export function healthyOf(cfg: Config | null | undefined) {
  const h = cfg?.healthy;
  if (!h?.on || !h.words?.length) return null;
  const words = h.words.map(norm);
  return { name: h.name, sort: h.sort ?? 17, image: h.image, test: (m: MenuItem) => { const n = norm(m.name); return words.some((w) => n.includes(w)); } };
}

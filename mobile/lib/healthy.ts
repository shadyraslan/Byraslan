import type { Config, MenuItem } from "./types";

// «أكل صحي ورجيم»: مجموعة من كل الأقسام بكلمات في اسم الصنف (الكلمات بتتعدّل من إعدادات السيستم app.healthy)
// الكلمة لازم تكون أول الكلمة في الاسم (مسموح قبلها و/ب/بال/ال/وال) عشان «ديلايت» و«مسطردة» و«كتاكيتو» ما يدخلوش،
// و«not» = كلمات لو في الاسم الصنف ما يدخلش (شامبو، صابون، فوط…).
const norm = (s: string) => s.replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/\s+/g, " ").trim();
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const re = (ws: string[]) => (ws.length ? new RegExp(`(^|\\s)(و|ب|بال|ال|وال)?(${ws.map((w) => esc(norm(w))).join("|")})`) : null);
export function healthyOf(cfg: Config | null | undefined) {
  const h = cfg?.healthy;
  if (!h?.on || !h.words?.length) return null;
  const yes = re(h.words)!;
  const no = re(h.not ?? []);
  // وكمان أي صنف متحطله قسم إضافي جوه «أكل صحي ورجيم» (نباتي، خالي من الجلوتين…) من الداشبورد
  return { name: h.name, sort: h.sort ?? 17, image: h.image, test: (m: MenuItem) => { if (m.also?.some((a) => a[0] === h.name)) return true; const n = norm(m.name); return yes.test(n) && !(no && no.test(n)); } };
}

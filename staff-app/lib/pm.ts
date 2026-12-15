import { C } from "@/lib/theme";

/** حالات المخرجات وألوانها (نفس الموقع) */
export const DST: Record<string, [string, string]> = {
  todo: ["لم يبدأ", C.mid], doing: ["قيد العمل", "#2563EB"], submitted: ["في انتظار المراجعة", C.amber],
  accepted: ["تم القبول ✅", C.green], returned: ["رجع للتعديل", C.red],
};
export const ROLE: Record<string, string> = { manager: "مدير", member: "عضو", viewer: "متابع" };

const DAY = 864e5;
export const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
export const dt = (s?: string | null) => (s ? new Date(`${s.slice(0, 10)}T00:00:00`) : null);
export const daysBetween = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / DAY);
export const dm = (s?: string | null) => { const d = dt(s); return d ? `${d.getDate()}/${d.getMonth() + 1}` : "—"; };

/** المتبقي من الوقت: «فاضل ٥ أيام» أو «متأخر ٣ أيام» */
export function left(due?: string | null) {
  const d = dt(due); if (!d) return { t: "بدون موعد", late: false, n: null as number | null };
  const n = daysBetween(today(), d);
  if (n < 0) return { t: `متأخر ${-n} يوم`, late: true, n };
  if (n === 0) return { t: "آخر موعد اليوم", late: false, n };
  return { t: `متبقٍ ${n} يوم`, late: false, n };
}

/** نسبة الوقت اللي عدّى من المشروع (للمقارنة بنسبة الإنجاز) */
export function timeUsed(starts?: string | null, due?: string | null) {
  const a = dt(starts), b = dt(due); if (!a || !b || b <= a) return null;
  return Math.max(0, Math.min(100, Math.round((daysBetween(a, today()) / daysBetween(a, b)) * 100)));
}

/** حالة المشروع: في الموعد / متأخر عن الخطة */
export function pace(progress: number, used: number | null) {
  if (used == null) return null;
  if (progress >= used) return { t: "ماشي في الموعد", c: C.green };
  if (used - progress <= 15) return { t: "متأخر قليلاً عن الخطة", c: C.amber };
  return { t: "متأخر عن الخطة", c: C.red };
}

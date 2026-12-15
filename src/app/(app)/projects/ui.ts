export const P_ST: Record<string, [string, string]> = {
  active: ["شغال", "var(--good)"], paused: ["متوقف", "#B7791F"], done: ["انتهى", "#2563eb"], cancelled: ["ملغي", "var(--muted)"],
};
export const D_ST: Record<string, [string, string]> = {
  todo: ["لم يتم بعد", "var(--muted)"], doing: ["شغال فيه", "#2563eb"], submitted: ["تم التسليم — في انتظار المراجعة", "#B7791F"],
  accepted: ["تم القبول ✅", "var(--good)"], returned: ["رجع للتعديل", "var(--bad)"],
};
export const ROLE: Record<string, string> = { manager: "مدير", member: "عضو", viewer: "متابع" };
export const dm = (d: string | null | undefined) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : "—");
export const today = () => new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10);
export const late = (due: string | null | undefined) => !!due && due < today();
export const ago = (iso: string | null | undefined) => {
  if (!iso) return "—";
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 60) return `من ${Math.max(m, 1)} دقيقة`;
  if (m < 24 * 60) return `من ${Math.round(m / 60)} ساعة`;
  return `من ${Math.round(m / 1440)} يوم`;
};
export const hm = (iso: string) => new Date(iso).toLocaleString("ar-EG", { timeZone: "Africa/Cairo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/* ===== الوقت والإنجاز (نفس حسبة تطبيق الموظفين) ===== */
const DAYMS = 864e5;
const d0 = (s: string) => new Date(`${s.slice(0, 10)}T00:00:00Z`).getTime();
/** المتبقي: «متبقٍ ٥ أيام» / «متأخر ٣ أيام» */
export function leftOf(due: string | null | undefined) {
  if (!due) return { t: "بدون موعد", late: false, n: null as number | null };
  const n = Math.round((d0(due) - d0(today())) / DAYMS);
  if (n < 0) return { t: `متأخر ${-n} يوم`, late: true, n };
  if (n === 0) return { t: "آخر موعد اليوم", late: false, n };
  return { t: `متبقٍ ${n} يوم`, late: false, n };
}
/** كم في المية عدّى من وقت المشروع */
export function timeUsed(starts: string | null | undefined, due: string | null | undefined) {
  if (!starts || !due || d0(due) <= d0(starts)) return null;
  return Math.max(0, Math.min(100, Math.round(((d0(today()) - d0(starts)) / (d0(due) - d0(starts))) * 100)));
}
/** الإنجاز قدام الوقت: في الموعد / متأخر */
export function paceOf(progress: number, used: number | null) {
  if (used == null) return null;
  if (progress >= used) return { t: "ماشي في الموعد", k: "good" };
  if (used - progress <= 15) return { t: "متأخر قليلاً عن الخطة", k: "warn" };
  return { t: "متأخر عن الخطة", k: "bad" };
}

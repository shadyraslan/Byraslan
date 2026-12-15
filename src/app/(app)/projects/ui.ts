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

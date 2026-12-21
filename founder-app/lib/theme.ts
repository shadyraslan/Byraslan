export const C = { black: "#0D0D0D", white: "#FFFFFF", off: "#0D0D0D", bg: "#0D0D0D", card: "#1A1A1A", chip: "#262626", ink: "#FFFFFF", line: "#2A2A2A", y: "#F5C800", ySoft: "rgba(245,200,0,0.14)", border: "#2A2A2A", mid: "#8C8C86", green: "#F5C800", greenSoft: "rgba(245,200,0,0.14)", red: "#FF5A5A", redSoft: "rgba(255,90,90,0.15)", amber: "#FBBF24", amberSoft: "rgba(251,191,36,0.14)" };
export const F = { r: "System", b: "System" };
export const hhmm = (s?: string | null) => (s ? new Date(s).toLocaleTimeString("ar-EG", { hour: "numeric", minute: "2-digit" }) : "—");
export const day = (s?: string | null) => (s ? new Date(s).toLocaleDateString("ar-EG", { weekday: "short", day: "numeric", month: "short" }) : "");
/** الرقم بالسالب بيتكتب «−١٢٠ ج» صح في الكتابة العربي */
export const money = (n: number | string | null | undefined) => { const v = Math.round(Number(n ?? 0)); return `${v < 0 ? "\u200E−" : ""}${Math.abs(v).toLocaleString("en")} ج`; };
/** "09:30:00" ← "9:30" */
export const t5 = (t?: string | null) => (t ? `${Number(t.slice(0, 2))}:${t.slice(3, 5)}` : "");
export const shiftLine = (s?: { off: boolean; start: string | null } | null) => (!s ? "" : s.off ? "راحة" : `من ${t5(s.start)}`);

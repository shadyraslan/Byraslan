/** يقرا الميعاد من كلام عادي: «بكرة الساعة ٣ ونص»، «يوم الخميس ١٠ الصبح»، «25/12 الساعة 7 بالليل» */
const AR = "٠١٢٣٤٥٦٧٨٩";
const norm = (s: string) => s.replace(/[٠-٩]/g, (c) => String(AR.indexOf(c))).replace(/[إأآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");
const pad = (n: number) => String(n).padStart(2, "0");
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

const P = "(?:^|\\s)(?:يوم\\s+(?:ال)?|ال)";
const WD: [RegExp, number][] = [
  [new RegExp(P + "سبت"), 6], [new RegExp(P + "(?:احد|حد)(?:\\s|$)"), 0], [new RegExp(P + "(?:اتنين|اثنين)"), 1],
  [new RegExp(P + "(?:تلات|ثلاث)"), 2], [new RegExp(P + "اربع(?:اء|ا)?(?:\\s|$)"), 3], [new RegExp(P + "خميس"), 4], [new RegExp(P + "جمعه"), 5],
];

export type When = { day?: string; time?: string; label?: string };

export function parseWhen(text: string | null | undefined, now = new Date()): When {
  if (!text) return {};
  const s = " " + norm(text) + " ";
  let day: Date | undefined;
  let m: RegExpMatchArray | null;
  if (/بعد\s*بكر/.test(s)) day = addDays(now, 2);
  else if (/بكر|غدا/.test(s)) day = addDays(now, 1);
  else if (/النهارد|النهار ده|انهارد|(^|\s)اليوم(\s|$)|الليله/.test(s)) day = now;
  else if ((m = s.match(/بعد\s+(\d{1,2})\s*(يوم|ايام)/))) day = addDays(now, Number(m[1]));
  else if (/بعد\s+(اسبوع|اسبوعين)/.test(s)) day = addDays(now, /اسبوعين/.test(s) ? 14 : 7);
  else if ((m = s.match(/(?:^|[^\d:])(\d{1,2})\s*[/\-.]\s*(\d{1,2})(?:\s*[/\-.]\s*(\d{2,4}))?(?![\d:])/))) {
    const dd = Number(m[1]), mm = Number(m[2]);
    if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12) {
      let yy = m[3] ? Number(m[3]) : now.getFullYear(); if (yy < 100) yy += 2000;
      day = new Date(yy, mm - 1, dd);
      if (!m[3] && day < addDays(now, -1)) day = new Date(yy + 1, mm - 1, dd);
    }
  } else {
    for (const [re, wd] of WD) if (re.test(s)) { let k = (wd - now.getDay() + 7) % 7; if (k === 0 && !/النهارد/.test(s)) k = 7; day = addDays(now, k); break; }
  }

  let time: string | undefined;
  const t = s.match(/(\d{1,2}):(\d{2})/) ?? s.match(/(?:الساعه|ساعه|الس?اعه)\s*(\d{1,2})(?:\s*(ونص|وربع|الا\s*ربع|الا\s*تلت|وتلت|و\s*(\d{1,2})\s*(?:دقيقه|د)?))?/)
    ?? s.match(/(?:^|\s)(\d{1,2})\s*(ونص|وربع|الا\s*ربع)/) ?? s.match(/(?:^|\s)(\d{1,2})\s*(?=(?:ال)?(?:صبح|ضهر|عصر|مغرب|ليل|بالليل|مساء|م|ص)(?:\s|$))/);
  if (t) {
    let h = Number(t[1]); let mi = 0;
    if (t[0].includes(":")) mi = Number(t[2]);
    else if (t[2]) { if (/ونص/.test(t[2])) mi = 30; else if (/وربع/.test(t[2])) mi = 15; else if (/وتلت/.test(t[2])) mi = 20; else if (/الا\s*ربع/.test(t[2])) { h -= 1; mi = 45; } else if (/الا\s*تلت/.test(t[2])) { h -= 1; mi = 40; } else if (t[3]) mi = Number(t[3]); }
    if (h >= 0 && h <= 23 && mi >= 0 && mi < 60) {
      const after = s.slice((t.index ?? 0) + t[0].length, (t.index ?? 0) + t[0].length + 14);
      if (h <= 12) {
        if (/صبح|(^|\s)ص(\s|$)|فجر/.test(after)) { if (h === 12) h = 0; }
        else if (/ضهر|عصر|مغرب|ليل|مساء|(^|\s)م(\s|$)|عشا/.test(after)) { if (h < 12) h += 12; }
        else if (h >= 1 && h <= 6) h += 12; // «الساعة ٣» من غير صبح ولا ليل = بعد الضهر
      }
      time = `${pad(h)}:${pad(mi)}`;
    }
  }
  if (time && !day) { day = now; const [hh, mm] = time.split(":").map(Number); if (hh * 60 + mm < now.getHours() * 60 + now.getMinutes()) day = addDays(now, 1); }
  if (!day) return {};
  const r: When = { day: ymd(day), time };
  r.label = dayLabel(r.day!, now) + (time ? ` ${time12(time)}` : "");
  return r;
}

const DAYS = ["الحد", "الاتنين", "التلات", "الأربع", "الخميس", "الجمعة", "السبت"];
export const fromYmd = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
export function dayLabel(s: string, now = new Date()) {
  const k = Math.round((fromYmd(s).getTime() - fromYmd(ymd(now)).getTime()) / 864e5);
  if (k === 0) return "النهارده"; if (k === 1) return "بكرة"; if (k === 2) return "بعد بكرة"; if (k === -1) return "امبارح";
  const d = fromYmd(s); return `${DAYS[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`;
}
export function time12(t: string) { const [h, m] = t.split(":").map(Number); const ap = h < 12 ? "ص" : "م"; const hh = h % 12 || 12; return `${hh}:${pad(m)} ${ap}`; }
export const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
export const WEEK = ["س", "ح", "ن", "ث", "ر", "خ", "ج"]; // السبت أول الأسبوع

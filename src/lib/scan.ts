/** رقم العلبة من الـ QR: "R1234" أو "1234" أو "R1234|..." */
export function boxSn(raw: string): number | null {
  const v = String(raw || "").trim().replace(/^#/, "");
  if (!/^R?\d{3,9}(\|.*)?$/i.test(v)) return null;
  const n = parseInt(v.replace(/^R/i, "").split("|")[0], 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** كود الصندوق البلاستيك: "CR-001" أو "CR1" */
export function crateId(raw: string): string | null {
  const m = String(raw || "").trim().toUpperCase().match(/^CR-?(\d{1,4})$/);
  return m ? "CR-" + m[1].padStart(3, "0") : null;
}

export type Result<T> = ({ ok: true } & T) | { ok: false; error: string };

/** رسالة الخطأ اللي جاية من الداتابيز من غير الكلام الإنجليزي */
export const dbMsg = (m: string | undefined) => (m || "حصل خطأ").replace(/^.*?ERROR:\s*/, "").trim();

/**
 * لو كيبورد الجهاز عربي، الماسح بيكتب الحروف عربي (R ← «ٌ» أو «ق»): نرجّعها للحرف الإنجليزي اللي على نفس الزرار.
 * والأرقام الهندي (٠١٢…) ترجع 0-9. بيشتغل مع الباركود والـ QR الاتنين.
 */
const AR_MULTI: [string, string][] = [["لإ", "T"], ["لأ", "G"], ["لآ", "B"], ["لا", "b"]];
const AR_KEYS: Record<string, string> = {
  "ض": "q", "ص": "w", "ث": "e", "ق": "r", "ف": "t", "غ": "y", "ع": "u", "ه": "i", "خ": "o", "ح": "p", "ج": "[", "د": "]",
  "ش": "a", "س": "s", "ي": "d", "ب": "f", "ل": "g", "ا": "h", "ت": "j", "ن": "k", "م": "l", "ك": ";", "ط": "'",
  "ئ": "z", "ء": "x", "ؤ": "c", "ر": "v", "ى": "n", "ة": "m", "و": ",", "ز": ".", "ظ": "/",
  "َ": "Q", "ً": "W", "ُ": "E", "ٌ": "R", "إ": "Y", "‘": "U", "÷": "I", "×": "O", "؛": "P",
  "ِ": "A", "ٍ": "S", "ـ": "J", "،": "K", "~": "Z", "ْ": "X", "آ": "N", "’": "M", "؟": "?", "أ": "H",
};
export function fixScan(raw: string): string {
  let v = String(raw || "");
  v = v.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));
  if (!/[؀-ۿ‘’×÷]/.test(v)) return v;
  for (const [a, b] of AR_MULTI) v = v.split(a).join(b);
  return v.replace(/./g, (c) => AR_KEYS[c] ?? c);
}

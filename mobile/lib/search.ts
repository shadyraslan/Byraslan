// بحث بالصلة: الكلمة كاملة > أول الكلمة > جوه الكلمة، واسم القسم/الفرعي لو هو نفس الكلمة بياخد أعلى درجة.
// مثال: «خل» يجيب الخل الأول (خل تفاح، قسم الخل) وبعدين «مزرعة الخليل».
export const norm = (s: string) => s.replace(/[ً-ْـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").toLowerCase();

const wordScore = (words: string[], w: string) => {
  let best = 0;
  for (const x of words) {
    const y = x.replace(/^(و?بال|و?ال|و?ب)(?=..)/, "");
    if (x === w || y === w) return 3;
    if (x.startsWith(w) || y.startsWith(w)) best = Math.max(best, 2);
    else if (x.includes(w)) best = Math.max(best, 1);
  }
  return best;
};

type M = { name: string; family?: string | null; sub?: string | null; available?: number };

export function scoreItem(m: M, ws: string[]) {
  const nameW = norm(m.name).split(/\s+/), famW = norm(`${m.family ?? ""} ${m.sub ?? ""}`).split(/\s+/);
  let sc = 0, weak = false;
  for (const w of ws) {
    const a = wordScore(nameW, w), b = wordScore(famW, w);
    if (!a && !b) return null;
    if (Math.max(a, b) < 2) weak = true;
    sc += a + (b === 3 ? 4 : b);
  }
  return { sc, weak };
}

/** النتايج مترتبة بالصلة؛ اللي الكلمة جوه كلمة تانية (زي «خل» في «نخلة») بيظهر بس لو النتايج القوية قليلة */
export function searchMenu<T extends M>(items: T[], q: string, tie?: (a: T, b: T) => number): T[] {
  const ws = norm(q.trim()).split(/\s+/).filter(Boolean);
  if (!ws.length) return items;
  const s = items.map((m) => ({ m, r: scoreItem(m, ws) })).filter((x): x is { m: T; r: { sc: number; weak: boolean } } => !!x.r);
  const strong = s.filter((x) => !x.r.weak);
  const use = strong.length >= 12 ? strong : s;
  return use.sort((a, b) => b.r.sc - a.r.sc || (tie ? tie(a.m, b.m) : 0) || Number((b.m.available ?? 0) > 0) - Number((a.m.available ?? 0) > 0)).map((x) => x.m);
}

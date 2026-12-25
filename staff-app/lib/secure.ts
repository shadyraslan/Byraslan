import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";

/** تخزين الدخول في مكان مشفّر على الموبايل. أندرويد بيحدد كل خانة بحوالي 2 كيلو، فبنقسّم القيمة لأجزاء.
 *  (25 ديسمبر) الكتابة بقت «ذرّية»: الأجزاء الجديدة بتتكتب باسم جديد وبعدين المؤشر بيتنقل عليها، والقديمة بتتمسح بعد كده.
 *  قبل كده كانت بتمسح القديم الأول — فأي قراية في النص (متابعة المكان كل ٥ دقايق بتقرا الدخول) كانت بتلاقي «مفيش دخول»
 *  والتطبيق يطلّع الموظف. كمان العمليات بقت ورا بعض (طابور) ومعاها نسخة في الذاكرة. */
const CHUNK = 1800;
const safe = (k: string) => k.replace(/[^A-Za-z0-9._-]/g, "_");
const nKey = (k: string) => `sb.${safe(k)}.n`;
const oldKey = (k: string, i: number) => `sb.${safe(k)}.${i}`; // الشكل القديم
const genKey = (k: string, g: string, i: number) => `sb.${safe(k)}.g${g}.${i}`;

const cache = new Map<string, string | null>();
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => {});
  return run;
}

type Ptr = { g: string | null; n: number };
async function readPtr(key: string): Promise<Ptr | null> {
  const raw = await SecureStore.getItemAsync(nKey(key));
  if (!raw) return null;
  if (raw.includes(":")) { const [g, n] = raw.split(":"); const c = Number(n); return Number.isFinite(c) && c > 0 ? { g, n: c } : null; }
  const c = Number(raw); return Number.isFinite(c) && c > 0 ? { g: null, n: c } : null;
}
const partKey = (key: string, p: Ptr, i: number) => (p.g == null ? oldKey(key, i) : genKey(key, p.g, i));

async function readSecure(key: string): Promise<string | null> {
  const p = await readPtr(key);
  if (!p) return null;
  const parts: string[] = [];
  for (let i = 0; i < p.n; i++) {
    const v = await SecureStore.getItemAsync(partKey(key, p, i));
    if (v == null) return null;
    parts.push(v);
  }
  return parts.join("");
}

async function dropParts(key: string, p: Ptr | null) {
  if (!p) return;
  for (let i = 0; i < p.n; i++) { try { await SecureStore.deleteItemAsync(partKey(key, p, i)); } catch { /* */ } }
}

export const secureStorage = {
  getItem(key: string): Promise<string | null> {
    if (cache.has(key)) return Promise.resolve(cache.get(key) ?? null);
    return serial(async () => {
      if (cache.has(key)) return cache.get(key) ?? null;
      try {
        const v = await readSecure(key);
        if (v != null) { cache.set(key, v); return v; }
        const old = await AsyncStorage.getItem(key);
        cache.set(key, old);
        if (old != null) { await writeSecure(key, old); await AsyncStorage.removeItem(key); }
        return old;
      } catch {
        const v = await AsyncStorage.getItem(key); cache.set(key, v); return v;
      }
    });
  },
  setItem(key: string, value: string): Promise<void> {
    cache.set(key, value);
    return serial(async () => {
      try { await writeSecure(key, value); } catch { await AsyncStorage.setItem(key, value); }
    });
  },
  removeItem(key: string): Promise<void> {
    cache.set(key, null);
    return serial(async () => {
      try { const p = await readPtr(key); await SecureStore.deleteItemAsync(nKey(key)); await dropParts(key, p); } catch { /* */ }
      await AsyncStorage.removeItem(key);
    });
  },
};

async function writeSecure(key: string, value: string) {
  const before = await readPtr(key);
  const g = String(Date.now());
  const n = Math.max(1, Math.ceil(value.length / CHUNK));
  for (let i = 0; i < n; i++) await SecureStore.setItemAsync(genKey(key, g, i), value.slice(i * CHUNK, (i + 1) * CHUNK));
  await SecureStore.setItemAsync(nKey(key), `${g}:${n}`); // المؤشر بيتنقل بعد ما كل الأجزاء الجديدة اتكتبت
  if (before && before.g !== g) await dropParts(key, before);
}

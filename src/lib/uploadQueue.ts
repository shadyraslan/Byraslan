/** طابور رفع في الخلفية: عايش في الصفحة كلها (مش في شاشة واحدة)، فالرفع بيكمّل لو اتنقلت لشاشة تانية جوه السيستم.
 *  بيرفع 3 في نفس الوقت، وبيحذّر لو حد قفل التاب أو عمل ريفرش والرفع لسه شغال. */
export type Job = { name: string; run: () => Promise<string | null> }; // run بيرجّع رسالة غلط أو null
export type QState = { total: number; done: number; failed: { name: string; error: string }[]; running: boolean; title: string };

let state: QState = { total: 0, done: 0, failed: [], running: false, title: "" };
const queue: Job[] = [];
let active = 0;
const subs = new Set<(s: QState) => void>();
const emit = () => { const s = { ...state, failed: [...state.failed] }; subs.forEach((f) => f(s)); };

const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };

function pump() {
  while (active < 3 && queue.length) {
    const j = queue.shift()!; active++;
    j.run().catch((e: unknown) => (e as Error)?.message ?? "غلط").then((err) => {
      active--; state.done++;
      if (err) state.failed.push({ name: j.name, error: err });
      if (!queue.length && !active) { state.running = false; window.removeEventListener("beforeunload", warn); }
      emit(); pump();
    });
  }
}

export function enqueue(title: string, jobs: Job[]) {
  if (!jobs.length) return;
  if (!state.running) state = { total: 0, done: 0, failed: [], running: true, title };
  state.total += jobs.length; queue.push(...jobs);
  window.addEventListener("beforeunload", warn);
  emit(); pump();
}

export function subscribe(f: (s: QState) => void) { subs.add(f); f(state); return () => { subs.delete(f); }; }
export function clearDone() { if (!state.running) { state = { total: 0, done: 0, failed: [], running: false, title: "" }; emit(); } }

/**
 * السيستم بيرجّع أقصى حاجة ١٠٠٠ صف في كل طلب. دي بتجيب كل الصفوف على دفعات (٤ دفعات مع بعض).
 * الاستخدام: fetchAll((a, b) => sb.from("items").select("id,name").order("name").order("id").range(a, b))
 * بترجّع { data, error } زي الطلب العادي عشان الكود اللي بيستخدمها ما يتغيّرش.
 */
type Res<T> = { data: T[] | null; error: unknown };
export async function fetchAll<T = Record<string, unknown>>(build: (from: number, to: number) => PromiseLike<Res<T>>, max = 40000): Promise<{ data: T[]; error: unknown }> {
  const SIZE = 1000, PAR = 4;
  const out: T[] = [];
  for (let start = 0; start < max; start += SIZE * PAR) {
    const batch = await Promise.all(Array.from({ length: PAR }, (_, k) => build(start + k * SIZE, start + (k + 1) * SIZE - 1)));
    for (const r of batch) {
      if (r.error) return { data: out, error: r.error };
      out.push(...(r.data ?? []));
    }
    if (batch.some((r) => (r.data ?? []).length < SIZE)) break;
  }
  return { data: out, error: null };
}

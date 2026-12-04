import sharp from "sharp";

/** صورة القسم: منتجات حقيقية من القسم على الخلفية (رخامة + زرعة) عشان العميل يعرف إيه جوه القسم.
 *  صورنا كلها مربعة بخلفية بيضا، فبنشيل الأبيض اللي متصل بالحواف (flood fill) ونحط المنتج على الترابيزة بظل خفيف. */

const S = 1000;

/** يشيل الخلفية البيضا المتصلة بحواف الصورة ويرجع PNG شفاف مقصوص على المنتج */
export async function cutout(src: Buffer, max = 700): Promise<Buffer> {
  const { data, info } = await sharp(src).rotate().flatten({ background: "#ffffff" }).resize(max, max, { fit: "inside" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, N = W * H;
  const white = new Uint8Array(N);
  for (let i = 0; i < N; i++) { const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2]; white[i] = Math.min(r, g, b) > 236 ? 1 : 0; }
  const bgm = new Uint8Array(N); const q = new Int32Array(N); let qh = 0, qt = 0;
  const push = (i: number) => { if (white[i] && !bgm[i]) { bgm[i] = 1; q[qt++] = i; } };
  for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); }
  for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
  while (qh < qt) { const i = q[qh++]; const x = i % W, y = (i / W) | 0; if (x > 0) push(i - 1); if (x < W - 1) push(i + 1); if (y > 0) push(i - W); if (y < H - 1) push(i + W); }
  const mask = Buffer.alloc(N); for (let i = 0; i < N; i++) mask[i] = bgm[i] ? 0 : 255;
  // حافة ناعمة: نآكل بيكسل ونطرّي
  const soft = await sharp(mask, { raw: { width: W, height: H, channels: 1 } }).erode(1).blur(0.8).extractChannel(0).raw().toBuffer();
  for (let i = 0; i < N; i++) data[i * 4 + 3] = soft[i];
  const png = await sharp(data, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
  try { return await sharp(png).trim({ threshold: 1 }).png().toBuffer(); } catch { return png; }
}

type Slot = { x: number; base: number; h: number; w: number };
// أماكن المنتجات (نسبة من المربع): صف ورا أصغر، وصف قدام أكبر. الزرعة على الشمال فبنميل يمين شوية
const LAYOUTS: Record<number, Slot[]> = {
  1: [{ x: 0.56, base: 0.88, h: 0.62, w: 0.58 }],
  2: [{ x: 0.42, base: 0.88, h: 0.52, w: 0.40 }, { x: 0.74, base: 0.88, h: 0.52, w: 0.40 }],
  3: [{ x: 0.56, base: 0.76, h: 0.44, w: 0.34 }, { x: 0.36, base: 0.91, h: 0.46, w: 0.34 }, { x: 0.76, base: 0.91, h: 0.46, w: 0.34 }],
  4: [{ x: 0.44, base: 0.75, h: 0.40, w: 0.30 }, { x: 0.76, base: 0.75, h: 0.40, w: 0.30 }, { x: 0.30, base: 0.92, h: 0.42, w: 0.30 }, { x: 0.62, base: 0.92, h: 0.42, w: 0.30 }],
  5: [{ x: 0.38, base: 0.74, h: 0.36, w: 0.26 }, { x: 0.62, base: 0.74, h: 0.36, w: 0.26 }, { x: 0.85, base: 0.74, h: 0.36, w: 0.26 }, { x: 0.27, base: 0.92, h: 0.40, w: 0.28 }, { x: 0.58, base: 0.92, h: 0.40, w: 0.28 }],
};

/** يركّب لحد ٥ منتجات (PNG شفاف من cutout) على الخلفية ويرجع JPEG مربع */
export async function compose(bg: Buffer, cut: Buffer[]): Promise<Buffer> {
  const list = cut.slice(0, 5);
  const slots = LAYOUTS[list.length] ?? LAYOUTS[1];
  const layers: sharp.OverlayOptions[] = [];
  const shadows: string[] = [];
  const placed: { input: Buffer; left: number; top: number }[] = [];
  for (let k = 0; k < list.length; k++) {
    const s = slots[k];
    const meta = await sharp(list[k]).metadata();
    const sc = Math.min((s.h * S) / (meta.height ?? 1), (s.w * S) / (meta.width ?? 1));
    const w = Math.max(1, Math.round((meta.width ?? 1) * sc)), h = Math.max(1, Math.round((meta.height ?? 1) * sc));
    const input = await sharp(list[k]).resize(w, h).png().toBuffer();
    const cx = Math.round(s.x * S), base = Math.round(s.base * S);
    const sw = Math.round(w * 0.55), shh = Math.max(10, Math.round(w * 0.09));
    shadows.push(`<ellipse cx="${cx}" cy="${base - 2}" rx="${sw}" ry="${shh}" fill="rgba(60,40,25,0.45)"/>`);
    placed.push({ input, left: cx - Math.round(w / 2), top: base - h });
  }
  const shadowSvg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}"><defs><filter id="b"><feGaussianBlur stdDeviation="14"/></filter></defs><g filter="url(#b)">${shadows.join("")}</g></svg>`);
  layers.push({ input: shadowSvg, left: 0, top: 0 });
  for (const p of placed) layers.push(p);
  return sharp(bg).resize(S, S, { fit: "cover" }).composite(layers).jpeg({ quality: 86 }).toBuffer();
}

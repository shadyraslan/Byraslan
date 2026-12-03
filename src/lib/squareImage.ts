/** صورة المنتج بمقاس واحد: بنشيل الحواف البيضا/الفاضية اللي حوالين المنتج، ونحطه في نص مربع أبيض بهامش ثابت.
 *  مش بنشيل الخلفية ولا بنقص من المنتج نفسه — بس كل الصور تطلع بنفس الحجم في التطبيق. */
export async function squareImage(src: Blob, size = 1000, margin = 0.08): Promise<Blob> {
  const bmp = await createImageBitmap(src);
  const c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height;
  const x = c.getContext("2d", { willReadFrequently: true })!; x.drawImage(bmp, 0, 0);
  const { data, width: W, height: H } = x.getImageData(0, 0, c.width, c.height);
  // حدود المنتج: أي بكسل مش أبيض (ولا شفاف)
  const blank = (i: number) => data[i + 3] < 16 || (data[i] > 238 && data[i + 1] > 238 && data[i + 2] > 238);
  let t = H, b = -1, l = W, r = -1;
  for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) {
    if (!blank((y * W + xx) * 4)) { if (y < t) t = y; if (y > b) b = y; if (xx < l) l = xx; if (xx > r) r = xx; }
  }
  if (b < 0) { t = 0; l = 0; b = H - 1; r = W - 1; }
  const w = r - l + 1, h = b - t + 1;
  const o = document.createElement("canvas"); o.width = size; o.height = size;
  const ox = o.getContext("2d")!; ox.fillStyle = "#fff"; ox.fillRect(0, 0, size, size);
  const box = size * (1 - 2 * margin), k = Math.min(box / w, box / h);
  ox.imageSmoothingQuality = "high";
  ox.drawImage(bmp, l, t, w, h, (size - w * k) / 2, (size - h * k) / 2, w * k, h * k);
  return await new Promise<Blob>((ok, no) => o.toBlob((bl) => (bl ? ok(bl) : no(new Error("مقدرتش أجهّز الصورة"))), "image/jpeg", 0.9));
}

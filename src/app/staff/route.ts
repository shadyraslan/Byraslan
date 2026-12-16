import { NextResponse } from "next/server";

/** رابط قصير للموظفين: byraslan.vercel.app/staff بينزّل آخر نسخة من تطبيق الموظفين على طول (من غير ما يدخلوا GitHub) */
export const revalidate = 300;
const REPO = "shadyraslan/Byraslan";

export async function GET(req: Request) {
  try {
    const r = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=40`, { headers: { Accept: "application/vnd.github+json" }, next: { revalidate: 300 } });
    const rels = (await r.json()) as { assets: { name: string; browser_download_url: string }[] }[];
    for (const rel of rels) { const a = rel.assets.find((x) => x.name === "byraslan-staff.apk"); if (a) return NextResponse.redirect(a.browser_download_url, 302); }
  } catch { /* لو GitHub مش راد نوديه لصفحة التطبيقات */ }
  return NextResponse.redirect(new URL("/apps", req.url), 302);
}

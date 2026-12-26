import fs from "fs";
import path from "path";
import Copy from "./Copy";

export const metadata = { title: "تطبيقات وروابط باي رسلان" };

/** الملفات في public/dl بتتحدّث لوحدها مع كل نسخة (android-apk.yml)، وجنب كل ملف .txt فيه وقت آخر تحديث */
function when(file: string): string | null {
  try { return fs.readFileSync(path.join(process.cwd(), "public", "dl", file + ".txt"), "utf8").trim(); } catch { return null; }
}

const APPS = [
  { key: "byraslan-staff", name: "الموظفين", tag: "للموظفين والطيارين", ic: "👷",
    desc: "الحضور والانصراف، الورديات، المرتب، الإجازات، الموافقات، المشاريع، المحادثات، وتقويمي ومهامي.",
    ios: "/m/", iosNote: "على الآيفون: من Safari ← زرار المشاركة ← «إضافة إلى الشاشة الرئيسية». الانصراف الأوتوماتيك شغال على الأندرويد بس. ولو موبايل أندرويد قديم (أقل من أندرويد ٧) وطلعت «مشكلة أثناء تحليل الحزمة»: افتح نفس اللينك ده من Chrome وضيفه للشاشة الرئيسية." },
  { key: "byraslan", name: "باي رسلان", tag: "للعملاء", ic: "🛒",
    desc: "اطلب من روستوز ورسلان ماركت وتابع طلبك لحد باب البيت.",
    ios: "/order", iosNote: "على الآيفون: يطلب من المتصفح على طول من غير تطبيق." },
] as const;

const BASE = "https://byraslan.vercel.app";
/** روابط الشغل على الويب — كل واحد بيفتح بحساب الموظف وصلاحياته */
const LINKS = [
  { path: "/dashboard", name: "الداشبورد", desc: "الإدارة كلها: الأقسام، التقارير، الصلاحيات، الإعدادات", ic: "📊" },
  { path: "/cashier", name: "الكاشير", desc: "البيع في الفرع، المرتجع، النقاط، الآجل، طلبات الأونلاين", ic: "🧾" },
  { path: "/orders", name: "طلبات الأونلاين", desc: "تجهيز وتسليم طلبات التطبيق والموقع", ic: "🛵" },
  { path: "/cs", name: "خدمة العملاء", desc: "التذاكر، طلبات التليفون والواتساب، بيانات العملاء", ic: "🎧" },
  { path: "/dispatch", name: "ديسباتشر السوبر ماركت الخاص بنا", desc: "تجهيز أصناف السوبر ماركت الخاص بنا لكل طلب ويستلمها الكاشير", ic: "🧺" },
  { path: "/partner/dispatch", name: "ديسباتشر الماركت الشريك", desc: "تجهيز أصناف الماركت الشريك، البدايل، وتسليم الكابتن بالكود", ic: "🛒" },
  { path: "/order", name: "صفحة الطلب للعملاء", desc: "العميل يطلب من المتصفح من غير تطبيق", ic: "🌐" },
  { path: "/apps", name: "هذه الصفحة", desc: "أرسلها لأي شخص يريد تنزيل التطبيقات", ic: "🔗" },
] as const;

export default function Apps() {
  return (
    <div className="apps">
      <style>{`
        .apps{min-height:100vh;background:#F6F5F0;color:#141410;font-family:Cairo,system-ui,sans-serif;direction:rtl;padding:0 0 48px}
        .apps .hero{background:#0D0D0D;color:#fff;padding:34px 20px 70px;text-align:center}
        .apps .logo{display:inline-flex;align-items:center;justify-content:center;width:64px;height:64px;border-radius:20px;background:#F5C800;color:#0D0D0D;font-size:34px;font-weight:900}
        .apps .hero h1{font-size:30px;font-weight:900;margin:14px 0 6px}
        .apps .hero p{color:#BDBDB5;margin:0;font-size:15.5px}
        .apps .wrap{max-width:640px;margin:-46px auto 0;padding:0 16px;display:grid;gap:18px}
        .apps .card{background:#fff;border-radius:26px;padding:22px;display:grid;gap:12px;box-shadow:0 2px 0 #14141012}
        .apps .hd{display:flex;align-items:center;gap:12px}
        .apps .ic{width:52px;height:52px;border-radius:16px;background:#0D0D0D;display:flex;align-items:center;justify-content:center;font-size:26px;flex:none}
        .apps .hd h2{margin:0;font-size:23px;font-weight:900}
        .apps .pill{display:inline-block;background:#FFF3C4;color:#6B5600;border-radius:20px;padding:2px 12px;font-weight:700;font-size:13px;margin-top:2px}
        .apps .btns{display:grid;grid-template-columns:1fr 1fr;gap:10px}
        .apps .dl{display:flex;flex-direction:column;align-items:center;gap:2px;text-align:center;border-radius:20px;padding:14px 8px;text-decoration:none;font-weight:900;font-size:18px}
        .apps .dl small{font-weight:600;font-size:12px;opacity:.75}
        .apps .and{background:#F5C800;color:#0D0D0D}
        .apps .ios{background:#0D0D0D;color:#fff}
        .apps .cp{width:100%;background:#fff;border:1.5px solid #E4E2DA;border-radius:999px;padding:9px;font:700 14.5px Cairo,system-ui,sans-serif;cursor:pointer;color:#141410}
        .apps .meta{color:#8C8C86;font-size:12.5px}
        .apps details{background:#F6F5F0;border-radius:16px;padding:10px 14px;font-size:14px;line-height:1.9}
        .apps summary{font-weight:800;cursor:pointer}
        .apps h3{font-size:22px;font-weight:900;margin:18px 4px 0}
        .apps .sub{color:#7A6200;margin:0 4px}
        .apps .help{color:#555;font-size:14px;line-height:1.9;padding:0 4px}
        @media (max-width:380px){.apps .btns{grid-template-columns:1fr}}
      `}</style>
      <div className="hero">
        <div className="logo">ب</div>
        <h1>نزّل تطبيقات باي رسلان</h1>
        <p>آخر نسخة دايمًا هنا — أندرويد وآيفون</p>
      </div>
      <div className="wrap">
        {APPS.map((a) => {
          const at = when(a.key);
          const url = `/dl/${a.key}.apk`;
          return (
            <div className="card" key={a.key}>
              <div className="hd"><div className="ic">{a.ic}</div><div><h2>{a.name}</h2><span className="pill">{a.tag}</span></div></div>
              <div>{a.desc}</div>
              <div className="btns">
                <a className="dl and" href={url} download>🤖 أندرويد<small>نزّل الـ APK</small></a>
                <a className="dl ios" href={a.ios}>🍎 آيفون<small>افتح وضيفه للشاشة</small></a>
              </div>
              <Copy url={url} label="انسخ لينك الأندرويد" />
              {at && <div className="meta">آخر تحديث: {new Date(at).toLocaleString("ar-EG", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit", timeZone: "Africa/Cairo" })}</div>}
              <details><summary>إزاي أثبّته؟</summary>
                <b>أندرويد:</b> افتح الصفحة دي من <b>Chrome</b> (مش من جوه واتساب)، دوس «أندرويد»، ولما يخلص افتح الملف من الإشعار أو «التنزيلات» ← تثبيت. لو قالك «مصدر غير معروف»: الإعدادات ← اسمح من المصدر ده ← ارجع ودوس تثبيت. النسخة الجديدة بتنزل فوق القديمة من غير ما تمسح حاجة.<br />
                <b>آيفون:</b> {a.iosNote}
              </details>
            </div>
          );
        })}
      <h3>روابط الشغل على الكمبيوتر</h3>
      <p className="sub">تُفتح بإيميل الموظف، وكل شخص يرى فقط ما تسمح به صلاحياته.</p>
      {LINKS.map((l) => (
        <div className="card" key={l.path} style={{ gap: 8 }}>
          <div className="hd"><h2>{l.ic} {l.name}</h2><span className="meta" dir="ltr">{BASE.replace("https://", "")}{l.path}</span></div>
          <div>{l.desc}</div>
          <a className="dl ios" href={l.path} style={{ fontSize: 17, padding: 10 }}>افتح {l.name}</a>
          <Copy url={BASE + l.path} label="انسخ اللينك" />
        </div>
      ))}
      <div className="help">
        <b>لو الموبايل رفض يثبّت:</b> افتح الملف من الإشعارات أو من "التنزيلات"، وإذا ظهرت رسالة "مصدر غير معروف" اضغط الإعدادات ← اسمح من هذا المصدر ← ارجع واضغط تثبيت.
      </div>
      </div>
    </div>
  );
}

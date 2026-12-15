"use client";
import { usePathname } from "next/navigation";

/** صفحة معاه فيها «عرض بس»: شريط فوق بيقول كده، وزراير الحفظ في فورمات الحركات بتستخبى.
 *  الحماية الحقيقية على السيرفر والداتابيز (أي حركة بتتفحص بصلاحية التعديل) — ده بس عشان ميدوسش ويلاقي رفض. */
export default function ReadOnly({ pages, all, children }: { pages: string[]; all: string[]; children: React.ReactNode }) {
  const path = usePathname() || "";
  // أقرب صفحة في القايمة للّينك الحالي، ولو هي من صفحات «عرض بس»
  const hit = all.filter((h) => h !== "/" && (path === h || path.startsWith(h + "/"))).sort((a, b) => b.length - a.length)[0];
  if (!hit || !pages.includes(hit)) return <>{children}</>;
  return (
    <div className="ro-page">
      <div className="ro-bar">👁 عرض فقط — يمكنك رؤية هذه الصفحة، والتعديل فيها ليس من صلاحياتك</div>
      {children}
      <style>{`
        .ro-bar{background:#fef3c7;color:#92400e;border:1px solid #fcd34d;border-radius:12px;padding:8px 12px;font-weight:700;font-size:13.5px;margin-bottom:12px}
        .ro-page form:has(input[name^="$ACTION"]) button[type="submit"],
        .ro-page form:has(input[name^="$ACTION"]) button:not([type]),
        .ro-page form:has(input[name^="$ACTION"]) input[type="submit"]{display:none!important}
      `}</style>
    </div>
  );
}

import { NextResponse } from "next/server";

// زرار "تخطّي — دخول تجربة" اتشال (شادي، ٢١ ديسمبر): كل موظف بيدخل بحسابه. النسخ القديمة من التطبيق بتاخد الرسالة دي.
export async function POST() {
  return NextResponse.json({ error: "دخول التجربة اتقفل — ادخل باسم المستخدم أو رقم موبايلك والرقم السري" }, { status: 403 });
}

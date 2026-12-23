import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/** بيجدد الجلسة مع كل طلب، وأي صفحة جوه السيستم من غير دخول بترجع لصفحة الدخول */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(list) {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    }
  );
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const path = request.nextUrl.pathname;
  const isPublic = path === "/login" || path.startsWith("/auth") || path.startsWith("/order") || path.startsWith("/t/") || path.startsWith("/v/") || path === "/apps" || path === "/staff" || path === "/m" || path.startsWith("/m/") || path === "/help" || path === "/cashier-sw.js" || path === "/api/staff-test-login" || path === "/api/app-login" || path === "/api/photos/normalize" || path === "/api/photos/fetch" || path === "/api/photos/from-urls" || path === "/api/photos/category-art" || path === "/api/export/gaps" || path === "/api/photos/peek" || path === "/api/import/pricelist" || path.endsWith(".webmanifest") || path === "/app-sw.js" || path.startsWith("/dl/");
  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }
  return response;
}

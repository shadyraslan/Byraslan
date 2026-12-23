import type { NextConfig } from "next";

// حماية المتصفح: منع تضمين السيستم في مواقع تانية، ومنع تخمين نوع الملفات.
// الكاميرا والموقع مسموحين لموقعنا بس (زرار "📍 مكاني" والمسح بالكاميرا) — الميكروفون مقفول.
const security = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), geolocation=(self), microphone=()" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async headers() {
    return [{ source: "/:path*", headers: security },
      { source: "/dl/:file(.*\\.build)", headers: [{ key: "Content-Type", value: "text/plain; charset=utf-8" }, { key: "Cache-Control", value: "no-store" }] },
      { source: "/dl/:file(.*\\.apk)", headers: [{ key: "Content-Type", value: "application/vnd.android.package-archive" }, { key: "Content-Disposition", value: "attachment" }, { key: "Cache-Control", value: "no-store" }] }];
  },
  // تطبيق الموظفين للآيفون (نسخة ويب في public/m): أي صفحة جوّاه بتفتح نفس index.html
  async rewrites() {
    return { beforeFiles: [], afterFiles: [], fallback: [{ source: "/m/:path*", destination: "/m/index.html" }] };
  },
  async redirects() {
    // شاشة البيع القديمة اتشالت — الكاشير الجديد بس
    return [{ source: "/pos", destination: "/cashier", permanent: true }];
  },
};

export default nextConfig;

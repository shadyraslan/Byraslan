"use client";
import { useEffect, useState } from "react";

type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/** زرار «ثبّت السيستم على الجهاز» — بيظهر بس لو المتصفح يسمح بالتثبيت ولسه مش متثبّت */
export default function InstallApp() {
  const [ev, setEv] = useState<BIP | null>(null);
  useEffect(() => {
    if ("serviceWorker" in navigator && !location.pathname.startsWith("/cashier")) navigator.serviceWorker.register("/app-sw.js", { scope: "/" }).catch(() => {});
    const h = (e: Event) => { e.preventDefault(); setEv(e as BIP); };
    window.addEventListener("beforeinstallprompt", h);
    window.addEventListener("appinstalled", () => setEv(null));
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, []);
  if (!ev) return null;
  return (
    <button type="button" className="btn" style={{ height: 32 }} onClick={async () => { await ev.prompt(); await ev.userChoice; setEv(null); }} title="يتفتح زي برنامج من سطح المكتب">
      💻 ثبّت السيستم على الجهاز
    </button>
  );
}

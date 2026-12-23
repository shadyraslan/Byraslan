// تثبيت السيستم على الكمبيوتر أو اللابتوب (زي برنامج). مفيش حفظ للصفحات: كل حاجة من النت على طول.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});

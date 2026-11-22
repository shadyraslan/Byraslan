# 13 — مخطط جانت (Gantt Chart)

> **الوحدة:** أيام عمل من **Day 1** (لا تاريخ تقويمي — Open Questions).
> الأرقام على المحور = أيام عمل تجميعية (0 = Day 1).
> **ملاحظة:** مخططات Mermaid تعرض التبعيات والمهام المتوازية؛ إن لم يدعم العارض Mermaid تظهر الكتلة نصًّا.

---

## 1. المسار الحرج — مطوّر واحد (Single Developer)

```mermaid
gantt
    title BY RASLAN → Laravel (Single Dev, Critical Path, Working Days)
    dateFormat X
    axisFormat %s
    section Phase 1-3
    Discovery                 :a1, 0, 8d
    Backend Foundation        :a2, 8, 15d
    Auth & Authorization      :a3, 23, 25d
    section Phase 4-6
    Catalog                   :a4, 48, 30d
    Inventory                 :a5, 78, 32d
    Transfers                 :a6, 110, 16d
    Trips & Loading           :a7, 126, 26d
    POS & Shifts & Sales      :a8, 152, 34d
    Purchasing                :a9, 186, 44d
    section Phase 7-10
    Accounts                  :a10, 230, 24d
    Production                :a11, 254, 26d
    Packing                   :a12, 280, 12d
    Orders & Delivery         :a13, 292, 28d
    Dashboard/Reports/Settings :a14, 320, 40d
    section Phase 11-14
    Frontend Integration      :a15, 360, 45d
    Data Migration            :a16, 405, 25d
    Testing & Security        :a17, 430, 62d
    Deployment & Stabilize    :a18, 492, 30d
```

**المسار الحرج (بلا فجوات):** Discovery → Foundation → Auth → Catalog → Inventory → Transfers → Trips → POS → Purchasing → Accounts → Production → Packing → Orders → Dashboard → Frontend → Data Migration → Testing/Security → Deployment = **522 يوم عمل**.

---

## 2. مسار الفريق المتكامل — سيناريو C (توازٍ جزئي)

```mermaid
gantt
    title BY RASLAN → Laravel (Team Scenario C ~205 days)
    dateFormat X
    axisFormat %s
    section Backend-1
    Foundation                :b1, 0, 15d
    Auth                      :b2, 15, 25d
    Catalog                   :b3, 40, 30d
    Inventory                 :b4, 70, 32d
    Transfers                 :b5, 102, 16d
    Accounts                  :b6, 118, 24d
    section Backend-2
    Purchasing (Specs/PO)     :c1, 40, 26d
    receive_po (QA/Lots)      :c2, 66, 18d
    Production                :c3, 84, 26d
    Packing                   :c4, 110, 12d
    Orders & Delivery         :c5, 122, 28d
    section Shared / Frontend
    Trips & Loading           :d1, 118, 26d
    POS & Shifts & Sales      :d2, 118, 34d
    Dashboard/Reports/Settings:d3, 152, 40d
    Frontend Integration      :d4, 152, 45d
    section QA / DevOps
    Test bed build-up         :e1, 15, 60d
    Full Testing & Security   :e2, 165, 30d
    Data Migration            :e3, 160, 25d
    Deployment & Stabilize    :e4, 190, 15d
```

> **ملاحظة:** الأشرطة في السيناريو C **تقريبية للتوضيح**؛ التزامن الفعلي يتطلب **تجميد عقود API** قبل التوازي وإلا يرتفع معامل التكامل.

---

## 3. مناطق التوازي / الاعتماد (ASCII)

```
CRITICAL PATH (لا يمكن كسره):
Foundation ─► Auth ─► Catalog ─► Inventory ─► {POS, Purchasing} ─► Accounts
                                              │
                                              └─► Orders/Delivery ─► Dashboard ─► Frontend ─► Migration ─► Testing ─► Deploy

PARALLELIZABLE (مستقلة نسبيًا):
   ├─ Transfers  ‖ Trips  ‖ Packing  (بعد Inventory)
   ├─ Production ‖ Purchasing        (بعد Catalog)
   ├─ POS        ‖ Trips             (بعد Inventory)
   └─ Settings   ‖ Catalog           (بعد Foundation)

HARD SYNCS (نقاط التزامن الإجبارية):
   [S1] نهاية Foundation   → بداية كل شيء (فحص RLS = بوابة G1)
   [S2] نهاية Auth         → بداية أي موديول (الصلاحيات)
   [S3] نهاية Inventory    → بداية POS/Orders/Trips/Packing
   [S4] نهاية كل الموديولات→ بداية Frontend/Migration/Testing
```

---

## 4. مصفوفة التبعيات (Dependency Matrix)

| Task/Module | يعتمد على |
|---|---|
| Foundation | Discovery |
| Auth | Foundation |
| Catalog | Auth |
| Inventory | Catalog |
| Transfers | Inventory |
| Trips | Transfers |
| POS | Inventory + Catalog |
| Purchasing | Inventory + Catalog |
| Accounts | POS + Purchasing |
| Production | Catalog |
| Packing | Inventory + Production |
| Orders/Delivery | Inventory + POS + Accounts |
| Dashboard/Reports | كل الموديولات |
| Frontend | كل الموديولات |
| Data Migration | Frontend (لضمان مسار كتابة واحد) |
| Testing/Security | كل ما سبق |
| Deployment | Testing/Security |

---

## 5. خطوط التحقق (Milestone Lines)
| Line | اليوم | المعنى |
|---|---|---|
| G1 | D23 | RLS تعمل من Laravel — لو لا: **توقف** |
| G2 | D230 | مطابقة النتائج المالية/المخزنية |
| G3 | D430 | تطابق البيانات 100% |
| G4 | D492 | صفر Critical/High مفتوحة |
| 🚀 | D522 | الإنتاج بعد Stabilization |

> **ممنوع** «ضغط» الأشرطة الحمراء (Critical/High) لإظهار موعد أقرب؛ ذلك يُخفي مخاطر حقيقية ويخالف قواعد الـ Master Prompt (14/18).

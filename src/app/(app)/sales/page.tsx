import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe, can } from "@/lib/perms";
import { cairoDate } from "@/lib/time";
import PrintButton from "./PrintButton";
import styles from "./sales.module.css";
import {
  PiMagnifyingGlassBold,
  PiPlusBold,
  PiArrowClockwiseBold,
  PiEyeBold,
  PiPencilSimpleBold,
  PiTrashBold,
  PiPrinterBold,
  PiXBold,
  PiLockKeyOpenBold,
} from "react-icons/pi";

type Search = {
  from?: string;
  to?: string;
  loc?: string;
  cashier?: string;
  status?: string;
  q?: string;
  reconcile?: string;
  sort?: string;
  desc?: string;
  page?: string;
  shift?: string;
  sale?: string;
};

type ShiftRow = {
  id: number;
  location_id: string;
  location_name: string | null;
  cashier: string;
  cashier_name: string | null;
  opened_at: string;
  closed_at: string | null;
  opening_cash: number;
  counted_cash: number | null;
  expected_cash: number | null;
  status: string;
  invoice_count: number;
  sales_subtotal: number;
  sales_discount: number;
  sales_total: number;
  cash_gross: number;
  cash_change: number;
  cash_net: number;
  card_total: number;
  shift_expenses: number;
  difference: number | null;
};

type Report = {
  rows: ShiftRow[];
  summary: {
    shift_count: number;
    open_count: number;
    closed_count: number;
    invoice_count: number;
    sales_subtotal: number;
    sales_discount: number;
    sales_total: number;
    cash_net: number;
    card_total: number;
    shift_expenses: number;
    shortage_total: number;
    overage_total: number;
    mismatch_count: number;
  };
};

type SaleRow = {
  id: number;
  no: number;
  at: string;
  subtotal: number;
  discount: number;
  total: number;
  paid_cash: number;
  paid_card: number;
  change: number;
};

type ExpenseRow = {
  id: number;
  no: number;
  at: string;
  category_id: number;
  amount: number;
  paid_from: string;
  status: string;
  by: string;
  note: string | null;
};

const PAGE_SIZE = 25;
const number = (value: unknown) => Number(value ?? 0);
const amount = (value: number | null | undefined) =>
  value == null
    ? "—"
    : `${number(value).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ج`;

function validDate(value: string | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function addDays(day: string, days: number) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function time(value: string | null) {
  return value
    ? new Date(value).toLocaleString("en-GB", { timeZone: "Africa/Cairo", dateStyle: "medium", timeStyle: "short" })
    : "—";
}

function duration(opened: string, closed: string | null) {
  const minutes = Math.max(0, Math.floor(((closed ? new Date(closed) : new Date()).getTime() - new Date(opened).getTime()) / 60_000));
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const rest = minutes % 60;
  return days ? `${days} يوم ${hours} س` : `${hours} س ${rest} د`;
}

function Stat({ label, value, note, color }: { label: string; value: string; note?: string; color?: string }) {
  return (
    <div className="kpi">
      <span>{label}</span>
      <b className="num" style={color ? { color } : undefined}>{value}</b>
      {note && <small>{note}</small>}
    </div>
  );
}

export default async function Sales({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const me = await getMe();
  if (!can(me, "acc.view") && !can(me, "pos.shift")) redirect("/dashboard");

  const today = cairoDate();
  const defaultFrom = addDays(today, -6);
  const datesValid = validDate(sp.from) && validDate(sp.to) && sp.from <= sp.to;
  const from = datesValid ? String(sp.from) : defaultFrom;
  const to = datesValid ? String(sp.to) : today;
  const dateError = (sp.from || sp.to) && !datesValid
    ? "راجع تاريخ البداية والنهاية. تم عرض آخر 7 أيام."
    : null;
  const location = sp.loc ?? "";
  const cashier = sp.cashier ?? "";
  const status = ["all", "open", "closed"].includes(sp.status ?? "") ? sp.status! : "all";
  const reconcile = ["all", "short", "over", "match"].includes(sp.reconcile ?? "") ? sp.reconcile! : "all";
  const sort = ["opened", "sales", "diff"].includes(sp.sort ?? "") ? sp.sort! : "opened";
  const descending = sp.desc !== "asc";
  const query = (sp.q ?? "").trim().slice(0, 100);
  const requestedPage = Number.parseInt(sp.page ?? "1", 10);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const canViewExpenses = can(me, "acc.view");
  const sb = await supabaseServer();

  const [{ data: locations, error: locationsError }, { data: people, error: peopleError }] = await Promise.all([
    sb.from("locations").select("id,name").in("type", ["dark", "shop"]).order("sort"),
    sb.from("profiles").select("id,name").order("name"),
  ]);
  if (locationsError) throw new Error(`تعذر تحميل الفروع: ${locationsError.message}`);
  if (peopleError) throw new Error(`تعذر تحميل الموظفين: ${peopleError.message}`);

  // بناء استعلام الورديات مع الفلاتر
  const fromTs = new Date(`${from}T00:00:00+02:00`).toISOString();
  const toTs = new Date(`${to}T23:59:59+02:00`).toISOString();

  let shiftsQuery = sb.from("shifts").select("id,location_id,cashier,opened_at,closed_at,opening_cash,counted_cash,expected_cash,status").gte("opened_at", fromTs).lte("opened_at", toTs);

  if (location) shiftsQuery = shiftsQuery.eq("location_id", location);
  if (cashier) shiftsQuery = shiftsQuery.eq("cashier", cashier);
  if (status !== "all") shiftsQuery = shiftsQuery.eq("status", status);

  const { data: allShifts, error: shiftsError } = await shiftsQuery;
  if (shiftsError) throw new Error(`تعذر تحميل الورديات: ${shiftsError.message}`);

  let shifts = (allShifts ?? []) as unknown as ShiftRow[];

  // فلترة البحث (رقم الوردية أو اسم الكاشير)
  if (query) {
    const trimmedQuery = query.trim();
    const queryNum = Number(trimmedQuery);
    shifts = shifts.filter((sh) => {
      if (/^\d+$/.test(trimmedQuery) && Number(sh.id) === queryNum) return true;
      const cashierName = (people ?? []).find((p) => p.id === sh.cashier)?.name ?? "";
      if (cashierName.toLowerCase().includes(trimmedQuery.toLowerCase())) return true;
      return false;
    });
  }

  // جلب المبيعات لكل وردية
  const shiftIds = shifts.map((sh) => sh.id);
  const salesByShift = new Map<number, any[]>();
  if (shiftIds.length > 0) {
    const { data: allSales, error: salesErr } = await sb
      .from("sales")
      .select("shift_id,subtotal,discount,total,paid_cash,paid_card,change")
      .in("shift_id", shiftIds);
    if (salesErr) throw new Error(`تعذر تحميل المبيعات: ${salesErr.message}`);
    for (const sale of (allSales ?? [])) {
      const sid = sale.shift_id;
      if (!salesByShift.has(sid)) salesByShift.set(sid, []);
      salesByShift.get(sid)!.push(sale);
    }
  }

  // جلب المصروفات لكل وردية (لو عندنا صلاحية)
  const expensesByShift = new Map<number, any[]>();
  if (canViewExpenses && shiftIds.length > 0) {
    const { data: allExpenses, error: expErr } = await sb
      .from("expenses")
      .select("shift_id,amount,status")
      .in("shift_id", shiftIds)
      .eq("paid_from", "shift");
    if (expErr) throw new Error(`تعذر تحميل المصروفات: ${expErr.message}`);
    for (const exp of (allExpenses ?? [])) {
      const sid = exp.shift_id;
      if (!expensesByShift.has(sid)) expensesByShift.set(sid, []);
      expensesByShift.get(sid)!.push(exp);
    }
  }

  // بناء enriched rows
  const enrichedRows: ShiftRow[] = shifts.map((sh) => {
    const sales = salesByShift.get(sh.id) ?? [];
    const expenses = expensesByShift.get(sh.id) ?? [];

    const invoice_count = sales.length;
    const sales_subtotal = sales.reduce((s, item) => s + number(item.subtotal), 0);
    const sales_discount = sales.reduce((s, item) => s + number(item.discount), 0);
    const sales_total = sales.reduce((s, item) => s + number(item.total), 0);
    const cash_gross = sales.reduce((s, item) => s + number(item.paid_cash), 0);
    const cash_change = sales.reduce((s, item) => s + number(item.change), 0);
    const cash_net = sales.reduce((s, item) => s + number(item.paid_cash) - number(item.change), 0);
    const card_total = sales.reduce((s, item) => s + number(item.paid_card), 0);
    const shift_expenses = expenses.filter((e) => e.status !== "rejected").reduce((s, e) => s + number(e.amount), 0);
    const difference = sh.status === "closed" && sh.counted_cash != null && sh.expected_cash != null
      ? number(sh.counted_cash) - number(sh.expected_cash)
      : null;

    return {
      ...sh,
      location_name: locations?.find((l) => l.id === sh.location_id)?.name ?? null,
      cashier_name: people?.find((p) => p.id === sh.cashier)?.name ?? null,
      invoice_count,
      sales_subtotal,
      sales_discount,
      sales_total,
      cash_gross,
      cash_change,
      cash_net,
      card_total,
      shift_expenses,
      difference,
    };
  });

  // فلترة التسوية
  let selectedRows = enrichedRows;
  if (reconcile === "short") selectedRows = selectedRows.filter((r) => r.difference != null && r.difference < 0);
  else if (reconcile === "over") selectedRows = selectedRows.filter((r) => r.difference != null && r.difference > 0);
  else if (reconcile === "match") selectedRows = selectedRows.filter((r) => r.difference === 0);

  // الترتيب
  selectedRows.sort((a, b) => {
    let cmp = 0;
    if (sort === "opened") cmp = new Date(a.opened_at).getTime() - new Date(b.opened_at).getTime();
    else if (sort === "sales") cmp = number(a.sales_total) - number(b.sales_total);
    else if (sort === "diff") cmp = Math.abs(number(a.difference ?? 0)) - Math.abs(number(b.difference ?? 0));
    return descending ? -cmp : cmp;
  });

  // Pagination
  const totalRowsCount = selectedRows.length;
  const totalPagesCalc = Math.max(1, Math.ceil(totalRowsCount / PAGE_SIZE));
  const pageStart = (page - 1) * PAGE_SIZE;
  const pageRows = selectedRows.slice(pageStart, pageStart + PAGE_SIZE);

  // بناء الـ summary
  const report: Report = {
    rows: pageRows,
    summary: {
      shift_count: totalRowsCount,
      open_count: selectedRows.filter((r) => r.status === "open").length,
      closed_count: selectedRows.filter((r) => r.status === "closed").length,
      invoice_count: selectedRows.reduce((s, r) => s + r.invoice_count, 0),
      sales_subtotal: selectedRows.reduce((s, r) => s + number(r.sales_subtotal), 0),
      sales_discount: selectedRows.reduce((s, r) => s + number(r.sales_discount), 0),
      sales_total: selectedRows.reduce((s, r) => s + number(r.sales_total), 0),
      cash_net: selectedRows.reduce((s, r) => s + number(r.cash_net), 0),
      card_total: selectedRows.reduce((s, r) => s + number(r.card_total), 0),
      shift_expenses: selectedRows.reduce((s, r) => s + number(r.shift_expenses), 0),
      shortage_total: selectedRows.filter((r) => r.difference != null && r.difference < 0).reduce((s, r) => s + Math.abs(number(r.difference)), 0),
      overage_total: selectedRows.filter((r) => r.difference != null && r.difference > 0).reduce((s, r) => s + number(r.difference), 0),
      mismatch_count: selectedRows.filter((r) => r.difference != null && r.difference !== 0).length,
    },
  };

  const values: Record<string, string> = {
    from, to, loc: location, cashier, status, q: query, reconcile, sort,
    desc: descending ? "desc" : "asc", page: String(page),
  };
  const href = (changes: Record<string, string | undefined> = {}) => {
    const params = new URLSearchParams();
    for (const [key, current] of Object.entries({ ...values, ...changes })) {
      if (current) params.set(key, current);
    }
    const encoded = params.toString();
    return encoded ? `/sales?${encoded}` : "/sales";
  };
  const totalRows = number(report.summary.shift_count);
  const totalPages = Math.max(1, Math.ceil(totalRows / PAGE_SIZE));
  const shiftId = /^\d+$/.test(sp.shift ?? "") ? Number(sp.shift) : 0;
  const saleId = /^\d+$/.test(sp.sale ?? "") ? Number(sp.sale) : 0;

  let detailShift: ShiftRow | null = null;
  let detailSales: SaleRow[] = [];
  let detailExpenses: ExpenseRow[] = [];
  let expenseCategories = new Map<number, string>();
  let saleLines: { line: number; qty: number; unit_price: number; total: number; box_sn: number | null; items: { name: string; unit: string } | null }[] = [];
  let selectedSale: SaleRow | null = null;
  let detailError: string | null = null;

  if (sp.shift) {
    if (!shiftId) {
      detailError = "رقم الوردية غير صحيح.";
    } else {
      const { data: shift, error: shiftError } = await sb
        .from("shifts")
        .select("id,location_id,cashier,opened_at,closed_at,opening_cash,counted_cash,expected_cash,status")
        .eq("id", shiftId)
        .maybeSingle();
      if (shiftError) throw new Error(`تعذر تحميل الوردية: ${shiftError.message}`);
      if (!shift) {
        detailError = "الوردية غير موجودة أو ليس لديك صلاحية عرضها.";
      } else {
        const [{ data: sales, error: salesError }, expensesResult] = await Promise.all([
          sb.from("sales")
            .select("id,no,at,subtotal,discount,total,paid_cash,paid_card,change")
            .eq("shift_id", shiftId)
            .order("at", { ascending: true }),
          canViewExpenses
            ? sb.from("expenses")
                .select("id,no,at,category_id,amount,paid_from,status,by,note")
                .eq("shift_id", shiftId)
                .order("at", { ascending: true })
            : Promise.resolve({ data: [], error: null }),
        ]);
        if (salesError) throw new Error(`تعذر تحميل فواتير الوردية: ${salesError.message}`);
        if (expensesResult.error) throw new Error(`تعذر تحميل مصروفات الوردية: ${expensesResult.error.message}`);
        detailSales = (sales ?? []) as unknown as SaleRow[];
        detailExpenses = (expensesResult.data ?? []) as unknown as ExpenseRow[];
        detailShift = {
          ...shift,
          location_name: locations?.find((item) => item.id === shift.location_id)?.name ?? null,
          cashier_name: people?.find((item) => item.id === shift.cashier)?.name ?? null,
          invoice_count: detailSales.length,
          sales_subtotal: detailSales.reduce((sum, item) => sum + number(item.subtotal), 0),
          sales_discount: detailSales.reduce((sum, item) => sum + number(item.discount), 0),
          sales_total: detailSales.reduce((sum, item) => sum + number(item.total), 0),
          cash_gross: detailSales.reduce((sum, item) => sum + number(item.paid_cash), 0),
          cash_change: detailSales.reduce((sum, item) => sum + number(item.change), 0),
          cash_net: detailSales.reduce((sum, item) => sum + number(item.paid_cash) - number(item.change), 0),
          card_total: detailSales.reduce((sum, item) => sum + number(item.paid_card), 0),
          shift_expenses: detailExpenses.filter((item) => item.paid_from === "shift" && item.status !== "rejected").reduce((sum, item) => sum + number(item.amount), 0),
          difference: shift.status === "closed" && shift.counted_cash != null && shift.expected_cash != null
            ? number(shift.counted_cash) - number(shift.expected_cash)
            : null,
        } as ShiftRow;

        if (canViewExpenses && detailExpenses.length) {
          const categoryIds = [...new Set(detailExpenses.map((item) => Number(item.category_id)))];
          const { data: categories, error: categoriesError } = await sb.from("expense_categories").select("id,name").in("id", categoryIds);
          if (categoriesError) throw new Error(`تعذر تحميل بنود المصروفات: ${categoriesError.message}`);
          expenseCategories = new Map((categories ?? []).map((item) => [Number(item.id), item.name]));
        }

        if (saleId) {
          selectedSale = detailSales.find((item) => Number(item.id) === saleId) ?? null;
          if (!selectedSale) {
            detailError = "الفاتورة غير تابعة لهذه الوردية أو غير متاحة.";
          } else {
            const { data: lines, error: linesError } = await sb
              .from("sale_lines")
              .select("line,qty,unit_price,total,box_sn,items(name,unit)")
              .eq("sale_id", saleId)
              .order("line");
            if (linesError) throw new Error(`تعذر تحميل تفاصيل الفاتورة: ${linesError.message}`);
            saleLines = (lines ?? []) as unknown as typeof saleLines;
          }
        }
      }
    }
  }

  const summary = report.summary;
  const shortageColor = number(summary.shortage_total) ? "var(--bad)" : undefined;
  const overageColor = number(summary.overage_total) ? "var(--good)" : undefined;
  const appliedExpenses = detailExpenses
    .filter((item) => item.paid_from === "shift" && item.status !== "rejected")
    .reduce((sum, item) => sum + number(item.amount), 0);
  const currentExpected = detailShift
    ? number(detailShift.opening_cash) + number(detailShift.cash_net) - appliedExpenses
    : null;
  const shownExpected = detailShift?.status === "closed"
    ? detailShift.expected_cash
    : canViewExpenses ? currentExpected : null;
  const invoiceAverage = detailShift?.invoice_count ? detailShift.sales_total / detailShift.invoice_count : 0;
  const employeeNames = new Map((people ?? []).map((person) => [person.id as string, person.name as string]));

  // Helper for duration in hours:minutes format
  function durationShort(opened: string, closed: string | null) {
    const minutes = Math.max(0, Math.floor(((closed ? new Date(closed) : new Date()).getTime() - new Date(opened).getTime()) / 60_000));
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    if (hours === 0) return `${rest} د`;
    return `${hours} س ${rest} د`;
  }

  // Format date as YYYY-MM-DD for display
  function dateOnly(value: string) {
    return new Date(value).toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });
  }

  // Format time as 12-hour with AM/PM
  function time12(value: string | null) {
    return value
      ? new Date(value).toLocaleString("en-US", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: true })
      : "—";
  }

  // Reconciliation status text
  function reconcileText(diff: number | null) {
    if (diff == null) return null;
    if (diff === 0) return { text: "مطابق", color: "var(--good)" };
    if (diff < 0) return { text: `عجز ${amount(Math.abs(diff))}`, color: "var(--bad)" };
    return { text: `زيادة ${amount(diff)}`, color: "var(--good)" };
  }

  return (
    <>
      {/* Page title */}
      <div className={styles.pageTitle}>تقيل وردية</div>

      {/* Filter card with tabs */}
      <div className={styles.filterCard}>
        {/* Tabs */}
        <div className={styles.tabs}>
          <span className={styles.tabActive}>قائمة تقيل الورديات</span>
          <span className={styles.tab}>قائمة الشيفتات</span>
        </div>

        {/* Filter bar */}
        <form className={styles.filterBar}>
          <button type="submit" className={styles.addShiftBtn}>
            <PiPlusBold style={{ fontSize: 16 }} />
            إضافة شيفت
          </button>

          <div className={styles.filterInputs}>
            <div className={styles.searchGroup}>
              <div className={styles.searchWrapper}>
                <PiMagnifyingGlassBold style={{ fontSize: 16 }} />
                <input name="q" defaultValue={query} maxLength={100} placeholder="بحث بالاسم أو رقم الشيفت" />
                {query && (
                  <Link href={href({ q: "" })} className={styles.searchClear} title="مسح">
                    <PiXBold style={{ fontSize: 14 }} />
                  </Link>
                )}
              </div>
            </div>

            <select name="cashier" defaultValue={cashier} className={styles.filterSelect}>
              <option value="">كل الموظفين</option>
              {(people ?? []).map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
            </select>

            <select name="loc" defaultValue={location} className={styles.filterSelect}>
              <option value="">كل الفروع</option>
              {(locations ?? []).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>

            <select name="status" defaultValue={status} className={styles.filterSelect}>
              <option value="all">كل الحالات</option><option value="open">مفتوحة</option><option value="closed">مغلقة</option>
            </select>

            <div className={styles.dateGroup}>
              <input type="date" name="from" defaultValue={from} className={styles.dateInput} />
              <span className={styles.dateSep}>إلى</span>
              <input type="date" name="to" defaultValue={to} className={styles.dateInput} />
            </div>

            <Link href={href({})} className={styles.refreshBtn} title="تحديث">
              <PiArrowClockwiseBold style={{ fontSize: 16 }} />
            </Link>
          </div>
        </form>

        {dateError && <span className="err" role="alert">{dateError}</span>}
      </div>

      {/* Summary stats */}
      <div className="kpis">
        <Stat label="عدد الورديات" value={number(summary.shift_count).toLocaleString("en-US")} note={`${number(summary.invoice_count).toLocaleString("en-US")} فاتورة`} />
        <Stat label="مفتوحة" value={number(summary.open_count).toLocaleString("en-US")} />
        <Stat label="مغلقة" value={number(summary.closed_count).toLocaleString("en-US")} />
        <Stat label="إجمالي المبيعات" value={amount(number(summary.sales_total))} note={`قبل الخصم ${amount(number(summary.sales_subtotal))}`} />
        <Stat label="صافي المقبوضات النقدية" value={amount(number(summary.cash_net))} />
        <Stat label="مدفوعات الفيزا" value={amount(number(summary.card_total))} />
        <Stat label="الخصومات" value={amount(number(summary.sales_discount))} />
        {canViewExpenses && <Stat label="مصروفات درج الورديات" value={amount(number(summary.shift_expenses))} />}
        <Stat label="إجمالي العجز" value={amount(number(summary.shortage_total))} color={shortageColor} />
        <Stat label="إجمالي الزيادة" value={amount(number(summary.overage_total))} color={overageColor} />
        <Stat label="ورديات غير متطابقة" value={number(summary.mismatch_count).toLocaleString("en-US")} />
      </div>

      {/* Shifts table */}
      <section className="card" style={{ overflowX: "auto" }}>
        <div className="row" style={{ alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
          <h2 style={{ margin: 0 }}>قائمة الورديات</h2>
          <span className="muted">النتائج {totalRows ? (page - 1) * PAGE_SIZE + 1 : 0}–{Math.min(page * PAGE_SIZE, totalRows)} من {totalRows}</span>
        </div>
        <table className={styles.shiftTable}>
          <thead><tr>
            <th className={styles.thNum}>#</th>
            <th>الموظف</th>
            <th>المتجر</th>
            <th>بداية الشيفت</th>
            <th>نهاية الشيفت</th>
            <th>عدد الساعات</th>
            <th>رصيد بداية الدرج</th>
            <th>رصيد نهاية الدرج</th>
            <th className={styles.thReconcile}>الرصيد الحقيقي<br /><small>(بداية + مبيعات)</small></th>
            <th>التاريخ</th>
            <th>الحالة</th>
            <th className={styles.thActions}>الإجراءات</th>
          </tr></thead>
          <tbody>
            {report.rows.map((row) => {
              const diff = row.difference == null ? null : number(row.difference);
              const recon = reconcileText(diff);
              const minutes = Math.max(0, Math.floor(((row.closed_at ? new Date(row.closed_at) : new Date()).getTime() - new Date(row.opened_at).getTime()) / 60_000));
              const hours = Math.floor(minutes / 60);
              const mins = minutes % 60;
              const durationLabel = hours === 0 ? `${mins} د` : `${hours} س ${mins} د`;

              return (
                <tr key={row.id}>
                  <td className="num">{number(row.id)}</td>
                  <td>{row.cashier_name ?? employeeNames.get(row.cashier) ?? "—"}</td>
                  <td>{row.location_name ?? "-"}</td>
                  <td className="num">{time12(row.opened_at)}</td>
                  <td className="num">{row.closed_at ? time12(row.closed_at) : "-"}</td>
                  <td className="num">{row.closed_at ? durationLabel : "-"}</td>
                  <td className="num">{amount(number(row.opening_cash))}</td>
                  <td className="num">{row.status === "closed" && row.counted_cash != null ? amount(number(row.counted_cash)) : "-"}</td>
                  <td className="num">
                    {row.status === "closed" && diff != null ? (
                      <span style={{ color: recon?.color, fontWeight: 700 }}>
                        {amount(Math.abs(diff))}
                        <br />
                        <small style={{ color: recon?.color }}>{recon?.text}</small>
                      </span>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                  <td className="num">{dateOnly(row.opened_at)}</td>
                  <td>
                    <span className={styles.statusPill} data-status={row.status}>
                      {row.status === "open" ? "تشغـيل" : "مغلق"}
                    </span>
                  </td>
                  <td>
                    <div className={styles.actionBtns}>
                      <Link href={href({ shift: String(row.id), sale: "" })} className={styles.actionBtn} title="عرض التفاصيل" style={{ background: "#2d8a4e" }}>
                        <PiEyeBold style={{ fontSize: 14 }} />
                      </Link>
                      <span className={styles.actionBtn} title="تعديل" style={{ background: "#0891b2" }}>
                        <PiPencilSimpleBold style={{ fontSize: 14 }} />
                      </span>
                      <span className={styles.actionBtn} title="طباعة" style={{ background: "#374151" }}>
                        <PiPrinterBold style={{ fontSize: 14 }} />
                      </span>
                      {row.status === "open" && (
                        <span className={styles.actionBtn} title="تقيل الوردية" style={{ background: "#d97706" }}>
                          <PiLockKeyOpenBold style={{ fontSize: 14 }} />
                        </span>
                      )}
                      <span className={styles.actionBtn} title="حذف" style={{ background: "#dc2626" }}>
                        <PiTrashBold style={{ fontSize: 14 }} />
                      </span>
                    </div>
                  </td>
                </tr>
              );
            })}
            {!report.rows.length && <tr><td colSpan={12} className="muted">لا توجد ورديات تطابق الفلاتر المحددة.</td></tr>}
          </tbody>
        </table>
        <div className="row noprint" style={{ justifyContent: "space-between", alignItems: "center", marginTop: 12 }}>
          <Link className="btn" aria-disabled={page <= 1} href={href({ page: String(Math.max(1, page - 1)), shift: "", sale: "" })} style={{ pointerEvents: page <= 1 ? "none" : undefined, opacity: page <= 1 ? 0.5 : 1, textDecoration: "none" }}>السابق</Link>
          <span className="muted">صفحة {Math.min(page, totalPages)} من {totalPages}</span>
          <Link className="btn" aria-disabled={page >= totalPages} href={href({ page: String(Math.min(totalPages, page + 1)), shift: "", sale: "" })} style={{ pointerEvents: page >= totalPages ? "none" : undefined, opacity: page >= totalPages ? 0.5 : 1, textDecoration: "none" }}>التالي</Link>
        </div>
      </section>

      {sp.shift && (
        <section className="card" aria-live="polite">
          {detailError && <div className="badmsg" role="alert">{detailError}</div>}
          {!detailError && detailShift && (
            <div className={styles.printArea}>
              <div className="row noprint" style={{ justifyContent: "space-between", marginBottom: 12 }}>
                <h2 style={{ margin: 0 }}>تفاصيل الوردية #{detailShift.id}</h2>
                <div className="row" style={{ alignItems: "center" }}>
                  <PrintButton />
                  <Link className="btn" href={href({ shift: "", sale: "" })} style={{ textDecoration: "none" }}>إغلاق التفاصيل</Link>
                </div>
              </div>
              <header style={{ textAlign: "center", borderBottom: "1px solid var(--line)", paddingBottom: 12, marginBottom: 14 }}>
                <img src="/logo.png" alt="BY RASLAN" style={{ width: 100, height: "auto", objectFit: "contain" }} />
                <h2 style={{ justifyContent: "center", margin: "8px 0 4px" }}>تقرير الوردية #{detailShift.id}</h2>
                <span>{detailShift.location_name ?? detailShift.location_id} · {detailShift.cashier_name ?? employeeNames.get(detailShift.cashier) ?? "—"}</span>
              </header>

              <div className="grid2">
                <div className="note"><b>فتح الوردية:</b> {time(detailShift.opened_at)}</div>
                <div className="note"><b>إغلاق الوردية:</b> {time(detailShift.closed_at)}{!detailShift.closed_at && " — الوردية ما زالت مفتوحة"}</div>
                <div className="note"><b>مدة الوردية:</b> {duration(detailShift.opened_at, detailShift.closed_at)}</div>
                <div className="note"><b>الحالة:</b> {detailShift.status === "open" ? "مفتوحة" : "مغلقة"}</div>
              </div>

              <div className="kpis" style={{ marginTop: 14 }}>
                <Stat label="عدد الفواتير" value={String(detailShift.invoice_count)} />
                <Stat label="إجمالي المبيعات" value={amount(detailShift.sales_total)} note={`قبل الخصم ${amount(detailShift.sales_subtotal)}`} />
                <Stat label="الخصومات" value={amount(detailShift.sales_discount)} />
                <Stat label="متوسط الفاتورة" value={amount(invoiceAverage)} />
                <Stat label="صافي الكاش للدرج" value={amount(detailShift.cash_net)} note={`كاش مدفوع ${amount(detailShift.cash_gross)} · باقي للعملاء ${amount(detailShift.cash_change)}`} />
                <Stat label="مدفوعات الفيزا" value={amount(detailShift.card_total)} />
                {canViewExpenses && <Stat label="مصروفات درج الوردية" value={amount(appliedExpenses)} />}
              </div>

              <div className="card" style={{ marginTop: 14 }}>
                <h2>تسوية الدرج</h2>
                <table>
                  <tbody>
                    <tr><th>رصيد بداية الوردية</th><td className="num">{amount(number(detailShift.opening_cash))}</td></tr>
                    <tr><th>صافي المقبوضات النقدية (الكاش − الباقي)</th><td className="num">{amount(detailShift.cash_net)}</td></tr>
                    {canViewExpenses && <tr><th>مصروفات درج الوردية غير المرفوضة</th><td className="num">− {amount(appliedExpenses)}</td></tr>}
                    <tr><th>الرصيد المتوقع</th><td className="num"><b>{amount(shownExpected)}</b></td></tr>
                    <tr><th>الرصيد الفعلي عند الإغلاق</th><td className="num">{amount(detailShift.counted_cash)}</td></tr>
                    <tr>
                      <th>الفرق النهائي</th>
                      <td className="num" style={{ fontWeight: 800, color: detailShift.difference == null || detailShift.difference === 0 ? undefined : detailShift.difference < 0 ? "var(--bad)" : "var(--good)" }}>
                        {detailShift.difference == null ? "لم يتم الإغلاق بعد" : detailShift.difference === 0 ? "مطابق" : `${detailShift.difference < 0 ? "عجز" : "زيادة"} ${amount(Math.abs(detailShift.difference))}`}
                      </td>
                    </tr>
                  </tbody>
                </table>
                {!canViewExpenses && <p className="muted">تفاصيل المصروفات غير متاحة دون صلاحية عرض الحسابات.</p>}
                <p className="muted" style={{ marginBottom: 0 }}>حساب الرصيد يطابق منطق قاعدة البيانات: رصيد البداية + (الكاش المدفوع − الباقي) − مصروفات درج الوردية غير المرفوضة. المصروفات من البنك أو الخزينة العامة لا تخصم من درج الوردية.</p>
              </div>

              <div className="card" style={{ overflowX: "auto" }}>
                <h2>فواتير الوردية</h2>
                <table>
                  <thead><tr><th>رقم الفاتورة</th><th>الوقت</th><th>قبل الخصم</th><th>الخصم</th><th>الإجمالي</th><th>كاش</th><th>فيزا</th><th>الباقي</th><th className="noprint">التفاصيل</th></tr></thead>
                  <tbody>
                    {detailSales.map((sale) => (
                      <tr key={sale.id}>
                        <td className="num">#{sale.no}</td><td className="num">{time(sale.at)}</td><td className="num">{amount(number(sale.subtotal))}</td>
                        <td className="num">{amount(number(sale.discount))}</td><td className="num">{amount(number(sale.total))}</td>
                        <td className="num">{amount(number(sale.paid_cash))}</td><td className="num">{amount(number(sale.paid_card))}</td><td className="num">{amount(number(sale.change))}</td>
                        <td className="noprint"><Link href={href({ shift: String(detailShift.id), sale: String(sale.id) })}>عرض الفاتورة</Link></td>
                      </tr>
                    ))}
                    {!detailSales.length && <tr><td colSpan={9} className="muted">لا توجد فواتير مسجلة في الوردية.</td></tr>}
                  </tbody>
                </table>
                <p className="muted">النظام لا يسجل حالياً عميل الفاتورة أو حالات الإلغاء/المرتجعات؛ لذلك لا تظهر هذه البيانات في التقرير.</p>
              </div>

              {selectedSale && (
                <div className="card" style={{ overflowX: "auto" }}>
                  <h2>تفاصيل الفاتورة #{selectedSale.no}</h2>
                  <table>
                    <thead><tr><th>الصنف</th><th>الكمية</th><th>سعر الوحدة</th><th>الإجمالي</th></tr></thead>
                    <tbody>
                      {saleLines.map((line) => (
                        <tr key={line.line}>
                          <td>{line.items?.name ?? "صنف"}{line.box_sn != null && <span className="muted num"> · علبة #{line.box_sn}</span>}</td>
                          <td className="num">{number(line.qty).toLocaleString("en-US")} {line.items?.unit ?? ""}</td>
                          <td className="num">{amount(number(line.unit_price))}</td>
                          <td className="num">{amount(number(line.total))}</td>
                        </tr>
                      ))}
                      {!saleLines.length && <tr><td colSpan={4} className="muted">لا توجد تفاصيل أصناف لهذه الفاتورة.</td></tr>}
                    </tbody>
                  </table>
                  <div className="row noprint" style={{ justifyContent: "end", marginTop: 8 }}>
                    <Link className="btn" href={href({ shift: String(detailShift.id), sale: "" })} style={{ textDecoration: "none" }}>رجوع لتفاصيل الوردية</Link>
                  </div>
                </div>
              )}

              {canViewExpenses && (
                <div className="card" style={{ overflowX: "auto" }}>
                  <h2>مصروفات الوردية المرتبطة بالدرج</h2>
                  <table>
                    <thead><tr><th>رقم المصروف</th><th>التاريخ والوقت</th><th>البند</th><th>المبلغ</th><th>الحالة</th><th>سجله</th><th>ملاحظة</th></tr></thead>
                    <tbody>
                      {detailExpenses.map((expense) => (
                        <tr key={expense.id}>
                          <td className="num">#{expense.no}</td><td className="num">{time(expense.at)}</td>
                          <td>{expenseCategories.get(Number(expense.category_id)) ?? "—"}</td><td className="num">{amount(number(expense.amount))}</td>
                          <td>{expense.status === "ok" ? "مسجل" : expense.status === "pending" ? "معلق" : "مرفوض"}</td>
                          <td>{employeeNames.get(expense.by) ?? "—"}</td><td>{expense.note ?? "—"}</td>
                        </tr>
                      ))}
                      {!detailExpenses.length && <tr><td colSpan={7} className="muted">لا توجد مصروفات مرتبطة بالدرج في الوردية.</td></tr>}
                    </tbody>
                  </table>
                  <p className="muted">مصروفات البنك والخزينة العامة لا ترتبط برقم الوردية ولا تدخل في التسوية. المصروف المعلق غير المرفوض يدخل ضمن معادلة الإغلاق الحالية.</p>
                </div>
              )}

              <footer className="grid2" style={{ marginTop: 20 }}>
                <div className="note">توقيع الكاشير: ____________________</div>
                <div className="note">توقيع المسؤول: ____________________</div>
              </footer>
            </div>
          )}
        </section>
      )}

      {totalRows > PAGE_SIZE && (
        <div className="row noprint" style={{ justifyContent: "center", margin: "10px 0 20px" }}>
          <span className="muted">استخدم السابق والتالي للتنقل بين نتائج البحث.</span>
        </div>
      )}
    </>
  );
}

"use client";
import * as XLSX from "xlsx";

/** تنزيل الجدول إكسل */
export default function Xlsx({ name, rows }: { name: string; rows: Record<string, unknown>[] }) {
  const go = () => {
    const ws = XLSX.utils.json_to_sheet(rows); const wb = XLSX.utils.book_new(); wb.Workbook = { Views: [{ RTL: true }] };
    XLSX.utils.book_append_sheet(wb, ws, "تحت التكلفة"); XLSX.writeFile(wb, `${name}.xlsx`);
  };
  return <button className="btn ghost" onClick={go} disabled={!rows.length}>⬇ إكسل</button>;
}

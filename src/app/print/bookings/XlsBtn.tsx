"use client";
import * as XLSX from "xlsx";

/** إكسل بأكتر من شيت */
export default function XlsBtn({ sheets, name }: { sheets: Record<string, Record<string, unknown>[]>; name: string }) {
  return <button type="button" onClick={() => {
    const wb = XLSX.utils.book_new(); wb.Workbook = { Views: [{ RTL: true }] };
    for (const [n, rows] of Object.entries(sheets)) if (rows.length) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), n.slice(0, 31));
    if (!wb.SheetNames.length) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([{ "": "لا يوجد" }]), "فارغ");
    XLSX.writeFile(wb, `${name}.xlsx`);
  }}>⬇ إكسل</button>;
}

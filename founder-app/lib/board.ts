import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { sb } from "./supabase";

export type Board = {
  month: string; at: string;
  money: { code: string; name: string; bal: number }[];
  receivable: { customers: number; custody: number; online: number; suppliers: number; stock: number };
  pnl: { sales: number; cogs: number; opex: number };
  branches: { loc: string | null; name: string; sales: number; cogs: number; opex: number }[];
  expenses: { name: string; v: number }[];
  payroll: { status: string; people: number; gross: number; deductions: number; net: number; by_loc: { name: string; n: number; net: number }[] } | null;
  waiting: { approvals: number; payments_new: number; payments_returned: number };
};
export const MN = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
export const monthOf = (off: number) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - off); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`; };
export const monthLabel = (m: string) => `${MN[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;

/** لوحة المؤسس لشهر (off = كام شهر لورا) — بتتحدّث كل ما الشاشة تتفتح */
export function useBoard(off = 0) {
  const [b, setB] = useState<Board | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    const { data, error } = await sb.rpc("founder_board", { p_month: monthOf(off) });
    if (error) setErr(error.message); else { setErr(null); setB(data as Board); }
  }, [off]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  return { b, err, load };
}

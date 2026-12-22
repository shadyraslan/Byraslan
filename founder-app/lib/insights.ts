import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { sb } from "./supabase";

export type Ins = {
  days: number; from: string; to: string;
  daily: { d: string; pos: number; app: number; other: number }[];
  by_loc: { id: string; name: string; pos: number; pos_n: number; online: number }[];
  app: { orders: number; delivered: number; cancelled: number; sales: number; avg: number; customers: number; delivery_fees: number };
  app_top: { name: string; q: number; v: number }[];
  now: { loc: string | null; name: string; people: { id: string; name: string; since: string }[] }[];
  staff_total: number;
  staff: { id: string; name: string; job: string | null; loc: string | null; in: boolean; place: string }[];
  cashiers: { id: string; name: string; n: number; v: number }[];
  riders: { name: string; n: number; mins: number }[];
  attendance: { id: string; name: string; days: number }[];
  stock: { id: string; name: string; type: string; value: number; items: number; low: number; neg: number }[];
};
export function useIns(days: number) {
  const [d, setD] = useState<Ins | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    const { data, error } = await sb.rpc("founder_insights", { p_days: days });
    if (error) setErr(error.message); else { setErr(null); setD(data as Ins); }
  }, [days]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  return { d, err, load };
}

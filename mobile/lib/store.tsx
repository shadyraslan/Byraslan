import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { apiPost, apiGet, getToken, clearToken } from "./api";
import type { Config, MenuItem, Me } from "./types";
import { registerPush } from "./push";

type Session = { token: string } | null;

const sessionFromToken = (token: string | null): Session => (token ? { token } : null);
type Cart = Record<number, number>;
type Ctx = {
  session: Session;
  ready: boolean;
  config: Config | null;
  me: Me | null;
  refreshMe: () => Promise<void>;
  signOut: () => Promise<void>;
  setSessionToken: (token: string) => Promise<void>;
  branch: string | null;
  setBranch: (b: string) => void;
  menu: MenuItem[] | null;
  loadMenu: () => Promise<void>;
  cart: Cart;
  add: (m: MenuItem, dir: 1 | -1) => void;
  setQty: (id: number, q: number) => void;
  clearCart: () => void;
};
const C = createContext<Ctx | null>(null);
export const useApp = () => useContext(C)!;

export const stepOf = (m: { sold_by: string; unit: string }) => (m.sold_by === "piece" || m.unit === "قطعة" ? 1 : 0.5);

export function AppProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [config, setConfig] = useState<Config | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [branch, setBranchS] = useState<string | null>(null);
  const [menu, setMenu] = useState<MenuItem[] | null>(null);
  const [cart, setCart] = useState<Cart>({});

  useEffect(() => {
    (async () => {
      try {
        const [b, c, token] = await Promise.all([AsyncStorage.getItem("branch"), AsyncStorage.getItem("cart"), getToken()]);
        if (b) setBranchS(b);
        if (c) setCart(JSON.parse(c));
        if (token) setSession(sessionFromToken(token));
      } catch {}
      try {
        const data = await apiGet<Config>("/api/rpc/app_config", false);
        if (data) setConfig(data as Config);
      } catch {}
      setReady(true);
    })();
  }, []);

  const refreshMe = useCallback(async () => {
    const token = await getToken();
    if (!token) { setMe(null); setSession(null); return; }
    setSession(sessionFromToken(token));
    try {
      const data = await apiPost("/api/rpc/app_me", {}, true);
      if (data && !(data as any).message) {
        const m = data as Me;
        setMe(m);
        const def = m.addresses?.find((a) => a.is_default) ?? m.addresses?.[0];
        if (def?.location_id) setBranch(def.location_id);
      }
    } catch {
      // token invalid
      await clearToken();
      setSession(null);
      setMe(null);
    }
  }, []);

  useEffect(() => {
    if (session) {
      refreshMe();
      registerPush().catch(() => {});
    } else {
      setMe(null);
    }
  }, [session?.token]);

  const setSessionToken = async (token: string) => {
    setSession({ token });
  };

  const signOut = async () => {
    try { await apiPost("/api/auth/logout", {}, true); } catch {}
    await clearToken();
    setSession(null);
    setMe(null);
  };

  const setBranch = (b: string) => {
    setBranchS((old) => {
      if (old !== b) { setMenu(null); }
      return b;
    });
    AsyncStorage.setItem("branch", b).catch(() => {});
  };

  const loadMenu = useCallback(async () => {
    if (!branch) return;
    const data = await apiGet<MenuItem[]>("/api/rpc/app_menu", false);
    setMenu(((data ?? []) as MenuItem[]).map((m: any) => ({ ...m, price: Number(m.price), available: Number(m.available) })));
  }, [branch]);

  useEffect(() => { loadMenu().catch(() => {}); }, [loadMenu]);

  const save = (c: Cart) => { AsyncStorage.setItem("cart", JSON.stringify(c)).catch(() => {}); return c; };
  const add = (m: MenuItem, dir: 1 | -1) =>
    setCart((c) => {
      const q = Math.max(0, Math.round(((c[m.item_id] ?? 0) + dir * stepOf(m)) * 10) / 10);
      const n = { ...c };
      if (q) n[m.item_id] = q; else delete n[m.item_id];
      return save(n);
    });
  const setQty = (id: number, q: number) => setCart((c) => { const n = { ...c }; if (q > 0) n[id] = q; else delete n[id]; return save(n); });
  const clearCart = () => setCart(save({}));

  const v = useMemo(() => ({ session, ready, config, me, refreshMe, signOut, setSessionToken, branch, setBranch, menu, loadMenu, cart, add, setQty, clearCart }), [session, ready, config, me, refreshMe, branch, menu, loadMenu, cart]);
  return <C.Provider value={v}>{children}</C.Provider>;
}

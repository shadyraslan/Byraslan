import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { sb } from "./supabase";
import type { Address, Config, District, Geo, MenuItem, Profile } from "./types";
import { myPosition, spotOf, whyNot } from "./geo";
import { registerPush } from "./push";

// التطبيق شغال كزائر: البيانات والعناوين وأرقام الطلبات محفوظة على الموبايل، والطلب بيتبعت بالحي والاسم والموبايل
type Cart = Record<number, number>;
type Ctx = {
  ready: boolean;
  seen: boolean; markSeen: () => void;
  config: Config | null;
  profile: Profile; saveProfile: (p: Partial<Profile>) => void;
  saveAddress: (a: Omit<Address, "id"> & { id?: string }) => void; removeAddress: (id: string) => void;
  district: District | null; setDistrict: (id: number) => void; branch: string | null;
  geo: Geo | null; locate: () => Promise<Geo>; goGeneral: (msg?: string, district?: number) => void; locating: boolean;
  menu: MenuItem[] | null; loadMenu: () => Promise<void>;
  cart: Cart; add: (m: MenuItem, dir: 1 | -1) => void; setQty: (id: number, q: number) => void; clearCart: () => void;
  tokens: string[]; addToken: (t: string) => void;
  favs: number[]; toggleFav: (id: number) => void;
};
const C = createContext<Ctx | null>(null);
export const useApp = () => useContext(C)!;
export const stepOf = (m: { sold_by: string; unit: string }) => (m.sold_by === "piece" || m.unit === "قطعة" ? 1 : 0.5);
const put = (k: string, v: unknown) => AsyncStorage.setItem(k, JSON.stringify(v)).catch(() => {});

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [seen, setSeen] = useState(false);
  const [config, setConfig] = useState<Config | null>(null);
  const [profile, setProfile] = useState<Profile>({ name: "", phone: "", addresses: [] });
  const [distId, setDistId] = useState<number | null>(null);
  const [menu, setMenu] = useState<MenuItem[] | null>(null);
  const [cart, setCart] = useState<Cart>({});
  const [tokens, setTokens] = useState<string[]>([]);
  const [favs, setFavs] = useState<number[]>([]);
  const [geo, setGeoS] = useState<Geo | null>(null);
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const v = await AsyncStorage.multiGet(["seen", "district", "cart", "profile", "tokens", "favs", "geo"]);
        const g = Object.fromEntries(v.map(([k, x]) => [k, x ? JSON.parse(x) : null]));
        if (g.seen) setSeen(true);
        if (g.district) setDistId(Number(g.district));
        if (g.cart) setCart(g.cart);
        if (g.profile) setProfile(g.profile);
        if (g.tokens) setTokens(g.tokens);
        if (g.favs) setFavs(g.favs);
        if (g.geo) setGeoS(g.geo);
      } catch {}
      setReady(true);
    })();
    sb.rpc("app_config").then(({ data }) => data && setConfig(data as Config));
  }, []);

  const markSeen = () => { setSeen(true); put("seen", true); };
  const setDistrict = useCallback((id: number) => { setDistId(id); put("district", id); }, []);
  const setGeo = useCallback((g: Geo) => { setGeoS(g); put("geo", g); }, []);
  // الأسعار العامة: الفرع الافتراضي من غير مكان (العميل يتفرّج، والمكان بيتطلب عند الطلب)
  const goGeneral = useCallback((msg?: string, d?: number) => {
    const id = d ?? config?.default?.district;
    if (id) setDistrict(id);
    setGeo({ general: true, msg });
  }, [config, setDistrict, setGeo]);
  // مكان العميل → أقرب فرع وسعر التوصيل بالمسافة
  const locate = useCallback(async (): Promise<Geo> => {
    setLocating(true);
    try {
      const p = await myPosition();
      if (!p) { const g = { general: true, msg: "حدد مكانك عشان تشوف المتاح عندك وسعر التوصيل" }; goGeneral(g.msg); return g; }
      const s = await spotOf(p.lat, p.lng);
      if (!s.ok || !s.district) { const g = { general: true, msg: whyNot(s) }; goGeneral(g.msg); return g; }
      setDistrict(s.district);
      const g: Geo = { lat: p.lat, lng: p.lng, km: s.km, fee: s.fee, general: false };
      setGeo(g); return g;
    } finally { setLocating(false); }
  }, [goGeneral, setDistrict, setGeo]);
  // أول مرة (أو المنطقة القديمة اتشالت): المنيو يفتح بالأسعار العامة لحد ما العميل يحدد مكانه
  useEffect(() => {
    if (!ready || !config) return;
    const ok = distId != null && config.districts.some((d) => d.id === distId && d.branch);
    if (!ok && config.default?.district) goGeneral(geo?.msg ?? "حدد مكانك عشان تشوف المتاح عندك وسعر التوصيل");
  }, [ready, config]); // eslint-disable-line react-hooks/exhaustive-deps
  const saveProfile = (p: Partial<Profile>) => setProfile((o) => { const n = { ...o, ...p }; put("profile", n); return n; });
  const saveAddress = (a: Omit<Address, "id"> & { id?: string }) => setProfile((o) => {
    const id = a.id ?? String(Date.now());
    let L = o.addresses.filter((x) => x.id !== id);
    if (a.is_default || !L.length) L = L.map((x) => ({ ...x, is_default: false }));
    L = [...L, { ...a, id, is_default: a.is_default || !L.some((x) => x.is_default) }];
    const n = { ...o, addresses: L }; put("profile", n);
    if (a.is_default || L.length === 1) setDistrict(a.district_id);
    return n;
  });
  const removeAddress = (id: string) => setProfile((o) => { const n = { ...o, addresses: o.addresses.filter((x) => x.id !== id) }; put("profile", n); return n; });

  const district = config?.districts.find((d) => d.id === distId) ?? null;
  // الإشعارات: الجهاز بيتسجّل برقم العميل ومنطقته (لو التطبيق مبني بحساب Expo)
  useEffect(() => { if (ready) registerPush(profile.phone, distId); }, [ready, profile.phone, distId]);
  const branch = district?.branch ?? null;
  const loadMenu = useCallback(async () => {
    if (!branch) { setMenu(null); return; }
    // السيرفر بيرجّع 1000 صف بس في المرة — بنجيب الكتالوج كله على صفحات
    const data: MenuItem[] = [];
    for (let from = 0; from < 50000; from += 1000) {
      const { data: page, error } = await sb.rpc("app_catalog2", { p_loc: branch }).range(from, from + 999);
      if (error || !page) break;
      data.push(...(page as MenuItem[]));
      if (page.length < 1000) break;
    }
    setMenu((data as MenuItem[]).map((m) => ({ ...m, price: Number(m.price), old_price: m.old_price == null ? null : Number(m.old_price), pct: Number(m.pct), available: Number(m.available) })));
  }, [branch]);
  useEffect(() => { setMenu(null); loadMenu(); }, [loadMenu]);
  // صنف اتشال من القايمة (خلص أو اتقفل) بيتشال من السلة كمان — عشان سعره مايفضلش محسوب
  useEffect(() => {
    if (!menu) return;
    const ids = new Set(menu.map((m) => m.item_id));
    setCart((c) => { const gone = Object.keys(c).filter((id) => !ids.has(Number(id))); if (!gone.length) return c; const n = { ...c }; gone.forEach((id) => delete n[Number(id)]); return saveCart(n); });
  }, [menu]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveCart = (c: Cart) => { put("cart", c); return c; };
  const add = (m: MenuItem, dir: 1 | -1) => setCart((c) => {
    const q = Math.max(0, Math.round(((c[m.item_id] ?? 0) + dir * stepOf(m)) * 10) / 10);
    const n = { ...c }; if (q) n[m.item_id] = q; else delete n[m.item_id];
    return saveCart(n);
  });
  const setQty = (id: number, q: number) => setCart((c) => { const n = { ...c }; if (q > 0) n[id] = q; else delete n[id]; return saveCart(n); });
  const clearCart = () => setCart(saveCart({}));
  const addToken = (t: string) => setTokens((o) => { const n = [t, ...o.filter((x) => x !== t)].slice(0, 50); put("tokens", n); return n; });
  const toggleFav = (id: number) => setFavs((o) => { const n = o.includes(id) ? o.filter((x) => x !== id) : [...o, id]; put("favs", n); return n; });

  const v = useMemo(() => ({ ready, seen, markSeen, config, profile, saveProfile, saveAddress, removeAddress, district, setDistrict, branch, geo, locate, goGeneral, locating, menu, loadMenu, cart, add, setQty, clearCart, tokens, addToken, favs, toggleFav }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ready, seen, config, profile, district, setDistrict, branch, geo, locate, goGeneral, locating, menu, loadMenu, cart, tokens, favs]);
  return <C.Provider value={v}>{children}</C.Provider>;
}

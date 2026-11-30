"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from "react";
import type { BundleId } from "@/config/store";
import { store } from "@/config/store";
import type { BundleOffer, CartItemId, CartLine, Catalog, UpsellOffer } from "@/lib/types";
import { cents } from "@/lib/money";
import { track } from "@/lib/analytics";

const CART_KEY = "ng-cart-v1";
export const MAX_QTY = 10;

type Action =
  | { type: "hydrate"; lines: CartLine[] }
  | { type: "add"; id: CartItemId; quantity: number }
  | { type: "set"; id: CartItemId; quantity: number }
  | { type: "swap"; from: CartItemId; to: CartItemId }
  | { type: "remove"; id: CartItemId }
  | { type: "clear" };

function reducer(state: CartLine[], a: Action): CartLine[] {
  switch (a.type) {
    case "hydrate":
      return a.lines;
    case "add": {
      const existing = state.find((l) => l.id === a.id);
      if (existing)
        return state.map((l) => (l.id === a.id ? { ...l, quantity: Math.min(MAX_QTY, l.quantity + a.quantity) } : l));
      return [...state, { id: a.id, quantity: Math.min(MAX_QTY, a.quantity) }];
    }
    case "set":
      if (a.quantity <= 0) return state.filter((l) => l.id !== a.id);
      return state.map((l) => (l.id === a.id ? { ...l, quantity: Math.min(MAX_QTY, a.quantity) } : l));
    case "swap": {
      if (a.from === a.to) return state;
      const from = state.find((l) => l.id === a.from);
      if (!from) return state;
      const rest = state.filter((l) => l.id !== a.from);
      const target = rest.find((l) => l.id === a.to);
      if (target) return rest.map((l) => (l.id === a.to ? { ...l, quantity: Math.min(MAX_QTY, l.quantity + from.quantity) } : l));
      const idx = state.findIndex((l) => l.id === a.from);
      const next = [...rest];
      next.splice(idx, 0, { id: a.to, quantity: from.quantity });
      return next;
    }
    case "remove":
      return state.filter((l) => l.id !== a.id);
    case "clear":
      return [];
  }
}

export interface ResolvedLine {
  id: CartItemId;
  quantity: number;
  title: string;
  subtitle: string;
  unitPrice: number;
  lineTotal: number;
  units: number;
  merchandiseId: string;
  available: boolean;
  offer: BundleOffer | UpsellOffer;
}

export interface Toast {
  id: number;
  title: string;
  body?: string;
  tone?: "default" | "error";
}

interface StoreCtx {
  catalog: Catalog;
  lines: ResolvedLine[];
  hydrated: boolean;
  itemCount: number;
  subtotal: number;
  savings: number;
  selectedBundle: BundleId;
  setSelectedBundle: (id: BundleId, source?: string) => void;
  addItem: (id: CartItemId, quantity?: number, opts?: { openDrawer?: boolean; source?: string }) => void;
  setQuantity: (id: CartItemId, quantity: number) => void;
  swapBundle: (from: CartItemId, to: BundleId) => void;
  removeItem: (id: CartItemId) => void;
  clearCart: () => void;
  drawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  toasts: Toast[];
  notify: (t: Omit<Toast, "id">) => void;
  dismissToast: (id: number) => void;
  bundle: (id: BundleId) => BundleOffer | undefined;
  singlePrice: number;
}

const Ctx = createContext<StoreCtx | null>(null);

export function useStore() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useStore must be used inside <StoreProvider>");
  return c;
}

export function StoreProvider({ catalog, children }: { catalog: Catalog; children: React.ReactNode }) {
  const [raw, dispatch] = useReducer(reducer, []);
  const [hydrated, setHydrated] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastId = useRef(0);

  const initialBundle =
    catalog.bundles.find((b) => b.id === store.defaultBundle && b.available)?.id ??
    catalog.bundles.find((b) => b.available)?.id ??
    store.defaultBundle;
  const [selectedBundle, setSelected] = useState<BundleId>(initialBundle);

  // Hydrate cart from storage after mount (avoids SSR mismatch).
  useEffect(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem(CART_KEY) || "[]") as CartLine[];
      if (Array.isArray(parsed)) {
        const valid = parsed.filter(
          (l) => l && typeof l.quantity === "number" && l.quantity > 0 && (l.id === "upsell" || catalog.bundles.some((b) => b.id === l.id)),
        );
        dispatch({ type: "hydrate", lines: valid.map((l) => ({ id: l.id, quantity: Math.min(MAX_QTY, Math.floor(l.quantity)) })) });
      }
    } catch {}
    setHydrated(true);
  }, [catalog.bundles]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(raw));
    } catch {}
  }, [raw, hydrated]);

  // Keep tabs in sync.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== CART_KEY) return;
      try {
        dispatch({ type: "hydrate", lines: JSON.parse(e.newValue || "[]") });
      } catch {}
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const bundle = useCallback((id: BundleId) => catalog.bundles.find((b) => b.id === id), [catalog.bundles]);
  const singlePrice = catalog.bundles.find((b) => b.id === "single")?.price ?? store.bundles[0].fallbackPrice;

  const lines = useMemo<ResolvedLine[]>(() => {
    const out: ResolvedLine[] = [];
    for (const l of raw) {
      if (l.id === "upsell") {
        const u = catalog.upsell;
        if (!u) continue; // upsell no longer available
        out.push({
          id: l.id,
          quantity: l.quantity,
          title: u.name,
          subtitle: "Add-on",
          unitPrice: u.price,
          lineTotal: cents(u.price * l.quantity),
          units: 1,
          merchandiseId: u.merchandiseId,
          available: u.available,
          offer: u,
        });
      } else {
        const b = catalog.bundles.find((x) => x.id === l.id);
        if (!b) continue;
        out.push({
          id: l.id,
          quantity: l.quantity,
          title: store.productName,
          subtitle: `${b.label} · ${b.units} ${b.units === 1 ? "GlowBar" : "GlowBars"}`,
          unitPrice: b.price,
          lineTotal: cents(b.price * l.quantity),
          units: b.units,
          merchandiseId: b.merchandiseId,
          available: b.available,
          offer: b,
        });
      }
    }
    return out;
  }, [raw, catalog]);

  const subtotal = cents(lines.reduce((s, l) => s + l.lineTotal, 0));
  const itemCount = lines.reduce((s, l) => s + l.quantity, 0);
  const savings = cents(
    lines.reduce((s, l) => (l.id === "upsell" ? s : s + Math.max(0, singlePrice * l.units - l.unitPrice) * l.quantity), 0),
  );

  const notify = useCallback((t: Omit<Toast, "id">) => {
    const id = ++toastId.current;
    setToasts((ts) => [...ts.slice(-2), { ...t, id }]);
    window.setTimeout(() => setToasts((ts) => ts.filter((x) => x.id !== id)), 3800);
  }, []);
  const dismissToast = useCallback((id: number) => setToasts((ts) => ts.filter((x) => x.id !== id)), []);

  const itemFor = useCallback(
    (id: CartItemId, quantity = 1) => {
      if (id === "upsell" && catalog.upsell)
        return { id: catalog.upsell.merchandiseId, name: catalog.upsell.name, price: catalog.upsell.price, quantity };
      const b = catalog.bundles.find((x) => x.id === id);
      return b ? { id: b.merchandiseId, name: store.productName, variant: b.label, price: b.price, quantity } : null;
    },
    [catalog],
  );

  const addItem = useCallback<StoreCtx["addItem"]>(
    (id, quantity = 1, opts) => {
      const item = itemFor(id, quantity);
      if (!item) return;
      const offer = id === "upsell" ? catalog.upsell : catalog.bundles.find((b) => b.id === id);
      if (!offer?.available) {
        notify({ title: "Currently unavailable", body: "This option is out of stock right now.", tone: "error" });
        return;
      }
      dispatch({ type: "add", id, quantity });
      track(id === "upsell" ? { name: "upsell_add", item, value: cents(item.price * quantity) } : { name: "add_to_cart", item, value: cents(item.price * quantity) });
      if (opts?.openDrawer !== false) setDrawerOpen(true);
      else notify({ title: "Added to cart", body: id === "upsell" ? item.name : `${store.productName} · ${item.variant}` });
    },
    [catalog, itemFor, notify],
  );

  const setQuantity = useCallback((id: CartItemId, quantity: number) => dispatch({ type: "set", id, quantity }), []);
  const removeItem = useCallback(
    (id: CartItemId) => {
      const line = raw.find((l) => l.id === id);
      const item = itemFor(id, line?.quantity ?? 1);
      if (item) track({ name: "remove_from_cart", item, value: cents(item.price * (line?.quantity ?? 1)) });
      dispatch({ type: "remove", id });
    },
    [raw, itemFor],
  );
  const swapBundle = useCallback((from: CartItemId, to: BundleId) => dispatch({ type: "swap", from, to }), []);
  const clearCart = useCallback(() => dispatch({ type: "clear" }), []);

  const setSelectedBundle = useCallback(
    (id: BundleId, source = "selector") => {
      setSelected(id);
      const item = itemFor(id);
      if (item) track({ name: "select_bundle", item: { ...item, variant: `${item.variant} (${source})` } });
    },
    [itemFor],
  );

  // Lock page scroll while the drawer is open.
  useEffect(() => {
    if (!drawerOpen) return;
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = prev;
    };
  }, [drawerOpen]);

  const openDrawer = useCallback(() => setDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  const value: StoreCtx = {
    catalog,
    lines,
    hydrated,
    itemCount,
    subtotal,
    savings,
    selectedBundle,
    setSelectedBundle,
    addItem,
    setQuantity,
    swapBundle,
    removeItem,
    clearCart,
    drawerOpen,
    openDrawer,
    closeDrawer,
    toasts,
    notify,
    dismissToast,
    bundle,
    singlePrice,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

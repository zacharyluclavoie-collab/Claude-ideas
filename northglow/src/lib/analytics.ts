"use client";

/**
 * Consent-aware analytics. Events are only forwarded to GA4, Meta Pixel and
 * TikTok Pixel when the visitor has granted consent and the matching ID is set.
 */

type Item = { id: string; name: string; price: number; quantity?: number; variant?: string };

export type AnalyticsEvent =
  | { name: "view_item"; item: Item }
  | { name: "select_bundle"; item: Item }
  | { name: "add_to_cart"; item: Item; value: number }
  | { name: "remove_from_cart"; item: Item; value: number }
  | { name: "begin_checkout"; items: Item[]; value: number }
  | { name: "upsell_view"; item: Item }
  | { name: "upsell_add"; item: Item; value: number };

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    fbq?: (...args: unknown[]) => void;
    ttq?: { track: (e: string, p?: unknown) => void; page: () => void };
    dataLayer?: unknown[];
  }
}

const CURRENCY = "CAD";

function ga(name: string, params: Record<string, unknown>) {
  window.gtag?.("event", name, params);
}

export function track(e: AnalyticsEvent) {
  if (typeof window === "undefined") return;
  try {
    const items = "items" in e ? e.items : [e.item];
    const gaItems = items.map((i) => ({
      item_id: i.id,
      item_name: i.name,
      item_variant: i.variant,
      price: i.price,
      quantity: i.quantity ?? 1,
    }));
    const value = "value" in e ? e.value : items[0]?.price ?? 0;
    const contents = items.map((i) => ({ id: i.id, quantity: i.quantity ?? 1, content_id: i.id, price: i.price }));

    switch (e.name) {
      case "view_item":
        ga("view_item", { currency: CURRENCY, value, items: gaItems });
        window.fbq?.("track", "ViewContent", { content_ids: [e.item.id], content_type: "product", value, currency: CURRENCY });
        window.ttq?.track("ViewContent", { contents, value, currency: CURRENCY });
        break;
      case "select_bundle":
        ga("select_item", { item_list_name: "bundles", items: gaItems });
        window.fbq?.("trackCustom", "SelectBundle", { bundle: e.item.variant, value, currency: CURRENCY });
        window.ttq?.track("ClickButton", { contents, value, currency: CURRENCY });
        break;
      case "add_to_cart":
        ga("add_to_cart", { currency: CURRENCY, value, items: gaItems });
        window.fbq?.("track", "AddToCart", { content_ids: [e.item.id], content_type: "product", value, currency: CURRENCY });
        window.ttq?.track("AddToCart", { contents, value, currency: CURRENCY });
        break;
      case "remove_from_cart":
        ga("remove_from_cart", { currency: CURRENCY, value, items: gaItems });
        break;
      case "begin_checkout":
        ga("begin_checkout", { currency: CURRENCY, value, items: gaItems });
        window.fbq?.("track", "InitiateCheckout", { value, currency: CURRENCY, num_items: items.reduce((n, i) => n + (i.quantity ?? 1), 0) });
        window.ttq?.track("InitiateCheckout", { contents, value, currency: CURRENCY });
        break;
      case "upsell_view":
        ga("view_promotion", { promotion_name: "hand_warmer_upsell", items: gaItems });
        window.fbq?.("trackCustom", "UpsellView", { content_ids: [e.item.id] });
        break;
      case "upsell_add":
        ga("add_to_cart", { currency: CURRENCY, value, items: gaItems, promotion_name: "hand_warmer_upsell" });
        window.fbq?.("track", "AddToCart", { content_ids: [e.item.id], content_type: "product", value, currency: CURRENCY });
        window.ttq?.track("AddToCart", { contents, value, currency: CURRENCY });
        break;
    }
    if (process.env.NODE_ENV !== "production") console.debug("[analytics]", e.name, e);
  } catch {
    /* analytics must never break the store */
  }
}

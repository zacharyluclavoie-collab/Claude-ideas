import { NextResponse } from "next/server";
import { getCatalog } from "@/lib/catalog";
import { createShopifyCheckout } from "@/lib/shopify";
import type { CartItemId } from "@/lib/types";

const MAX_QTY = 10;

/**
 * Turns the local cart into a Shopify cart and returns Shopify's hosted,
 * secure checkout URL. Prices and inventory are enforced by Shopify.
 */
export async function POST(req: Request) {
  const catalog = await getCatalog();
  if (catalog.mode !== "shopify")
    return NextResponse.json({ error: "Checkout isn’t connected yet.", code: "checkout_not_connected" }, { status: 503 });

  let body: { lines?: { id: CartItemId; quantity: number }[] };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const lines: { merchandiseId: string; quantity: number }[] = [];
  for (const l of body.lines ?? []) {
    const q = Math.floor(Number(l?.quantity));
    if (!Number.isFinite(q) || q < 1 || q > MAX_QTY) continue;
    const offer = l.id === "upsell" ? catalog.upsell : catalog.bundles.find((b) => b.id === l.id);
    if (!offer) continue;
    if (!offer.available) return NextResponse.json({ error: "An item in your cart is out of stock. Please remove it and try again." }, { status: 409 });
    lines.push({ merchandiseId: offer.merchandiseId, quantity: q });
  }
  if (!lines.length) return NextResponse.json({ error: "Your cart is empty." }, { status: 400 });

  try {
    const cart = await createShopifyCheckout(lines);
    return NextResponse.json({ checkoutUrl: cart.checkoutUrl });
  } catch (err) {
    console.error("[checkout] Shopify cartCreate failed:", err);
    return NextResponse.json({ error: "We couldn’t start checkout. Please try again in a moment." }, { status: 502 });
  }
}

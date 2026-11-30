"use client";

import Link from "next/link";
import { useStore } from "@/components/providers/StoreProvider";
import { CartLines, EmptyCart, FreeShippingProgress, OrderSummary, UpsellCard } from "@/components/cart/CartParts";
import { buttonClass, Sheen } from "@/components/ui/Button";
import { IconLock } from "@/components/ui/Icons";
import { PreviewNotice, TrustRow } from "@/components/product/PurchasePanel";

export function CartView() {
  const { lines, hydrated, itemCount } = useStore();
  return (
    <section className="min-h-[70vh] bg-white pb-24 pt-[calc(var(--header-h)+40px)]">
      <div className="container-x">
        <h1 className="display text-4xl sm:text-5xl">Your cart</h1>
        {!hydrated ? (
          <div className="mt-10 space-y-4" aria-busy="true" aria-label="Loading cart">
            {[0, 1].map((i) => <div key={i} className="h-24 animate-pulse rounded-3xl bg-mist" />)}
          </div>
        ) : lines.length === 0 ? (
          <div className="mt-6 rounded-[32px] bg-mist">
            <EmptyCart />
          </div>
        ) : (
          <div className="mt-10 grid gap-10 lg:grid-cols-[1.5fr_1fr]">
            <div>
              <p className="text-sm text-ink/50">{itemCount} {itemCount === 1 ? "item" : "items"}</p>
              <div className="mt-2 border-t border-ink/[0.07]"><CartLines /></div>
              <div className="mt-6"><UpsellCard /></div>
              <Link href="/products/glowbar" className="mt-8 inline-block text-sm font-semibold underline decoration-amber-deep/60 underline-offset-4">← Continue shopping</Link>
            </div>
            <aside className="h-fit space-y-5 rounded-[28px] bg-mist p-6 lg:sticky lg:top-[calc(var(--header-h)+24px)]" aria-label="Order summary">
              <h2 className="text-lg font-semibold">Order summary</h2>
              <FreeShippingProgress />
              <div className="rounded-2xl bg-white p-5"><OrderSummary /></div>
              <Link href="/checkout" className={buttonClass("primary", "lg", "w-full")}>
                <Sheen />
                <span className="relative inline-flex items-center gap-2"><IconLock className="size-4" /> Checkout</span>
              </Link>
              <PreviewNotice />
              <TrustRow />
            </aside>
          </div>
        )}
      </div>
    </section>
  );
}

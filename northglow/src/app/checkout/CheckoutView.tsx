"use client";

import Link from "next/link";
import { useStore } from "@/components/providers/StoreProvider";
import { EmptyCart, LineThumb, OrderSummary } from "@/components/cart/CartParts";
import { CheckoutButton } from "@/components/checkout/CheckoutButton";
import { formatMoney } from "@/lib/money";
import { IconLock, IconCheck } from "@/components/ui/Icons";
import { Reveal } from "@/components/motion/Reveal";
import { store } from "@/config/store";

const steps = ["Cart", "Review", "Secure payment"];

export function CheckoutView() {
  const { lines, hydrated, catalog } = useStore();
  return (
    <section className="min-h-[80vh] bg-mist pb-24 pt-[calc(var(--header-h)+40px)]">
      <div className="container-x max-w-5xl">
        <ol className="flex flex-wrap items-center gap-2 text-xs font-medium text-ink/70" aria-label="Checkout progress">
          {steps.map((s, i) => (
            <li key={s} className="flex items-center gap-2">
              <span className={`grid size-6 place-items-center rounded-full text-[11px] ${i < 1 ? "bg-ink text-white" : i === 1 ? "bg-amber text-ink" : "bg-white ring-1 ring-ink/10"}`}>
                {i < 1 ? <IconCheck className="size-3" /> : i + 1}
              </span>
              <span className={i === 1 ? "text-ink" : ""} aria-current={i === 1 ? "step" : undefined}>{s}</span>
              {i < steps.length - 1 && <span className="h-px w-6 bg-ink/15" aria-hidden="true" />}
            </li>
          ))}
        </ol>
        <h1 className="display mt-6 text-4xl sm:text-5xl">Review your order</h1>

        {!hydrated ? (
          <div className="mt-10 h-64 animate-pulse rounded-[28px] bg-white" aria-busy="true" />
        ) : lines.length === 0 ? (
          <div className="mt-8 rounded-[32px] bg-white"><EmptyCart /></div>
        ) : (
          <div className="mt-10 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
            <Reveal className="rounded-[28px] bg-white p-6 md:p-8">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">Items</h2>
                <Link href="/cart" className="text-sm font-medium text-ink/60 underline-offset-2 hover:text-ink hover:underline">Edit cart</Link>
              </div>
              <ul className="mt-4 divide-y divide-ink/[0.07]">
                {lines.map((l) => (
                  <li key={l.id} className="flex items-center gap-4 py-4">
                    <LineThumb line={l} />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{l.title}</p>
                      <p className="text-sm text-ink/60">{l.subtitle} · Qty {l.quantity}</p>
                    </div>
                    <p className="font-semibold tabular-nums">{formatMoney(l.lineTotal)}</p>
                  </li>
                ))}
              </ul>
              <div className="mt-6 rounded-2xl bg-mist p-5 text-sm leading-relaxed text-ink/65">
                <p className="font-semibold text-ink">What happens next</p>
                <ul className="mt-2 space-y-1.5">
                  <li>1. You’ll continue to our secure Shopify checkout to enter your shipping address and payment.</li>
                  <li>2. Shipping options and taxes for your address are shown there before you pay.</li>
                  <li>3. You’ll get an order confirmation email, then tracking details when your order ships.</li>
                </ul>
              </div>
            </Reveal>
            <div className="h-fit space-y-5 rounded-[28px] bg-white p-6 md:p-8 lg:sticky lg:top-[calc(var(--header-h)+24px)]">
              <h2 className="font-semibold">Summary</h2>
              <OrderSummary />
              <CheckoutButton />
              <p className="flex items-center justify-center gap-1.5 text-xs text-ink/60">
                <IconLock className="size-3.5" /> {catalog.mode === "shopify" ? "Encrypted checkout powered by Shopify" : "Secure checkout will be powered by Shopify"}
              </p>
              <p className="text-center text-xs text-ink/60">
                By continuing you agree to our <Link href="/terms" className="underline">Terms</Link> and <Link href="/privacy" className="underline">Privacy Policy</Link>.
                Returns within {store.policies.returnWindowDays} days. <Link href="/returns" className="underline">Details</Link>
              </p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

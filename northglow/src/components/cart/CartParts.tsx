"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useRef } from "react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { store, type BundleId } from "@/config/store";
import { MAX_QTY, useStore, type ResolvedLine } from "@/components/providers/StoreProvider";
import { GlowBarGraphic } from "@/components/art/GlowBar";
import { QuantityStepper } from "@/components/ui/QuantityStepper";
import { AnimatedPrice } from "@/components/ui/AnimatedPrice";
import { IconPlus, IconTrash, IconTruck } from "@/components/ui/Icons";
import { formatMoney } from "@/lib/money";
import { track } from "@/lib/analytics";
import { media } from "@/lib/media";

export function LineThumb({ line }: { line: ResolvedLine }) {
  if (line.id === "upsell") return <HandWarmerThumb image={"image" in line.offer ? line.offer.image : undefined} />;
  return (
    <div className="relative size-20 shrink-0 overflow-hidden rounded-2xl bg-ink">
      <Image src={media.heroProduct.src} alt="" fill sizes="80px" className="object-cover object-[45%_50%]" />
      {line.units > 1 && (
        <span className="absolute bottom-1.5 right-1.5 rounded-full bg-amber px-1.5 py-px text-[10px] font-bold text-ink">×{line.units}</span>
      )}
    </div>
  );
}

function HandWarmerThumb({ image }: { image?: { url: string; alt: string } }) {
  if (image)
    return (
      <div className="relative size-20 shrink-0 overflow-hidden rounded-2xl bg-mist">
        <Image src={image.url} alt={image.alt} fill sizes="80px" className="object-cover" />
      </div>
    );
  return (
    <div className="grid size-20 shrink-0 place-items-center rounded-2xl bg-mist" aria-hidden="true">
      <svg viewBox="0 0 60 60" className="w-10">
        <rect x="14" y="6" width="32" height="48" rx="14" fill="#d7d9de" />
        <rect x="18" y="10" width="24" height="40" rx="11" fill="#eef0f3" />
        <circle cx="30" cy="40" r="3.5" fill="#ffd78a" />
      </svg>
    </div>
  );
}

export function CartLineRow({ line, compact = false }: { line: ResolvedLine; compact?: boolean }) {
  const { setQuantity, removeItem, swapBundle, catalog } = useStore();
  return (
    <m.li
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: 40, transition: { duration: 0.25 } }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className="flex gap-4 py-5"
    >
      <LineThumb line={line} />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-[15px] font-semibold tracking-[-0.01em]">{line.title}</p>
            {line.id !== "upsell" ? (
              <label className="mt-1 inline-flex items-center gap-1 text-sm text-ink/60">
                <span className="sr-only">Bundle</span>
                <select
                  value={line.id}
                  onChange={(e) => swapBundle(line.id, e.target.value as BundleId)}
                  className="-ml-1 cursor-pointer rounded-md bg-transparent py-0.5 pl-1 pr-1 text-sm text-ink/60 hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-deep"
                >
                  {catalog.bundles.map((b) => (
                    <option key={b.id} value={b.id} disabled={!b.available}>
                      {b.label} · {b.units} {b.units === 1 ? "GlowBar" : "GlowBars"}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p className="mt-1 text-sm text-ink/60">{line.subtitle}</p>
            )}
          </div>
          <AnimatedPrice amount={line.lineTotal} className="shrink-0 whitespace-nowrap text-[15px] font-semibold" />
        </div>
        <div className="mt-3 flex items-center justify-between">
          <QuantityStepper
            size={compact ? "sm" : "md"}
            value={line.quantity}
            max={MAX_QTY}
            onChange={(n) => (n <= 0 ? removeItem(line.id) : setQuantity(line.id, n))}
            label={`Quantity for ${line.title}`}
          />
          <button
            type="button"
            onClick={() => removeItem(line.id)}
            className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-medium text-ink/60 transition-colors hover:text-ink"
          >
            <IconTrash className="size-4" /> Remove
          </button>
        </div>
        {!line.available && <p className="mt-2 text-xs font-medium text-red-600">Currently out of stock. Remove it to check out.</p>}
      </div>
    </m.li>
  );
}

export function CartLines({ compact = false }: { compact?: boolean }) {
  const { lines } = useStore();
  return (
    <ul className="divide-y divide-ink/[0.07]">
      <AnimatePresence initial={false}>
        {lines.map((l) => (
          <CartLineRow key={l.id} line={l} compact={compact} />
        ))}
      </AnimatePresence>
    </ul>
  );
}

export function EmptyCart({ onShop }: { onShop?: () => void }) {
  return (
    <m.div
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
      className="flex flex-col items-center px-6 py-14 text-center"
    >
      <div className="relative mb-6 grid h-28 w-44 place-items-center">
        <m.div
          className="absolute inset-x-6 bottom-6 h-10 rounded-full bg-amber/40 blur-2xl"
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 1, 0.6] }}
          transition={{ duration: 2.4, delay: 0.3 }}
        />
        <m.div initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.15, duration: 0.7, ease: [0.16, 1, 0.3, 1] }} className="w-full">
          <GlowBarGraphic on={false} className="w-full" />
        </m.div>
      </div>
      <p className="text-lg font-semibold tracking-[-0.01em]">Your cart is empty</p>
      <p className="mt-1.5 max-w-xs text-sm text-ink/60">Every dark corner deserves better. Start with a bundle that fits your home.</p>
      <Link
        href="/products/glowbar"
        onClick={onShop}
        className="mt-6 inline-flex h-11 items-center rounded-full bg-ink px-6 text-sm font-semibold text-white transition hover:bg-ink-3 active:scale-95"
      >
        Shop GlowBar
      </Link>
    </m.div>
  );
}

export function UpsellCard({ variant = "light" }: { variant?: "light" | "compact" }) {
  const { catalog, lines, addItem } = useStore();
  const ref = useRef<HTMLDivElement>(null);
  const u = catalog.upsell;
  const inCart = lines.some((l) => l.id === "upsell");
  const hasGlowBar = lines.some((l) => l.id !== "upsell");

  useEffect(() => {
    if (!u || inCart || !ref.current) return;
    const el = ref.current;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          track({ name: "upsell_view", item: { id: u.merchandiseId, name: u.name, price: u.price } });
          io.disconnect();
        }
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [u, inCart]);

  if (!u || !u.available || inCart || (variant === "compact" && !hasGlowBar)) return null;

  return (
    <m.div
      ref={ref}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      className="flex items-center gap-4 rounded-3xl bg-gradient-to-br from-[#fff8ea] to-white p-4 ring-1 ring-amber/50"
    >
      <span className={variant === "compact" ? "hidden sm:block" : ""}>
        <HandWarmerThumb image={u.image} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-ink">Optional add-on</p>
        <p className="mt-0.5 text-[15px] font-semibold leading-snug">{u.name}</p>
        {variant !== "compact" && <p className="mt-0.5 line-clamp-2 text-xs text-ink/60">{u.description}</p>}
      </div>
      <button
        type="button"
        onClick={() => addItem("upsell", 1, { openDrawer: false })}
        className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-ink px-4 text-sm font-semibold text-white transition hover:bg-ink-3 active:scale-95"
        aria-label={`Add ${u.name} for ${formatMoney(u.price)}`}
      >
        <IconPlus className="size-4" /> {formatMoney(u.price)}
      </button>
    </m.div>
  );
}

/** Honest progress toward the free-shipping threshold (no timers, no pressure). */
export function FreeShippingProgress() {
  const { subtotal, lines } = useStore();
  if (!lines.length) return null;
  const t = store.freeShippingThreshold;
  const left = Math.max(0, t - subtotal);
  const pct = Math.min(100, (subtotal / t) * 100);
  return (
    <div className="rounded-2xl bg-mist px-4 py-3">
      <p className="flex items-center gap-2 text-xs font-medium text-ink/70">
        <IconTruck className="size-4 shrink-0" />
        {left > 0 ? (
          <span>
            Add <strong className="text-ink">{formatMoney(left)}</strong> for free shipping (orders over {formatMoney(t)})
          </span>
        ) : (
          <span className="text-ink">Your order ships free</span>
        )}
      </p>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink/10" aria-hidden="true">
        <div
          className="h-full origin-left rounded-full bg-gradient-to-r from-amber-deep to-amber transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]"
          style={{ transform: `scaleX(${pct / 100})` }}
        />
      </div>
    </div>
  );
}

export function OrderSummary({ showShippingNote = true }: { showShippingNote?: boolean }) {
  const { subtotal, savings } = useStore();
  return (
    <div className="space-y-3 text-sm">
      {savings > 0 && (
        <div className="flex justify-between text-amber-ink">
          <span>Bundle savings</span>
          <span className="font-semibold tabular-nums">−{formatMoney(savings)}</span>
        </div>
      )}
      <div className="flex justify-between text-ink/60">
        <span>Shipping</span>
        {subtotal >= store.freeShippingThreshold ? <span className="font-semibold text-ink">Free</span> : <span>Calculated at checkout</span>}
      </div>
      <div className="flex justify-between text-ink/60">
        <span>Taxes</span>
        <span>Calculated at checkout</span>
      </div>
      <div className="flex items-baseline justify-between border-t border-ink/10 pt-3 text-base">
        <span className="font-semibold">Subtotal</span>
        <AnimatedPrice amount={subtotal} className="text-xl font-semibold tracking-[-0.02em]" />
      </div>
      {showShippingNote && (
        <p className="flex items-start gap-2 rounded-2xl bg-mist px-3.5 py-3 text-xs leading-relaxed text-ink/60">
          <IconTruck className="mt-px size-4 shrink-0 text-ink/70" />
          <span>
            Estimated delivery: {store.policies.deliveryWindow}, depending on shipping method and destination.{" "}
            <Link href="/shipping" className="underline underline-offset-2">Shipping policy</Link>
          </span>
        </p>
      )}
    </div>
  );
}

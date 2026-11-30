"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useStore } from "@/components/providers/StoreProvider";
import { BundleSelector } from "./BundleSelector";
import { Button } from "@/components/ui/Button";
import { AnimatedPrice } from "@/components/ui/AnimatedPrice";
import Image from "next/image";
import { IconCart, IconClock, IconReturn, IconTruck } from "@/components/ui/Icons";
import { media } from "@/lib/media";
import { bundleSavings, formatMoney } from "@/lib/money";
import { store } from "@/config/store";

export function AddToCartButton({ className = "", size = "lg" as "lg" | "md", label }: { className?: string; size?: "lg" | "md"; label?: string }) {
  const { selectedBundle, bundle, addItem } = useStore();
  const b = bundle(selectedBundle);
  const [pulse, setPulse] = useState(0);
  if (!b) return null;
  return (
    <Button
      variant="primary"
      size={size}
      className={className}
      disabled={!b.available}
      onClick={() => {
        setPulse((p) => p + 1);
        addItem(b.id, 1);
      }}
    >
      <m.span
        key={pulse}
        className="inline-flex"
        initial={{ scale: 1, rotate: 0 }}
        animate={pulse ? { scale: [1, 1.35, 1], rotate: [0, -14, 0] } : undefined}
        transition={{ duration: 0.5 }}
      >
        <IconCart className="size-[18px]" />
      </m.span>
      {b.available ? label ?? "Add to Cart" : "Out of stock"}
      {b.available && (
        <>
          <span aria-hidden="true" className="mx-1 h-4 w-px bg-white/25" />
          <AnimatedPrice amount={b.price} />
          <span className="sr-only">
            ({b.label}, {b.units} GlowBar{b.units > 1 ? "s" : ""})
          </span>
        </>
      )}
    </Button>
  );
}

export function TrustRow({ dark = false }: { dark?: boolean }) {
  const items = [
    { icon: IconTruck, text: `Free shipping over ${formatMoney(store.freeShippingThreshold).replace(".00", "")}` },
    { icon: IconClock, text: `Est. delivery ${store.policies.deliveryWindow}` },
    { icon: IconReturn, text: `${store.policies.returnWindowDays}-day returns` },
  ];
  return (
    <ul className={`grid grid-cols-3 gap-2 text-center text-[11px] leading-tight sm:text-xs ${dark ? "text-white/55" : "text-ink/60"}`}>
      {items.map((i) => (
        <li key={i.text} className={`flex flex-col items-center gap-1.5 rounded-2xl px-2 py-3 ${dark ? "bg-white/[0.04]" : "bg-mist"}`}>
          <i.icon className={`size-5 ${dark ? "text-amber" : "text-ink/70"}`} />
          {i.text}
        </li>
      ))}
    </ul>
  );
}

export function PreviewNotice() {
  const { catalog } = useStore();
  if (catalog.mode !== "preview") return null;
  return (
    <p className="rounded-2xl bg-[#fff6e5] px-4 py-3 text-xs leading-relaxed text-amber-ink ring-1 ring-amber/60">
      <strong className="font-semibold">Store preview.</strong> {catalog.notice} You can explore and build a cart, but orders can’t be placed yet.
    </p>
  );
}

export function PurchasePanel({ heading = "h1" }: { heading?: "h1" | "h2" }) {
  const { selectedBundle, bundle, singlePrice, catalog } = useStore();
  const b = bundle(selectedBundle);
  const s = b ? bundleSavings(b.price, b.units, singlePrice) : null;
  const H = heading;
  return (
    <div>
      <p className="eyebrow text-amber-ink">{store.tagline}</p>
      <H className="display mt-3 text-4xl sm:text-5xl">{catalog.productTitle}</H>
      <p className="mt-4 text-[17px] leading-relaxed text-ink/60 text-pretty">
        A motion-sensor light bar with 3 colour temperatures. It snaps onto its magnetic mount, pulls off to charge over USB-C, and lights up when you walk by. No wiring, no drills.
      </p>
      <div className="mt-6 flex items-baseline gap-3">
        {b && <AnimatedPrice amount={b.price} className="text-3xl font-semibold tracking-[-0.03em]" />}
        {s && s.amount > 0 && (
          <m.span key={selectedBundle} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="rounded-full bg-amber/30 px-2.5 py-1 text-xs font-semibold text-amber-ink">
            You save {formatMoney(s.amount)}
          </m.span>
        )}
      </div>
      <div className="mt-8">
        <BundleSelector source={heading === "h1" ? "product" : "home"} />
      </div>
      <div className="mt-6 space-y-4" data-purchase-anchor>
        <AddToCartButton className="w-full" />
        <PreviewNotice />
        <TrustRow />
        <p className="text-center text-xs text-ink/60">
          Taxes and shipping calculated at checkout. <Link href="/shipping" className="underline underline-offset-2">Shipping</Link> ·{" "}
          <Link href="/returns" className="underline underline-offset-2">Returns</Link>
        </p>
      </div>
    </div>
  );
}

/** Purchase bar that appears once the main add-to-cart button scrolls away. */
export function StickyAddToCart() {
  const { selectedBundle, bundle, drawerOpen } = useStore();
  const [visible, setVisible] = useState(false);
  const [mounted, setMounted] = useState(false);
  const state = useRef({ anchorGone: false, footer: false });
  const b = bundle(selectedBundle);

  useEffect(() => {
    setMounted(true);
    const anchors = Array.from(document.querySelectorAll("[data-purchase-anchor]"));
    const footer = document.querySelector("[data-site-footer]");
    if (!anchors.length) return;
    const seen = new Map<Element, boolean>();
    const update = () => setVisible(state.current.anchorGone && !state.current.footer);
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.target === footer) state.current.footer = e.isIntersecting;
        else seen.set(e.target, e.isIntersecting || e.boundingClientRect.top > window.innerHeight);
      }
      // Hidden while any purchase block is on screen or still below the fold.
      state.current.anchorGone = anchors.every((a) => seen.get(a) === false);
      update();
    });
    anchors.forEach((a) => io.observe(a));
    if (footer) io.observe(footer);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    document.documentElement.style.setProperty("--sticky-h", visible ? "88px" : "0px");
  }, [visible]);

  if (!mounted || !b) return null;
  return createPortal(
    <AnimatePresence>
      {visible && !drawerOpen && (
        <m.div
          initial={{ y: "110%" }}
          animate={{ y: 0 }}
          exit={{ y: "110%" }}
          transition={{ type: "tween", duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-x-0 bottom-0 z-30 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
          role="region"
          aria-label="Quick add to cart"
        >
          <div className="mx-auto flex bg-white/95 backdrop-blur-xl max-w-3xl items-center gap-3 rounded-[24px] p-2.5 pl-3 shadow-[0_20px_60px_-20px_rgb(16_17_20/0.45)] ring-1 ring-ink/10">
            <div className="relative size-12 shrink-0 overflow-hidden rounded-2xl bg-ink">
              <Image src={media.heroProduct.src} alt="" fill sizes="48px" className="object-cover object-[45%_50%]" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">GlowBar <span className="font-normal text-ink/60">· {b.label}</span></p>
              <p className="truncate text-xs text-ink/60">
                {b.units} {b.units === 1 ? "GlowBar" : "GlowBars"}
              </p>
            </div>
            <AddToCartButton size="md" label="Add" className="shrink-0 !px-4" />
          </div>
        </m.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

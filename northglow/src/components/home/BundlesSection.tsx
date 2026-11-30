"use client";

import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useStore } from "@/components/providers/StoreProvider";
import { PurchasePanel } from "@/components/product/PurchasePanel";
import { GlowBarGraphic } from "@/components/art/GlowBar";
import { Reveal } from "@/components/motion/Reveal";
import { bundleSavings, formatMoney } from "@/lib/money";

export function BundleVisual() {
  const { selectedBundle, bundle, singlePrice } = useStore();
  const b = bundle(selectedBundle);
  const units = b?.units ?? 1;
  const s = b ? bundleSavings(b.price, b.units, singlePrice) : null;
  return (
    <div className="relative flex aspect-square flex-col overflow-hidden rounded-[32px] bg-ink p-6 text-white ring-1 ring-white/10 sm:p-10">
      <div aria-hidden="true" className="anim-drift absolute -bottom-1/3 left-1/2 h-[90%] w-[120%] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(255_215_138/0.28),transparent)]" />
      <div className="relative flex items-start justify-between">
        <div>
          <p className="eyebrow text-amber">Your selection</p>
          <AnimatePresence mode="wait">
            <m.p
              key={selectedBundle}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.35 }}
              className="display mt-2 text-3xl sm:text-4xl"
            >
              {units} {units === 1 ? "GlowBar" : "GlowBars"}
            </m.p>
          </AnimatePresence>
        </div>
        {s && s.amount > 0 && (
          <m.span key={`s-${selectedBundle}`} initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="rounded-full bg-amber px-3 py-1.5 text-xs font-bold text-ink">
            {formatMoney(s.perUnit)} / bar
          </m.span>
        )}
      </div>
      <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center gap-0.5 sm:gap-1.5" aria-hidden="true">
        <AnimatePresence mode="popLayout" initial={false}>
          {Array.from({ length: units }).map((_, i) => (
            <m.div
              key={`${selectedBundle}-${i}`}
              initial={{ opacity: 0, y: 24, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.2 } }}
              transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1], delay: i * 0.06 }}
              className={units > 3 ? "w-[50%]" : units > 1 ? "w-[70%]" : "w-[86%]"}
            >
              <GlowBarGraphic />
            </m.div>
          ))}
        </AnimatePresence>
      </div>
      <p className="relative text-center text-xs text-white/45">Most homes have more than one dark spot. Bundles bring the price per bar down.</p>
    </div>
  );
}

export function BundlesSection() {
  return (
    <section id="bundles" className="bg-white py-24 md:py-32" aria-labelledby="bundles-heading">
      <div className="container-x">
        <div className="grid items-start gap-10 lg:grid-cols-2 lg:gap-16 [&>*]:min-w-0">
          <Reveal className="lg:sticky lg:top-[calc(var(--header-h)+24px)]">
            <BundleVisual />
          </Reveal>
          <Reveal delay={0.1}>
            <PurchasePanel heading="h2" />
          </Reveal>
        </div>
      </div>
    </section>
  );
}

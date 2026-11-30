"use client";

import * as m from "motion/react-m";
import { AnimatePresence } from "motion/react";
import { useStore } from "@/components/providers/StoreProvider";
import { bundleSavings, formatMoney } from "@/lib/money";
import { IconCheck } from "@/components/ui/Icons";
import { store, type BundleId } from "@/config/store";

function BarStack({ units, active }: { units: number; active: boolean }) {
  const shown = Math.min(units, 6);
  return (
    <span className="flex h-10 w-12 shrink-0 flex-col items-center justify-center gap-[3px]" aria-hidden="true">
      {Array.from({ length: shown }).map((_, i) => (
        <span
          key={i}
          className={`h-[3px] rounded-full transition-[background-color,box-shadow,width] duration-500 ${active ? "w-10 bg-amber shadow-[0_0_8px_rgb(255_215_138/0.9)]" : "w-8 bg-ink/20"}`}
          style={{ transitionDelay: active ? `${i * 45}ms` : "0ms" }}
        />
      ))}
    </span>
  );
}

export function BundleSelector({ source = "product", dark = false }: { source?: string; dark?: boolean }) {
  const { catalog, selectedBundle, setSelectedBundle, singlePrice } = useStore();
  const name = `bundle-${source}`;
  return (
    <fieldset>
      <legend className={`mb-3 text-sm font-semibold ${dark ? "text-white" : "text-ink"}`}>Choose your bundle</legend>
      <div className="space-y-3">
        {catalog.bundles.map((b) => {
          const active = selectedBundle === b.id;
          const s = bundleSavings(b.price, b.units, singlePrice);
          return (
            <label
              key={b.id}
              className={`group relative block cursor-pointer rounded-3xl transition-[transform] duration-300 active:scale-[0.99] ${!b.available ? "cursor-not-allowed opacity-50" : ""}`}
            >
              <input
                type="radio"
                name={name}
                value={b.id}
                checked={active}
                disabled={!b.available}
                onChange={() => setSelectedBundle(b.id as BundleId, source)}
                className="peer sr-only"
              />
              <m.span
                className={`relative flex items-center gap-4 overflow-hidden rounded-3xl p-4 pr-5 ring-inset transition-[background-color,box-shadow] duration-300 peer-focus-visible:ring-2 peer-focus-visible:ring-amber-deep sm:p-5 ${
                  active
                    ? dark
                      ? "bg-white/[0.07] ring-2 ring-amber"
                      : "bg-white shadow-[0_16px_50px_-20px_rgb(16_17_20/0.35)] ring-2 ring-ink"
                    : dark
                      ? "bg-white/[0.03] ring-1 ring-white/12 hover:ring-white/30"
                      : "bg-white ring-1 ring-ink/10 hover:ring-ink/25"
                } ${b.recommended ? "pt-7 sm:pt-8" : ""}`}
                animate={{ scale: active ? 1 : 0.985 }}
                transition={{ type: "spring", stiffness: 400, damping: 30 }}
              >
                {b.recommended && (
                  <span className="absolute left-4 top-0 rounded-b-xl bg-amber px-3 py-1 text-[10px] font-bold tracking-[0.14em] text-ink sm:left-5">
                    BEST VALUE
                  </span>
                )}
                <span
                  className={`grid size-6 shrink-0 place-items-center rounded-full ring-1 transition-colors duration-300 ${
                    active ? (dark ? "bg-amber text-ink ring-amber" : "bg-ink text-white ring-ink") : dark ? "ring-white/25" : "ring-ink/20"
                  }`}
                  aria-hidden="true"
                >
                  <AnimatePresence>
                    {active && (
                      <m.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: "spring", stiffness: 600, damping: 26 }}>
                        <IconCheck className="size-3.5" />
                      </m.span>
                    )}
                  </AnimatePresence>
                </span>
                <BarStack units={b.units} active={active} />
                <span className="min-w-0 flex-1">
                  <span className={`block text-[15px] font-semibold tracking-[-0.01em] ${dark ? "text-white" : "text-ink"}`}>
                    {b.label.toUpperCase()}
                  </span>
                  <span className={`block text-sm ${dark ? "text-white/55" : "text-ink/60"}`}>
                    {b.units} {b.units === 1 ? "GlowBar" : "GlowBars"}
                    {b.units > 1 && <> · {formatMoney(s.perUnit)} each</>}
                    {b.price >= store.freeShippingThreshold && <span className={`block text-xs font-semibold ${dark ? "text-amber" : "text-amber-ink"}`}>Ships free</span>}
                  </span>
                  {!b.available && <span className="mt-0.5 block text-xs font-semibold text-red-600">Out of stock</span>}
                </span>
                <span className="text-right">
                  <span className={`block text-lg font-semibold tabular-nums tracking-[-0.02em] ${dark ? "text-white" : "text-ink"}`}>{formatMoney(b.price)}</span>
                  {s.amount > 0 ? (
                    <span className="block text-xs">
                      <span className={`line-through ${dark ? "text-white/50" : "text-ink/60"}`}>{formatMoney(s.compareAt)}</span>{" "}
                      <span className={`font-semibold ${dark ? "text-amber" : "text-amber-ink"}`}>Save {s.percent}%</span>
                    </span>
                  ) : (
                    <span className={`block text-xs ${dark ? "text-white/55" : "text-ink/60"}`}>{b.tagline}</span>
                  )}
                </span>
              </m.span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

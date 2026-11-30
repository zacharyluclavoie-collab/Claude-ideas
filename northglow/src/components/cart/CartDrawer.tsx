"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useStore } from "@/components/providers/StoreProvider";
import { CartLines, EmptyCart, FreeShippingProgress, OrderSummary, UpsellCard } from "./CartParts";
import { IconClose, IconLock } from "@/components/ui/Icons";
import { buttonClass, Sheen } from "@/components/ui/Button";

export function CartDrawer() {
  const { drawerOpen, closeDrawer, lines, itemCount } = useStore();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);
  const pathname = usePathname();

  useEffect(() => {
    closeDrawer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  useEffect(() => {
    if (!drawerOpen) return;
    lastFocus.current = document.activeElement as HTMLElement;
    const t = window.setTimeout(() => closeRef.current?.focus(), 50);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeDrawer();
      if (e.key === "Tab" && panelRef.current) {
        const f = panelRef.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),select,input,[tabindex]:not([tabindex="-1"])');
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener("keydown", onKey);
      lastFocus.current?.focus?.();
    };
  }, [drawerOpen, closeDrawer]);

  return (
    <AnimatePresence>
      {drawerOpen && (
        <div className="fixed inset-0 z-50" key="drawer">
          <m.div
            className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35 }}
            onClick={closeDrawer}
            aria-hidden="true"
          />
          <m.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label="Shopping cart"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "tween", duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-y-0 right-0 flex w-full max-w-[440px] flex-col bg-white shadow-[-20px_0_60px_-20px_rgb(16_17_20/0.35)] sm:rounded-l-[28px]"
          >
            <div className="flex items-center justify-between px-6 pb-2 pt-5">
              <h2 className="text-lg font-semibold tracking-[-0.02em]">
                Your cart {itemCount > 0 && <span className="font-normal text-ink/60">({itemCount})</span>}
              </h2>
              <button
                ref={closeRef}
                type="button"
                onClick={closeDrawer}
                className="grid size-10 place-items-center rounded-full bg-mist transition hover:rotate-90 hover:bg-ink/10"
                aria-label="Close cart"
              >
                <IconClose className="size-5" />
              </button>
            </div>

            {lines.length === 0 ? (
              <div className="flex flex-1 items-center justify-center">
                <EmptyCart onShop={closeDrawer} />
              </div>
            ) : (
              <>
                <div className="flex-1 overflow-y-auto overscroll-contain px-6">
                  <div className="pt-2"><FreeShippingProgress /></div>
                  <CartLines compact />
                  <div className="pb-6">
                    <UpsellCard variant="compact" />
                  </div>
                </div>
                <div className="border-t border-ink/[0.07] px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5">
                  <OrderSummary showShippingNote={false} />
                  <Link href="/checkout" onClick={closeDrawer} className={buttonClass("primary", "lg", "mt-5 w-full")}>
                    <Sheen />
                    <span className="relative inline-flex items-center gap-2">
                      <IconLock className="size-4" /> Checkout
                    </span>
                  </Link>
                  <Link href="/cart" onClick={closeDrawer} className="mt-3 block text-center text-sm font-medium text-ink/60 hover:text-ink">
                    View full cart
                  </Link>
                </div>
              </>
            )}
          </m.div>
        </div>
      )}
    </AnimatePresence>
  );
}

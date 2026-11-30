"use client";

import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useStore } from "@/components/providers/StoreProvider";
import { IconCheck, IconClose } from "@/components/ui/Icons";

export function Toaster() {
  const { toasts, dismissToast, openDrawer } = useStore();
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-[calc(var(--header-h)+8px)] z-[55] flex flex-col items-center gap-2 px-4">
      <AnimatePresence>
        {toasts.map((t) => (
          <m.div
            key={t.id}
            initial={{ opacity: 0, y: -16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.98, transition: { duration: 0.2 } }}
            transition={{ type: "spring", stiffness: 420, damping: 30 }}
            className="glass-dark pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-2xl py-3 pl-3 pr-2 text-white shadow-[0_20px_50px_-20px_rgb(0_0_0/0.6)] ring-1 ring-white/10"
            role={t.tone === "error" ? "alert" : "status"}
          >
            <span className={`grid size-8 shrink-0 place-items-center rounded-full ${t.tone === "error" ? "bg-red-500/90" : "bg-amber text-ink"}`}>
              {t.tone === "error" ? <IconClose className="size-4" /> : <IconCheck className="size-4" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{t.title}</p>
              {t.body && <p className="truncate text-xs text-white/60">{t.body}</p>}
            </div>
            {t.tone !== "error" && (
              <button type="button" onClick={() => { dismissToast(t.id); openDrawer(); }} className="rounded-full px-3 py-1.5 text-xs font-semibold text-amber hover:bg-white/10">
                View cart
              </button>
            )}
            <button type="button" onClick={() => dismissToast(t.id)} className="grid size-8 place-items-center rounded-full text-white/50 hover:text-white" aria-label="Dismiss notification">
              <IconClose className="size-4" />
            </button>
          </m.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

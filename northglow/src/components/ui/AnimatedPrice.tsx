"use client";

import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { formatMoney } from "@/lib/money";

/** Price that cross-fades vertically when it changes. */
export function AnimatedPrice({ amount, className }: { amount: number; className?: string }) {
  const text = formatMoney(amount);
  return (
    <span className={`relative inline-grid overflow-hidden align-baseline ${className ?? ""}`}>
      <AnimatePresence initial={false} mode="popLayout">
        <m.span
          key={text}
          initial={{ y: "60%", opacity: 0 }}
          animate={{ y: "0%", opacity: 1 }}
          exit={{ y: "-60%", opacity: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="col-start-1 row-start-1 tabular-nums"
        >
          {text}
        </m.span>
      </AnimatePresence>
    </span>
  );
}

"use client";

import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useRef } from "react";
import { IconMinus, IconPlus } from "./Icons";

export function QuantityStepper({
  value,
  onChange,
  min = 1,
  max = 10,
  label = "Quantity",
  size = "md",
}: {
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  label?: string;
  size?: "sm" | "md";
}) {
  const prev = useRef(value);
  const dir = value >= prev.current ? 1 : -1;
  prev.current = value;
  const btn = size === "sm" ? "size-8" : "size-10";
  return (
    <div className="inline-flex items-center rounded-full bg-mist p-1 ring-1 ring-inset ring-ink/5" role="group" aria-label={label}>
      <button
        type="button"
        className={`${btn} grid place-items-center rounded-full text-ink transition hover:bg-white active:scale-90 disabled:opacity-30`}
        onClick={() => onChange(Math.max(min - 1, value - 1))}
        disabled={value <= min - 1}
        aria-label={value <= min ? "Remove item" : "Decrease quantity"}
      >
        <IconMinus className="size-4" />
      </button>
      <span className={`relative grid ${size === "sm" ? "w-7" : "w-9"} h-6 place-items-center overflow-hidden text-sm font-semibold tabular-nums`} aria-live="polite">
        <AnimatePresence initial={false} custom={dir} mode="popLayout">
          <m.span
            key={value}
            custom={dir}
            initial={{ y: dir * 14, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: dir * -14, opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="absolute"
          >
            {value}
          </m.span>
        </AnimatePresence>
      </span>
      <button
        type="button"
        className={`${btn} grid place-items-center rounded-full text-ink transition hover:bg-white active:scale-90 disabled:opacity-30`}
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max}
        aria-label="Increase quantity"
      >
        <IconPlus className="size-4" />
      </button>
    </div>
  );
}

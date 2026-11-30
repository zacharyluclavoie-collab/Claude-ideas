"use client";

import { useId, useState } from "react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { IconPlus } from "./Icons";

export interface AccordionItem {
  q: string;
  a: React.ReactNode;
}

export function Accordion({
  items,
  dark = false,
  defaultOpen = 0,
  headingLevel = 3,
}: {
  items: AccordionItem[];
  dark?: boolean;
  defaultOpen?: number | null;
  headingLevel?: 2 | 3;
}) {
  const H = headingLevel === 2 ? "h2" : "h3";
  const [open, setOpen] = useState<number | null>(defaultOpen);
  const base = useId();
  return (
    <div className={`divide-y border-y ${dark ? "divide-white/10 border-white/10" : "divide-ink/10 border-ink/10"}`}>
      {items.map((it, i) => {
        const isOpen = open === i;
        const btnId = `${base}-b${i}`;
        const panelId = `${base}-p${i}`;
        return (
          <div key={it.q}>
            <H>
              <button
                id={btnId}
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setOpen(isOpen ? null : i)}
                className="group flex w-full items-center justify-between gap-6 py-5 text-left md:py-6"
              >
                <span className={`text-[17px] font-medium tracking-[-0.01em] md:text-lg ${dark ? "text-white" : "text-ink"}`}>{it.q}</span>
                <span
                  className={`grid size-9 shrink-0 place-items-center rounded-full transition-[background-color,transform] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                    isOpen ? "rotate-45 bg-amber text-ink" : dark ? "bg-white/[0.06] text-white group-hover:bg-white/10" : "bg-mist text-ink group-hover:bg-ink/[0.07]"
                  }`}
                >
                  <IconPlus className="size-4" />
                </span>
              </button>
            </H>
            <AnimatePresence initial={false}>
              {isOpen && (
                <m.div
                  id={panelId}
                  role="region"
                  aria-labelledby={btnId}
                  key="panel"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                  className="overflow-hidden"
                >
                  <div className={`max-w-2xl pb-6 pr-12 text-[15px] leading-relaxed ${dark ? "text-white/65" : "text-ink/65"}`}>{it.a}</div>
                </m.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
}

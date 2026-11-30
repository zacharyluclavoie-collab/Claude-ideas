"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useStore } from "@/components/providers/StoreProvider";
import { IconCart, IconClose, IconMenu } from "@/components/ui/Icons";

const nav = [
  { href: "/products/glowbar", label: "Shop GlowBar" },
  { href: "/#how-it-works", label: "How It Works" },
  { href: "/#bundles", label: "Bundles" },
  { href: "/faq", label: "FAQ" },
  { href: "/contact", label: "Contact" },
];

export function Logo({ dark = false }: { dark?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span className="relative grid size-7 place-items-center rounded-[9px] bg-ink ring-1 ring-white/10">
        <span className="absolute inset-x-1.5 bottom-[7px] h-[3px] rounded-full bg-amber shadow-[0_0_10px_2px_rgb(255_215_138/0.7)]" />
      </span>
      <span className={`text-[17px] font-semibold tracking-[-0.02em] ${dark ? "text-white" : "text-ink"}`}>
        North<span className="font-normal">Glow</span>
      </span>
    </span>
  );
}

export function Header() {
  const pathname = usePathname();
  const { itemCount, openDrawer, hydrated } = useStore();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const overHero = pathname === "/" && !scrolled && !menuOpen;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => setMenuOpen(false), [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    document.addEventListener("keydown", onKey);
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = prev;
    };
  }, [menuOpen]);

  return (
    <header className="fixed inset-x-0 top-0 z-40">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:rounded-full focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold">
        Skip to content
      </a>
      <div
        className={`transition-[background-color,box-shadow,backdrop-filter] duration-500 ${
          overHero ? "bg-transparent" : "glass shadow-[0_1px_0_rgb(16_17_20/0.06)]"
        }`}
      >
        <div className="container-x flex h-[var(--header-h)] items-center justify-between gap-6">
          <Link href="/" aria-label="NorthGlow home" className="shrink-0">
            <Logo dark={overHero} />
          </Link>

          <nav aria-label="Main" className="hidden lg:block">
            <ul className="flex items-center gap-1">
              {nav.map((n) => {
                const active = n.href === pathname;
                return (
                  <li key={n.href}>
                    <Link
                      href={n.href}
                      aria-current={active ? "page" : undefined}
                      className={`relative rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                        overHero ? "text-white/75 hover:text-white" : "text-ink/65 hover:text-ink"
                      } ${active ? (overHero ? "text-white" : "text-ink") : ""}`}
                    >
                      {n.label}
                      {active && <span className="absolute inset-x-4 -bottom-0.5 h-px bg-amber-deep" />}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={openDrawer}
              className={`relative grid size-11 place-items-center rounded-full transition-colors ${
                overHero ? "text-white hover:bg-white/10" : "text-ink hover:bg-ink/5"
              }`}
              aria-label={`Open cart, ${hydrated ? itemCount : 0} ${itemCount === 1 ? "item" : "items"}`}
            >
              <IconCart className="size-[22px]" />
              <AnimatePresence>
                {hydrated && itemCount > 0 && (
                  <m.span
                    key={itemCount}
                    initial={{ scale: 0.4, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.4, opacity: 0 }}
                    transition={{ type: "spring", stiffness: 500, damping: 22 }}
                    className="absolute right-1 top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-amber px-1 text-[10px] font-bold text-ink shadow-glow"
                  >
                    {itemCount}
                  </m.span>
                )}
              </AnimatePresence>
            </button>
            <button
              type="button"
              className={`grid size-11 place-items-center rounded-full lg:hidden ${overHero ? "text-white hover:bg-white/10" : "text-ink hover:bg-ink/5"}`}
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
              onClick={() => setMenuOpen((o) => !o)}
            >
              {menuOpen ? <IconClose className="size-6" /> : <IconMenu className="size-6" />}
            </button>
          </div>
        </div>
      </div>

      <AnimatePresence>
        {menuOpen && (
          <m.div
            id="mobile-menu"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="glass fixed inset-x-0 bottom-0 top-[var(--header-h)] overflow-y-auto lg:hidden"
          >
            <nav aria-label="Mobile" className="container-x py-6">
              <m.ul
                initial="hidden"
                animate="show"
                variants={{ hidden: {}, show: { transition: { staggerChildren: 0.05, delayChildren: 0.05 } } }}
              >
                {[{ href: "/", label: "Home" }, ...nav].map((n) => (
                  <m.li
                    key={n.href}
                    variants={{ hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: [0.16, 1, 0.3, 1] } } }}
                  >
                    <Link
                      href={n.href}
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center justify-between border-b border-ink/[0.07] py-5 text-2xl font-semibold tracking-[-0.02em] text-ink"
                    >
                      {n.label}
                      <span aria-hidden="true" className="text-ink/30">→</span>
                    </Link>
                  </m.li>
                ))}
              </m.ul>
            </nav>
          </m.div>
        )}
      </AnimatePresence>
    </header>
  );
}

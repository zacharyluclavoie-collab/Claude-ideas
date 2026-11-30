"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import Image from "next/image";
import { media } from "@/lib/media";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Reveal } from "@/components/motion/Reveal";

export function BeforeAfter() {
  const [pos, setPos] = useState(50);
  const [touched, setTouched] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();

  // One gentle demo sweep the first time the slider scrolls into view.
  useEffect(() => {
    if (reduce || touched || !ref.current) return;
    const el = ref.current;
    let raf = 0;
    let cancelled = false;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        const keys = [50, 25, 75, 50];
        const seg = 900;
        const t0 = performance.now() + 300;
        const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
        const tick = (now: number) => {
          if (cancelled) return;
          const t = Math.max(0, now - t0);
          const i = Math.min(keys.length - 2, Math.floor(t / seg));
          const local = Math.min(1, (t - i * seg) / seg);
          setPos(keys[i] + (keys[i + 1] - keys[i]) * ease(local));
          if (t < seg * (keys.length - 1)) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      io.disconnect();
    };
  }, [reduce, touched]);

  return (
    <section className="bg-ink pb-16 pt-8 text-white md:pb-20 md:pt-12" aria-labelledby="ba-title">
      <div className="container-x">
        <SectionHeading
          id="ba-title"
          dark
          eyebrow="See the difference"
          title="Same kitchen. Completely different evening."
          body="Drag the slider to compare the counter with the lights off and with GlowBar on."
        />
        <Reveal className="mx-auto mt-14 max-w-4xl">
          <div ref={ref} className="relative aspect-square select-none overflow-hidden rounded-[32px] bg-ink-3 ring-1 ring-white/10 has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-amber sm:aspect-[3/2]">
            <Image
              src={media.kitchen.src}
              alt="The same kitchen counter with the lights off (simulated)"
              fill
              sizes="(min-width: 768px) 720px, 100vw"
              className="object-cover object-[30%_50%] [filter:brightness(0.2)_saturate(0.5)]"
            />
            <div className="absolute inset-0" style={{ clipPath: `inset(0 0 0 ${pos}%)` }}>
              <Image src={media.kitchen.src} alt={media.kitchen.alt} fill sizes="(min-width: 768px) 720px, 100vw" placeholder="blur" className="object-cover object-[30%_50%]" />
            </div>
            <span className="pointer-events-none absolute left-4 top-4 rounded-full bg-black/55 px-3 py-1.5 text-xs font-semibold tracking-wide text-white/85 backdrop-blur">
              LIGHTS OFF
            </span>
            <span className="pointer-events-none absolute right-4 top-4 rounded-full bg-amber px-3 py-1.5 text-xs font-semibold tracking-wide text-ink">
              WITH GLOWBAR
            </span>
            {/* handle */}
            <div className="pointer-events-none absolute inset-y-0 w-0" style={{ left: `${pos}%` }} aria-hidden="true">
              <div className="absolute inset-y-0 -left-px w-0.5 bg-white/90 shadow-[0_0_20px_rgb(255_215_138/0.8)]" />
              <div className="absolute left-1/2 top-1/2 grid size-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-ink shadow-[0_8px_30px_rgb(0_0_0/0.35)]">
                <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M9 6l-6 6 6 6M15 6l6 6-6 6" />
                </svg>
              </div>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={0.5}
              value={pos}
              onChange={(e) => {
                setTouched(true);
                setPos(Number(e.target.value));
              }}
              onPointerDown={() => setTouched(true)}
              aria-label="Compare without and with GlowBar"
              aria-valuetext={`${Math.round(100 - pos)}% with GlowBar shown`}
              className="absolute inset-0 size-full cursor-ew-resize opacity-0"
              style={{ touchAction: "pan-y" }}
            />
          </div>
          <p className="mt-4 text-center text-xs text-white/55">Lifestyle imagery. The lights-off side is a simulated, darkened version of the same photo.</p>
        </Reveal>
      </div>
    </section>
  );
}

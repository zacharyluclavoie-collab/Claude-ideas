"use client";

import * as m from "motion/react-m";
import { ChargeScene, MagnetScene, SensorScene } from "@/components/art/Scenes";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { EASE } from "@/components/motion/Reveal";

const steps = [
  { n: "01", title: "INSTALL", body: "Attach the magnetic mounting system.", Scene: MagnetScene, alt: "Illustration: GlowBar attaching to its magnetic mount" },
  { n: "02", title: "CHARGE", body: "Recharge using USB-C.", Scene: ChargeScene, alt: "Illustration: USB-C cable connected to the GlowBar" },
  { n: "03", title: "ENJOY", body: "Let the motion sensor illuminate your space.", Scene: SensorScene, alt: "Illustration: GlowBar switching on as someone walks past" },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="relative overflow-hidden bg-mist py-24 md:py-32" aria-labelledby="how-title">
      <div className="container-x">
        <SectionHeading id="how-title" eyebrow="How it works" title="Three steps. Zero electricians." />
        <div className="relative mt-16">
          <m.div
            aria-hidden="true"
            className="absolute left-[16.6%] right-[16.6%] top-7 hidden h-px origin-left bg-gradient-to-r from-amber-deep/0 via-amber-deep/60 to-amber-deep/0 md:block"
            initial={{ scaleX: 0 }}
            whileInView={{ scaleX: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 1.6, ease: EASE, delay: 0.2 }}
          />
          <ol className="grid gap-6 md:grid-cols-3">
            {steps.map((s, i) => (
              <m.li
                key={s.n}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "0px 0px -10% 0px" }}
                transition={{ duration: 0.9, ease: EASE, delay: i * 0.15 }}
                className="group"
              >
                <div className="relative z-10 mx-auto grid size-14 place-items-center rounded-full bg-white text-sm font-bold tabular-nums text-ink shadow-card ring-1 ring-ink/5 transition-colors duration-500 group-hover:bg-amber">
                  {s.n}
                </div>
                <div className="mt-6 overflow-hidden rounded-[28px] bg-white shadow-card ring-1 ring-ink/5">
                  <div className="relative aspect-[4/3] overflow-hidden">
                    <s.Scene title={s.alt} className="absolute inset-0 size-full transition-transform duration-[1200ms] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]" />
                  </div>
                  <div className="p-6 md:p-7">
                    <h3 className="text-xs font-bold tracking-[0.16em] text-amber-ink">STEP {s.n} · {s.title}</h3>
                    <p className="mt-2 text-xl font-semibold tracking-[-0.02em]">{s.body}</p>
                  </div>
                </div>
              </m.li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

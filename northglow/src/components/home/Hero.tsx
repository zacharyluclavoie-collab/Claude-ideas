import Image from "next/image";
import { media, LIFESTYLE_CAPTION } from "@/lib/media";
import { ButtonLink } from "@/components/ui/Button";
import { IconArrow } from "@/components/ui/Icons";
import { store } from "@/config/store";

function Words({ text, start, className }: { text: string; start: number; className?: string }) {
  return (
    <span>
      {text.split(" ").map((w, i, a) => (
        <span key={i} className="inline-block overflow-hidden pb-[0.1em] align-bottom">
          <span className={`ng-word ${className ?? ""}`} style={{ animationDelay: `${start + i * 0.07}s` }}>
            {w}
            {i < a.length - 1 ? " " : ""}
          </span>
        </span>
      ))}
    </span>
  );
}

export function Hero() {
  return (
    <section className="relative isolate overflow-hidden bg-ink text-white" aria-labelledby="hero-title">
      {/* Ambient light: the section warms from dark to illuminated */}
      <div aria-hidden="true" className="ng-fade pointer-events-none absolute inset-0 -z-10" style={{ animationDelay: "0.4s" }}>
        <div className="anim-drift absolute -right-[20%] top-[10%] h-[70vmax] w-[70vmax] rounded-full bg-[radial-gradient(closest-side,rgb(255_215_138/0.20),transparent)]" />
        <div className="absolute -left-[10%] bottom-[-30%] h-[50vmax] w-[50vmax] rounded-full bg-[radial-gradient(closest-side,rgb(255_215_138/0.07),transparent)]" />
      </div>

      <div className="container-x grid min-h-[100svh] items-center gap-10 pb-14 pt-[calc(var(--header-h)+28px)] lg:grid-cols-[1.05fr_1fr] lg:gap-6 lg:pb-20">
        <div className="relative z-10 max-w-xl">
          <p className="ng-lift eyebrow inline-flex items-center gap-2 text-amber" style={{ animationDelay: "0.05s" }}>
            <span className="relative flex size-2" aria-hidden="true">
              <span className="anim-ping absolute inline-flex size-full rounded-full bg-amber" />
              <span className="relative inline-flex size-2 rounded-full bg-amber" />
            </span>
            {store.tagline}
          </p>
          <h1 id="hero-title" className="display mt-5 text-[44px] text-balance sm:text-6xl lg:text-[76px]">
            <Words text="Darkness Doesn’t" start={0.12} className="silver-text" />{" "}
            <Words text="Stand a Chance." start={0.3} className="amber-text" />
          </h1>
          <p className="ng-lift mt-6 max-w-md text-[17px] leading-relaxed text-white/65 text-pretty md:text-lg" style={{ animationDelay: "0.55s" }}>
            Meet NorthGlow GlowBar. Smart, rechargeable lighting that automatically brightens your space when you need it.
          </p>
          <div className="ng-rise mt-9 flex flex-col gap-3 sm:flex-row" style={{ animationDelay: "0.8s" }}>
            <ButtonLink href="/products/glowbar" variant="amber" size="lg">
              SHOP GLOWBAR <IconArrow className="size-4 transition-transform duration-300 group-hover:translate-x-1" />
            </ButtonLink>
            <ButtonLink href="#how-it-works" variant="ghost-dark" size="lg">
              SEE HOW IT WORKS
            </ButtonLink>
          </div>
          <ul className="ng-rise mt-10 flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/50" style={{ animationDelay: "1.1s" }}>
            {["USB-C rechargeable", "Magnetic snap-off charging", "3 colour temperatures", "No wiring, no drills"].map((t) => (
              <li key={t} className="inline-flex items-center gap-2">
                <span className="size-1 rounded-full bg-amber" aria-hidden="true" />
                {t}
              </li>
            ))}
          </ul>
        </div>

        <div className="ng-settle relative mx-auto w-full max-w-[560px] lg:max-w-none" style={{ animationDelay: "0.15s" }}>
          <div className="ng-glow-frame relative aspect-[4/5] overflow-hidden rounded-[32px] bg-ink-3 ring-1 ring-white/10 sm:aspect-[4/3] lg:aspect-[5/6]">
            <Image
              src={media.stairsNight.src}
              alt={media.stairsNight.alt}
              priority
              quality={60}
              fill
              sizes="(min-width: 1024px) 46vw, (min-width: 640px) 90vw, 100vw"
              className="object-cover object-[62%_50%]"
            />
            {/* lights-on reveal + one soft glow pulse */}
            <div aria-hidden="true" className="ng-lights-on absolute inset-0 bg-[#07080a]" />
            <div aria-hidden="true" className="ng-glow-pulse absolute inset-0 bg-[radial-gradient(60%_50%_at_75%_45%,rgb(255_215_138/0.35),transparent)]" />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/60 via-transparent to-transparent" />
            <span className="absolute right-3 top-3 rounded-full bg-black/45 px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-white/85 backdrop-blur">
              {LIFESTYLE_CAPTION}
            </span>
            <div
              className="ng-rise glass-dark absolute bottom-4 left-4 right-4 flex items-center gap-3 rounded-2xl p-3.5 ring-1 ring-white/10 sm:bottom-6 sm:left-6 sm:right-auto"
              style={{ animationDelay: "1.9s" }}
            >
              <span className="relative grid size-9 place-items-center rounded-full bg-amber/15" aria-hidden="true">
                <span className="anim-ping absolute inset-1 rounded-full border border-amber/70" />
                <span className="size-2.5 rounded-full bg-amber shadow-glow" />
              </span>
              <span>
                <span className="block text-sm font-semibold">Motion detected</span>
                <span className="block text-xs text-white/55">Lights on, automatically</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

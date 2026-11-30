import { ButtonLink } from "@/components/ui/Button";
import { Reveal } from "@/components/motion/Reveal";
import { IconArrow } from "@/components/ui/Icons";
import { BarShape } from "@/components/art/GlowBar";
import { store } from "@/config/store";

export function FinalCta() {
  return (
    <section className="relative isolate overflow-hidden bg-ink py-28 text-center text-white md:py-36">
      <div aria-hidden="true" className="anim-breathe absolute left-1/2 top-1/2 -z-10 h-[60vmax] w-[60vmax] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(255_215_138/0.22),transparent)]" />
      <div className="container-x">
        <Reveal>
          <svg viewBox="0 0 420 70" className="mx-auto w-56 sm:w-72" aria-hidden="true">
            <BarShape x={20} y={20} width={380} />
          </svg>
          <h2 className="display mx-auto mt-10 max-w-3xl text-[40px] text-balance sm:text-6xl">
            <span className="silver-text">{store.tagline.replace(".", "")}</span>
            <span className="amber-text">.</span>
          </h2>
          <p className="mx-auto mt-5 max-w-lg text-[17px] text-white/60">{store.supportingHeadline}</p>
          <div className="mt-10 flex justify-center">
            <ButtonLink href="/products/glowbar" variant="amber" size="lg">
              SHOP GLOWBAR <IconArrow className="size-4 transition-transform duration-300 group-hover:translate-x-1" />
            </ButtonLink>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

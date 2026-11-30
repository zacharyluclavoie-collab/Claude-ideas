import { SplitText, Reveal } from "@/components/motion/Reveal";
import { store } from "@/config/store";

export function Statement() {
  return (
    <section className="bg-white pb-4 pt-24 md:pb-8 md:pt-36">
      <div className="container-x max-w-5xl text-center">
        <p className="display text-[32px] leading-[1.1] text-balance sm:text-5xl md:text-6xl">
          <SplitText text="Transform dark spaces into beautifully illuminated spaces." />{" "}
          <SplitText text="Automatically." delay={0.5} className="text-amber-ink" />
        </p>
        <Reveal delay={0.3}>
          <p className="mx-auto mt-8 max-w-xl text-[17px] leading-relaxed text-ink/60">
            {store.productName} is a rechargeable LED light bar with a built-in motion sensor and 3 colour temperatures. It snaps onto a magnetic mount, pulls off to charge over USB-C, and needs no wiring or drilling.
          </p>
        </Reveal>
      </div>
    </section>
  );
}

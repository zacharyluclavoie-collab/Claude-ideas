import Image from "next/image";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Stagger, StaggerItem } from "@/components/motion/Reveal";
import { media, LIFESTYLE_CAPTION } from "@/lib/media";

const places = [
  { label: "Stairs", note: "A safer path at night", img: media.stairsNight, pos: "object-[60%_50%]" },
  { label: "Kitchen cabinets", note: "Soft light over the counter", img: media.kitchen, pos: "object-[35%_50%]" },
  { label: "Closets & hallways", note: "Find your coat without the overhead light", img: media.closetHallway, pos: "object-[40%_50%]" },
];

export function Locations() {
  return (
    <section className="bg-ink py-24 text-white md:py-32" aria-labelledby="loc-title">
      <div className="container-x">
        <SectionHeading id="loc-title" dark eyebrow="Made for real homes" title="One light. Every dark corner." body="Put one wherever you reach for a switch that isn’t there." />
        <Stagger className="mt-14 grid gap-3 sm:grid-cols-3 md:gap-4">
          {places.map((p) => (
            <StaggerItem key={p.label}>
              <figure className="group relative aspect-[4/3] overflow-hidden rounded-[24px] ring-1 ring-white/10 transition-transform duration-300 active:scale-[0.98] sm:aspect-[3/4] md:rounded-[28px]">
                <Image
                  src={p.img.src}
                  alt={p.img.alt}
                  fill
                  placeholder="blur"
                  sizes="(min-width: 640px) 33vw, 100vw"
                  className={`object-cover ${p.pos} transition-transform duration-[1400ms] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.05]`}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/5 to-transparent" />
                <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(50%_40%_at_50%_20%,rgb(255_215_138/0.3),transparent)] opacity-0 mix-blend-screen transition-opacity duration-700 group-hover:opacity-100" />
                <figcaption className="absolute inset-x-0 bottom-0 p-5 md:p-6">
                  <span className="block text-xl font-semibold tracking-[-0.01em] md:text-2xl">{p.label}</span>
                  <span className="block text-sm text-white/70">{p.note}</span>
                </figcaption>
              </figure>
            </StaggerItem>
          ))}
        </Stagger>
        <p className="mt-4 text-center text-xs text-white/55">{LIFESTYLE_CAPTION}</p>
      </div>
    </section>
  );
}

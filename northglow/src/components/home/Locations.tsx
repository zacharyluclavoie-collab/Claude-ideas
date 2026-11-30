import { CabinetScene, ClosetScene, HallwayScene, StairScene } from "@/components/art/Scenes";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Stagger, StaggerItem } from "@/components/motion/Reveal";

const places = [
  { label: "Stairs", note: "A safer path at night", Scene: StairScene },
  { label: "Closets", note: "Find the right shirt, first time", Scene: ClosetScene },
  { label: "Cabinets", note: "See every jar and spice", Scene: (p: { className?: string; title: string }) => <CabinetScene lit {...p} /> },
  { label: "Hallways", note: "Gentle light for late-night walks", Scene: HallwayScene },
];

export function Locations() {
  return (
    <section className="bg-ink py-24 text-white md:py-32" aria-labelledby="loc-title">
      <div className="container-x">
        <SectionHeading id="loc-title" dark eyebrow="Made for real homes" title="One light. Every dark corner." body="Buy a few and put them wherever you reach for a switch that isn’t there." />
        <Stagger className="mt-14 grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
          {places.map((p) => (
            <StaggerItem key={p.label}>
              <figure className="group relative aspect-[3/4] overflow-hidden rounded-[24px] ring-1 ring-white/10 md:rounded-[28px]">
                <p.Scene title={`Illustration: GlowBar in ${p.label.toLowerCase()}`} className="absolute inset-0 size-full transition-transform duration-[1400ms] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.06]" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
                <figcaption className="absolute inset-x-0 bottom-0 p-4 md:p-6">
                  <span className="block text-lg font-semibold tracking-[-0.01em] md:text-2xl">{p.label}</span>
                  <span className="block text-xs text-white/60 md:text-sm">{p.note}</span>
                </figcaption>
              </figure>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}

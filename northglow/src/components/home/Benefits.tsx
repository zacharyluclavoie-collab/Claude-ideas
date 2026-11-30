import { Stagger, StaggerItem } from "@/components/motion/Reveal";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { IconHome, IconMagnet, IconMotion, IconNoWire, IconTemp, IconUsbC } from "@/components/ui/Icons";

const features = [
  { icon: IconMotion, title: "AUTOMATIC LIGHTING", body: "Walk into a dark space and let GlowBar illuminate your way.", wide: true },
  { icon: IconUsbC, title: "USB-C RECHARGEABLE", body: "Snap it off the mount, charge with USB-C, snap it back." },
  { icon: IconTemp, title: "3 COLOUR TEMPERATURES", body: "Choose the tone that suits each room." },
  { icon: IconMagnet, title: "MAGNETIC INSTALLATION", body: "Simple installation with magnetic mounting." },
  { icon: IconNoWire, title: "NO WIRING, NO DRILLS", body: "No electrician and no complicated electrical work." },
  { icon: IconHome, title: "MULTIPLE LOCATIONS", body: "Perfect for cabinets, closets, stairs, and hallways." },
];

export function Benefits() {
  return (
    <section className="bg-white py-24 md:py-32" aria-labelledby="benefits-title">
      <div className="container-x">
        <SectionHeading
          id="benefits-title"
          eyebrow="Why GlowBar"
          title={<>Light that shows up. <span className="text-ink/35">Then gets out of the way.</span></>}
        />
        <Stagger className="mt-16 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f, i) => (
            <StaggerItem key={f.title} >
              <article
                className={`group relative h-full overflow-hidden rounded-[28px] p-7 transition-[transform,box-shadow] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-1 active:scale-[0.98] md:p-8 ${
                  i === 0 ? "bg-ink text-white hover:shadow-[0_30px_80px_-30px_rgb(255_215_138/0.45)]" : "bg-mist text-ink hover:shadow-card"
                }`}
              >
                <div
                  aria-hidden="true"
                  className={`absolute -right-16 -top-16 size-48 rounded-full opacity-0 blur-2xl transition-opacity duration-700 group-hover:opacity-100 ${
                    i === 0 ? "bg-amber/25" : "bg-amber/40"
                  }`}
                />
                <span
                  className={`relative grid size-14 place-items-center rounded-2xl transition-[transform,background-color] duration-500 group-hover:scale-105 ${
                    i === 0 ? "bg-amber text-ink shadow-glow" : "bg-white text-ink ring-1 ring-ink/5 group-hover:bg-amber"
                  }`}
                >
                  <f.icon className="size-7" />
                </span>
                <h3 className={`relative mt-8 text-xs font-bold tracking-[0.16em] ${i === 0 ? "text-amber" : "text-ink/50"}`}>{f.title}</h3>
                <p className={`relative mt-3 font-semibold tracking-[-0.02em] ${i === 0 ? "text-2xl leading-tight" : "text-xl leading-snug"}`}>{f.body}</p>
              </article>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}

import { DemoVideo } from "@/components/media/DemoVideo";
import { Reveal } from "@/components/motion/Reveal";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { LIFESTYLE_CAPTION } from "@/lib/media";

export function VideoDemo({ id = "demo" }: { id?: string }) {
  return (
    <section id={id} className="bg-ink pb-16 pt-24 text-white md:pb-20 md:pt-32" aria-labelledby={`${id}-title`}>
      <div className="container-x">
        <SectionHeading
          id={`${id}-title`}
          dark
          eyebrow="See it in action"
          title="Walk in. Lights on. Hands free."
          body="GlowBar senses movement and lights the way, then switches off when you’ve gone."
        />
        <Reveal className="mx-auto mt-14 max-w-5xl">
          <div className="ng-glow-frame relative aspect-[3/2] overflow-hidden rounded-[32px] bg-ink-3 ring-1 ring-white/10">
            <DemoVideo className="absolute inset-0 size-full object-cover" label="Video: GlowBars switching on along a staircase as a dog walks down" />
          </div>
          <p className="mt-4 text-center text-xs text-white/55">{LIFESTYLE_CAPTION}. Muted video.</p>
        </Reveal>
      </div>
    </section>
  );
}

"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useStore } from "@/components/providers/StoreProvider";
import { ChargeScene, MagnetScene, SensorScene } from "@/components/art/Scenes";
import { media, LIFESTYLE_CAPTION } from "@/lib/media";
import { DemoVideo } from "@/components/media/DemoVideo";

type Media = { key: string; label: string; render: (cls: string, thumb?: boolean) => React.ReactNode; tag?: string };

const photo = (key: string, label: string, m: (typeof media)[keyof typeof media], tag?: string, pos = "object-center"): Media => ({
  key,
  label,
  tag,
  render: (c, thumb) => (
    <Image src={m.src} alt={thumb ? "" : m.alt} fill placeholder={thumb || key === "product" ? "empty" : "blur"} priority={key === "product" && !thumb} quality={60} sizes={thumb ? "80px" : "(min-width: 1024px) 50vw, 100vw"} className={`object-cover ${pos} ${c}`} />
  ),
});

const localMedia: Media[] = [
  photo("product", "GlowBar, mount & USB-C cable", media.heroProduct),
  photo("stairs", "Stairs", media.stairsNight, LIFESTYLE_CAPTION, "object-[60%_50%]"),
  {
    key: "video",
    label: "Motion demo",
    tag: LIFESTYLE_CAPTION,
    render: (c, thumb) =>
      thumb ? (
        <span className="absolute inset-0">
          <Image src={media.stairsNight.src} alt="" fill sizes="80px" className="object-cover object-[60%_50%]" />
          <span className="absolute inset-0 grid place-items-center bg-black/30">
            <svg viewBox="0 0 24 24" className="size-6 text-white" fill="currentColor"><path d="M8 5.5v13l10-6.5z" /></svg>
          </span>
        </span>
      ) : (
        <DemoVideo className={`object-cover ${c}`} label="Video: GlowBars switching on along a staircase as a dog walks down" />
      ),
  },
  photo("kitchen", "Kitchen cabinets", media.kitchen, LIFESTYLE_CAPTION, "object-[35%_50%]"),
  photo("closet", "Closet & hallway", media.closetHallway, LIFESTYLE_CAPTION, "object-[40%_50%]"),
  { key: "magnet", label: "Magnetic snap-off mount", tag: "Illustration", render: (c) => <MagnetScene className={c} title="Illustration: GlowBar snapping onto its magnetic mount" /> },
  { key: "charge", label: "USB-C charging", tag: "Illustration", render: (c) => <ChargeScene className={c} title="Illustration: USB-C cable connected to GlowBar" /> },
  { key: "sensor", label: "Motion sensor", tag: "Illustration", render: (c) => <SensorScene className={c} title="Illustration: motion sensor detecting someone walking past" /> },
];

export function ProductGallery() {
  const { catalog } = useStore();
  const photos: Media[] = catalog.images.map((img, i) => ({
    key: `photo-${i}`,
    label: img.alt,
    render: (c) => (
      <Image src={img.url} alt={img.alt} fill priority={i === 0} sizes="(min-width: 1024px) 50vw, 100vw" className={`object-cover ${c}`} />
    ),
  }));
  const items = [...photos, ...localMedia];
  const [[index, dir], setState] = useState<[number, number]>([0, 0]);
  const start = useRef<number | null>(null);

  const go = (next: number) => {
    const n = (next + items.length) % items.length;
    setState([n, n > index ? 1 : -1]);
  };
  const current = items[index];

  return (
    <div className="lg:sticky lg:top-[calc(var(--header-h)+24px)]">
      <div
        className="relative aspect-square overflow-hidden rounded-[32px] bg-mist ring-1 ring-ink/5"
        onPointerDown={(e) => (start.current = e.clientX)}
        onPointerUp={(e) => {
          if (start.current === null) return;
          const dx = e.clientX - start.current;
          start.current = null;
          if (Math.abs(dx) > 40) go(index + (dx < 0 ? 1 : -1));
        }}
        style={{ touchAction: "pan-y" }}
        aria-roledescription="carousel"
        aria-label="Product images"
      >
        <AnimatePresence initial={false} custom={dir} mode="popLayout">
          <m.div
            key={current.key}
            custom={dir}
            initial={{ opacity: 0, scale: 1.04, x: dir * 30 }}
            animate={{ opacity: 1, scale: 1, x: 0 }}
            exit={{ opacity: 0, scale: 0.98, x: dir * -30 }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0"
            role="group"
            aria-roledescription="slide"
            aria-label={`${index + 1} of ${items.length}: ${current.label}`}
          >
            {current.render("absolute inset-0 size-full")}
          </m.div>
        </AnimatePresence>
        <div className="pointer-events-none absolute bottom-4 left-4 flex items-center gap-2">
          <span className="rounded-full bg-white/85 px-3 py-1 text-xs font-semibold text-ink backdrop-blur">{current.label}</span>
          {current.tag && <span className="rounded-full bg-black/45 px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-white/90 backdrop-blur">{current.tag}</span>}
        </div>
        <div className="absolute bottom-4 right-4 flex gap-2">
          <GalleryArrow dir="prev" onClick={() => go(index - 1)} />
          <GalleryArrow dir="next" onClick={() => go(index + 1)} />
        </div>
      </div>
      <div className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]" role="tablist" aria-label="Choose image">
        {items.map((mm, i) => (
          <button
            key={mm.key}
            type="button"
            role="tab"
            aria-selected={i === index}
            aria-label={mm.label}
            onClick={() => go(i)}
            className={`relative size-[68px] shrink-0 overflow-hidden rounded-2xl bg-mist transition-[box-shadow,opacity,transform] duration-300 hover:opacity-100 sm:size-20 ${
              i === index ? "opacity-100 ring-2 ring-ink ring-offset-2" : "opacity-60 hover:-translate-y-0.5 active:scale-95"
            }`}
          >
            <span aria-hidden="true">{mm.render("absolute inset-0 size-full pointer-events-none", true)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function GalleryArrow({ dir, onClick }: { dir: "prev" | "next"; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={dir === "prev" ? "Previous image" : "Next image"}
      className="grid size-10 place-items-center rounded-full bg-white/85 text-ink shadow-sm backdrop-blur transition hover:scale-105 hover:bg-white active:scale-95"
    >
      <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={dir === "prev" ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6"} />
      </svg>
    </button>
  );
}

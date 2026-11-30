"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useStore } from "@/components/providers/StoreProvider";
import { ChargeScene, ClosetScene, HallwayScene, MagnetScene, SensorScene, StairScene, StudioScene, CabinetScene } from "@/components/art/Scenes";

type Media = { key: string; label: string; render: (cls: string) => React.ReactNode; illustration: boolean };

const illustrations: Media[] = [
  { key: "studio", label: "GlowBar", illustration: true, render: (c) => <StudioScene className={c} title="Illustration: NorthGlow GlowBar, front view, light on" /> },
  { key: "studio-dark", label: "Lit", illustration: true, render: (c) => <StudioScene dark className={c} title="Illustration: GlowBar glowing in a dark room" /> },
  { key: "magnet", label: "Magnetic mount", illustration: true, render: (c) => <MagnetScene className={c} title="Illustration: GlowBar attaching to its magnetic mount" /> },
  { key: "charge", label: "USB-C charging", illustration: true, render: (c) => <ChargeScene className={c} title="Illustration: USB-C cable connected to GlowBar" /> },
  { key: "sensor", label: "Motion sensor", illustration: true, render: (c) => <SensorScene className={c} title="Illustration: motion sensor detecting someone walking past" /> },
  { key: "cabinet", label: "Cabinet", illustration: true, render: (c) => <CabinetScene lit className={c} title="Illustration: GlowBar inside a kitchen cabinet" /> },
  { key: "closet", label: "Closet", illustration: true, render: (c) => <ClosetScene className={c} title="Illustration: GlowBar inside a wardrobe" /> },
  { key: "stairs", label: "Stairs", illustration: true, render: (c) => <StairScene className={c} title="Illustration: GlowBars under each stair" /> },
  { key: "hallway", label: "Hallway", illustration: true, render: (c) => <HallwayScene className={c} title="Illustration: GlowBars along a hallway at night" /> },
];

export function ProductGallery() {
  const { catalog } = useStore();
  const photos: Media[] = catalog.images.map((img, i) => ({
    key: `photo-${i}`,
    label: img.alt,
    illustration: false,
    render: (c) => (
      <Image src={img.url} alt={img.alt} fill priority={i === 0} sizes="(min-width: 1024px) 50vw, 100vw" className={`object-cover ${c}`} />
    ),
  }));
  const media = [...photos, ...illustrations];
  const [[index, dir], setState] = useState<[number, number]>([0, 0]);
  const start = useRef<number | null>(null);

  const go = (next: number) => {
    const n = (next + media.length) % media.length;
    setState([n, n > index ? 1 : -1]);
  };
  const current = media[index];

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
            aria-label={`${index + 1} of ${media.length}: ${current.label}`}
          >
            {current.render("absolute inset-0 size-full")}
          </m.div>
        </AnimatePresence>
        <div className="pointer-events-none absolute bottom-4 left-4 flex items-center gap-2">
          <span className="rounded-full bg-white/85 px-3 py-1 text-xs font-semibold text-ink backdrop-blur">{current.label}</span>
          {current.illustration && <span className="rounded-full bg-black/40 px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-white/85 backdrop-blur">Illustration</span>}
        </div>
        <div className="absolute bottom-4 right-4 flex gap-2">
          <GalleryArrow dir="prev" onClick={() => go(index - 1)} />
          <GalleryArrow dir="next" onClick={() => go(index + 1)} />
        </div>
      </div>
      <div className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]" role="tablist" aria-label="Choose image">
        {media.map((mm, i) => (
          <button
            key={mm.key}
            type="button"
            role="tab"
            aria-selected={i === index}
            aria-label={mm.label}
            onClick={() => go(i)}
            className={`relative size-[68px] shrink-0 overflow-hidden rounded-2xl bg-mist transition-[box-shadow,opacity,transform] duration-300 hover:opacity-100 sm:size-20 ${
              i === index ? "opacity-100 ring-2 ring-ink ring-offset-2" : "opacity-60 hover:-translate-y-0.5"
            }`}
          >
            <span aria-hidden="true">{mm.render("absolute inset-0 size-full pointer-events-none")}</span>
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

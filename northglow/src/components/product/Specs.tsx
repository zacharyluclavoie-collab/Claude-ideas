import { specLabels, store } from "@/config/store";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/Reveal";
import { IconHome, IconMagnet, IconMotion, IconNoWire, IconTemp, IconUsbC } from "@/components/ui/Icons";

const highlights = [
  { icon: IconMotion, title: "Automatic motion detection", body: "Lights up when it senses movement, so you never fumble for a switch." },
  { icon: IconUsbC, title: "USB-C rechargeable", body: "A built-in rechargeable battery you top up with a USB-C cable." },
  { icon: IconMagnet, title: "Magnetic snap-off charging", body: "Snaps onto its magnetic mount and pulls off in a second when it’s time to charge." },
  { icon: IconTemp, title: "3 colour temperatures", body: "Pick a warmer or cooler tone to suit each space." },
  { icon: IconNoWire, title: "No wiring, no drills", body: "No hard-wiring, outlets or electrician required." },
  { icon: IconHome, title: "Indoor spaces", body: "Stairs, closets, cabinets, hallways and other indoor spaces." },
];

export function Specs() {
  const pending = store.pendingSpecs as readonly string[];
  const verified = (Object.keys(store.specs) as (keyof typeof store.specs)[])
    .map((k) => ({ label: specLabels[k], value: store.specs[k] ?? (pending.includes(k) ? "Confirmed at launch" : null) }))
    .filter((s): s is { label: string; value: string } => Boolean(s.value));
  return (
    <section id="details" className="bg-mist py-24 md:py-28" aria-labelledby="details-title">
      <div className="container-x grid gap-12 lg:grid-cols-[1fr_1.4fr]">
        <Reveal>
          <p className="eyebrow text-amber-ink">Details</p>
          <h2 id="details-title" className="display mt-3 text-4xl text-balance sm:text-5xl">Designed to disappear. Until you need it.</h2>
          <p className="mt-5 text-[17px] leading-relaxed text-ink/60">
            A minimal, low-profile design with a discreet built-in motion sensor. GlowBar stays out of the way when it’s off and lights up the space when it’s on.
          </p>
        </Reveal>
        <div>
          <Stagger className="grid gap-3 sm:grid-cols-2">
            {highlights.map((h) => (
              <StaggerItem key={h.title}>
                <div className="flex h-full gap-4 rounded-[24px] bg-white p-5 ring-1 ring-ink/5">
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-mist"><h.icon className="size-6" /></span>
                  <div>
                    <h3 className="font-semibold tracking-[-0.01em]">{h.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-ink/60">{h.body}</p>
                  </div>
                </div>
              </StaggerItem>
            ))}
          </Stagger>
          {verified.length > 0 && (
            <Reveal className="mt-8">
              <h3 className="text-sm font-semibold">Specifications</h3>
              <dl className="mt-3 divide-y divide-ink/10 rounded-[24px] bg-white px-5 ring-1 ring-ink/5">
                {verified.map((s) => (
                  <div key={s.label} className="flex justify-between gap-6 py-3.5 text-sm">
                    <dt className="text-ink/60">{s.label}</dt>
                    <dd className={`text-right font-medium ${s.value === "Confirmed at launch" ? "text-ink/60" : ""}`}>{s.value}</dd>
                  </div>
                ))}
              </dl>
            </Reveal>
          )}
        </div>
      </div>
    </section>
  );
}

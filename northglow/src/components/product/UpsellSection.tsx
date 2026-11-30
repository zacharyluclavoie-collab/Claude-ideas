"use client";

import { useStore } from "@/components/providers/StoreProvider";
import { UpsellCard } from "@/components/cart/CartParts";
import { Reveal } from "@/components/motion/Reveal";

/** Only renders when the hand warmer is actually available. */
export function UpsellSection() {
  const { catalog } = useStore();
  if (!catalog.upsell?.available) return null;
  return (
    <section className="bg-white py-16" aria-labelledby="upsell-title">
      <div className="container-x max-w-3xl">
        <Reveal>
          <h2 id="upsell-title" className="mb-4 text-center text-sm font-semibold text-ink/60">Pairs well with</h2>
          <UpsellCard />
        </Reveal>
      </div>
    </section>
  );
}

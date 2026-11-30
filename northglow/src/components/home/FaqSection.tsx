import Link from "next/link";
import { faqs } from "@/config/faq";
import { Accordion } from "@/components/ui/Accordion";
import { Reveal } from "@/components/motion/Reveal";
import { SectionHeading } from "@/components/ui/SectionHeading";

export function FaqSection({ limit }: { limit?: number }) {
  const items = (limit ? faqs.slice(0, limit) : faqs).map((f) => ({ q: f.q, a: f.a }));
  return (
    <section className="bg-white py-24 md:py-28" aria-labelledby="faq-title">
      <div className="container-x grid gap-12 lg:grid-cols-[1fr_1.6fr]">
        <div>
          <SectionHeading id="faq-title" align="left" eyebrow="FAQ" title="Questions, answered." body="Everything you need to know before you light up your home." />
          {limit && <Reveal delay={0.1}>
            <Link href="/faq" className="mt-6 inline-block text-sm font-semibold underline decoration-amber-deep/60 underline-offset-4">
              See all FAQs
            </Link>
          </Reveal>}
        </div>
        <Reveal delay={0.1}>
          <Accordion items={items} />
        </Reveal>
      </div>
    </section>
  );
}

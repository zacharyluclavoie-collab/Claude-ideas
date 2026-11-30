import type { Metadata } from "next";
import Link from "next/link";
import { faqs } from "@/config/faq";
import { Accordion } from "@/components/ui/Accordion";
import { store } from "@/config/store";

export const metadata: Metadata = {
  title: "FAQ",
  description: "Answers about NorthGlow GlowBar: how it works, installation, charging, shipping, tracking and returns.",
  alternates: { canonical: "/faq" },
};

export default function FaqPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };
  return (
    <div className="bg-white pb-24 pt-[calc(var(--header-h)+48px)]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <div className="container-x max-w-3xl">
        <div className="ng-lift">
          <p className="eyebrow text-amber-ink">Help centre</p>
          <h1 className="display mt-3 text-4xl sm:text-6xl">Frequently asked questions</h1>
          <p className="mt-5 text-[17px] text-ink/60">Can’t find your answer? <Link href="/contact" className="font-semibold text-ink underline decoration-amber-deep/60 underline-offset-4">Contact us</Link> or email {store.supportEmail}.</p>
        </div>
        <div className="ng-lift mt-12" style={{ animationDelay: "0.08s" }}>
          <Accordion items={faqs} headingLevel={2} />
        </div>
      </div>
    </div>
  );
}

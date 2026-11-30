import type { Metadata } from "next";
import { ContactForm } from "./ContactForm";
import { Reveal } from "@/components/motion/Reveal";
import { store } from "@/config/store";
import { IconMail, IconTruck, IconReturn } from "@/components/ui/Icons";
import Link from "next/link";

export const metadata: Metadata = { title: "Contact", description: "Get in touch with the NorthGlow team.", alternates: { canonical: "/contact" } };

export default function ContactPage() {
  const formConnected = Boolean(process.env.RESEND_API_KEY && process.env.CONTACT_FROM_EMAIL);
  return (
    <div className="bg-white pb-24 pt-[calc(var(--header-h)+48px)]">
      <div className="container-x grid gap-12 lg:grid-cols-[1fr_1.3fr]">
        <div className="ng-lift">
          <p className="eyebrow text-amber-ink">Contact</p>
          <h1 className="display mt-3 text-4xl sm:text-6xl">We’re here to help.</h1>
          <p className="mt-5 max-w-md text-[17px] leading-relaxed text-ink/60">
            Questions about GlowBar, an order, or a return? Send us a message and we’ll reply by email.
          </p>
          <ul className="mt-10 space-y-3">
            <li>
              <a href={`mailto:${store.supportEmail}`} className="flex items-center gap-4 rounded-[22px] bg-mist p-5 transition hover:bg-ink/[0.06]">
                <span className="grid size-11 place-items-center rounded-xl bg-white"><IconMail className="size-5" /></span>
                <span><span className="block text-sm font-semibold">Email</span><span className="block text-sm text-ink/60">{store.supportEmail}</span></span>
              </a>
            </li>
            <li>
              <Link href="/shipping" className="flex items-center gap-4 rounded-[22px] bg-mist p-5 transition hover:bg-ink/[0.06]">
                <span className="grid size-11 place-items-center rounded-xl bg-white"><IconTruck className="size-5" /></span>
                <span><span className="block text-sm font-semibold">Shipping & tracking</span><span className="block text-sm text-ink/60">Estimated delivery {store.policies.deliveryWindow}</span></span>
              </Link>
            </li>
            <li>
              <Link href="/returns" className="flex items-center gap-4 rounded-[22px] bg-mist p-5 transition hover:bg-ink/[0.06]">
                <span className="grid size-11 place-items-center rounded-xl bg-white"><IconReturn className="size-5" /></span>
                <span><span className="block text-sm font-semibold">Returns</span><span className="block text-sm text-ink/60">{store.policies.returnWindowDays} days from delivery</span></span>
              </Link>
            </li>
          </ul>
        </div>
        <Reveal delay={0.1}>
          <ContactForm connected={formConnected} email={store.supportEmail} />
        </Reveal>
      </div>
    </div>
  );
}

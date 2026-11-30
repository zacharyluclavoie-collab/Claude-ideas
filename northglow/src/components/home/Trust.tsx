import Link from "next/link";
import { Stagger, StaggerItem } from "@/components/motion/Reveal";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { IconLock, IconMail, IconReturn, IconTruck } from "@/components/ui/Icons";
import { store } from "@/config/store";
import { formatMoney } from "@/lib/money";

export function Trust() {
  const items = [
    {
      icon: IconLock,
      title: "Secure checkout",
      body: "Payments are processed on Shopify’s encrypted checkout. We never see or store your card details.",
      href: "/privacy",
      cta: "Privacy policy",
    },
    {
      icon: IconTruck,
      title: `Free shipping over ${formatMoney(store.freeShippingThreshold).replace(".00", "")}`,
      body: `Estimated delivery is ${store.policies.deliveryWindow}, depending on shipping method and destination. We can’t guarantee delivery by a specific date, including holidays.`,
      href: "/shipping",
      cta: "Shipping policy",
    },
    {
      icon: IconReturn,
      title: `${store.policies.returnWindowDays}-day returns`,
      body: `Not right for your space? Request a return within ${store.policies.returnWindowDays} days of delivery.`,
      href: "/returns",
      cta: "Returns policy",
    },
    {
      icon: IconMail,
      title: "Real people, real answers",
      body: `Questions before or after you buy? Email ${store.supportEmail} or use our contact form.`,
      href: "/contact",
      cta: "Contact us",
    },
  ];
  return (
    <section className="bg-mist py-24 md:py-28" aria-labelledby="trust-title">
      <div className="container-x">
        <SectionHeading id="trust-title" eyebrow="Buy with confidence" title="Straightforward from cart to doorstep." />
        <Stagger className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((i) => (
            <StaggerItem key={i.title}>
              <div className="group flex h-full flex-col rounded-[28px] bg-white p-7 shadow-card ring-1 ring-ink/5 transition-transform duration-500 hover:-translate-y-1 active:scale-[0.98]">
                <span className="grid size-12 place-items-center rounded-2xl bg-mist text-ink transition-colors duration-500 group-hover:bg-amber">
                  <i.icon className="size-6" />
                </span>
                <h3 className="mt-6 text-lg font-semibold tracking-[-0.01em]">{i.title}</h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-ink/60">{i.body}</p>
                <Link href={i.href} className="mt-5 text-sm font-semibold text-ink underline decoration-amber-deep/60 underline-offset-4 hover:decoration-amber-deep">
                  {i.cta}
                </Link>
              </div>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}

import Link from "next/link";
import { store } from "@/config/store";

const links = [
  { href: "/shipping", label: "Shipping" },
  { href: "/returns", label: "Returns" },
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
];

export function PolicyLayout({ title, intro, current, children }: { title: string; intro: string; current: string; children: React.ReactNode }) {
  return (
    <div className="bg-white pb-24 pt-[calc(var(--header-h)+48px)]">
      <div className="container-x max-w-3xl">
        <div className="ng-lift">
          <nav aria-label="Policies" className="flex flex-wrap gap-2">
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                aria-current={l.href === current ? "page" : undefined}
                className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${l.href === current ? "bg-ink text-white" : "bg-mist text-ink/65 hover:text-ink"}`}
              >
                {l.label}
              </Link>
            ))}
          </nav>
          <h1 className="display mt-8 text-4xl sm:text-5xl">{title}</h1>
          <p className="mt-4 text-[17px] leading-relaxed text-ink/60">{intro}</p>
          <p className="mt-3 text-xs text-ink/60">Last updated {store.policies.lastUpdated}</p>
        </div>
        <div className="prose-policy mt-6">{children}</div>
        <div className="mt-14 rounded-[24px] bg-mist p-6 text-sm text-ink/65">
          Questions about this policy? Email <a className="font-semibold text-ink underline underline-offset-2" href={`mailto:${store.supportEmail}`}>{store.supportEmail}</a> or use our{" "}
          <Link href="/contact" className="font-semibold text-ink underline underline-offset-2">contact form</Link>.
        </div>
      </div>
    </div>
  );
}

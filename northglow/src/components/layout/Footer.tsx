import Link from "next/link";
import { store } from "@/config/store";
import { Logo } from "./Header";
import { ConsentSettingsLink } from "./ConsentBanner";

const cols = [
  {
    title: "Shop",
    links: [
      { href: "/products/glowbar", label: "NorthGlow GlowBar" },
      { href: "/#bundles", label: "Bundles" },
      { href: "/cart", label: "Cart" },
    ],
  },
  {
    title: "Support",
    links: [
      { href: "/faq", label: "FAQ" },
      { href: "/contact", label: "Contact us" },
      { href: "/shipping", label: "Shipping policy" },
      { href: "/returns", label: "Returns policy" },
    ],
  },
  {
    title: "Legal",
    links: [
      { href: "/privacy", label: "Privacy policy" },
      { href: "/terms", label: "Terms of service" },
    ],
  },
];

export function Footer() {
  return (
    <footer className="bg-ink text-white" data-site-footer>
      <div className="container-x grid gap-12 py-16 md:grid-cols-[1.3fr_2fr] md:py-20">
        <div className="max-w-sm">
          <Logo dark />
          <p className="mt-5 text-sm leading-relaxed text-white/60">{store.tagline} Rechargeable motion-sensor lighting for the spaces you use every day.</p>
          <a href={`mailto:${store.supportEmail}`} className="mt-6 inline-block text-sm font-medium text-amber hover:underline">
            {store.supportEmail}
          </a>
        </div>
        <div className="grid grid-cols-2 gap-10 sm:grid-cols-3">
          {cols.map((c) => (
            <div key={c.title}>
              <h2 className="eyebrow text-white/55">{c.title}</h2>
              <ul className="mt-4 space-y-3">
                {c.links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className="text-sm text-white/75 transition-colors hover:text-white">
                      {l.label}
                    </Link>
                  </li>
                ))}
                {c.title === "Legal" && (
                  <li>
                    <ConsentSettingsLink />
                  </li>
                )}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="container-x flex flex-col gap-2 py-6 text-xs text-white/55 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} {store.policies.legalEntity}. All rights reserved.</p>
          <p>Prices in Canadian dollars (CAD).</p>
        </div>
      </div>
    </footer>
  );
}

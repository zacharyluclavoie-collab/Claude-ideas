"use client";

import Link from "next/link";
import Script from "next/script";
import { useEffect, useState } from "react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { CONSENT_EVENT, openConsentSettings, readConsent, writeConsent, type Consent } from "@/lib/consent";
import { Button } from "@/components/ui/Button";

const GA_ID = process.env.NEXT_PUBLIC_GA_ID;
const META_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID;
const TIKTOK_ID = process.env.NEXT_PUBLIC_TIKTOK_PIXEL_ID;
export const analyticsConfigured = Boolean(GA_ID || META_ID || TIKTOK_ID);

function useConsent() {
  const [consent, setConsent] = useState<Consent | null>(null);
  useEffect(() => {
    setConsent(readConsent());
    const on = (e: Event) => setConsent((e as CustomEvent<Consent>).detail);
    window.addEventListener(CONSENT_EVENT, on);
    return () => window.removeEventListener(CONSENT_EVENT, on);
  }, []);
  return consent;
}

/** Loads tracking scripts only after consent, and only when IDs are configured. */
export function AnalyticsScripts() {
  const consent = useConsent();
  if (!consent) return null;
  return (
    <>
      {GA_ID && consent.analytics && (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="afterInteractive" />
          <Script id="ga-init" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;
gtag('consent','default',{ad_storage:'${consent.marketing ? "granted" : "denied"}',ad_user_data:'${consent.marketing ? "granted" : "denied"}',ad_personalization:'${consent.marketing ? "granted" : "denied"}',analytics_storage:'granted'});
gtag('js',new Date());gtag('config','${GA_ID}',{anonymize_ip:true});`}
          </Script>
        </>
      )}
      {META_ID && consent.marketing && (
        <Script id="meta-pixel" strategy="afterInteractive">
          {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
fbq('init','${META_ID}');fbq('track','PageView');`}
        </Script>
      )}
      {TIKTOK_ID && consent.marketing && (
        <Script id="tiktok-pixel" strategy="afterInteractive">
          {`!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie","holdConsent","revokeConsent","grantConsent"],ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e},ttq.load=function(e,n){var r="https://analytics.tiktok.com/i18n/pixel/events.js";ttq._i=ttq._i||{},ttq._i[e]=[],ttq._i[e]._u=r,ttq._t=ttq._t||{},ttq._t[e]=+new Date,ttq._o=ttq._o||{},ttq._o[e]=n||{};var o=d.createElement("script");o.type="text/javascript",o.async=!0,o.src=r+"?sdkid="+e+"&lib="+t;var a=d.getElementsByTagName("script")[0];a.parentNode.insertBefore(o,a)};
ttq.load('${TIKTOK_ID}');ttq.page();}(window,document,'ttq');`}
        </Script>
      )}
    </>
  );
}

export function ConsentSettingsLink() {
  return (
    <button type="button" onClick={openConsentSettings} className="text-sm text-white/75 transition-colors hover:text-white">
      Cookie preferences
    </button>
  );
}

export function ConsentBanner() {
  const consent = useConsent();
  const [forceOpen, setForceOpen] = useState(false);
  const [custom, setCustom] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);

  useEffect(() => {
    const on = () => {
      const c = readConsent();
      setAnalytics(c.analytics);
      setMarketing(c.marketing);
      setCustom(true);
      setForceOpen(true);
    };
    window.addEventListener("ng:consent-open", on);
    return () => window.removeEventListener("ng:consent-open", on);
  }, []);

  // No trackers configured: nothing to consent to, so no banner.
  if (!analyticsConfigured) {
    return forceOpen ? (
      <Panel onClose={() => setForceOpen(false)}>
        <p className="text-sm text-ink/70">This site does not currently use analytics or advertising cookies. Only essential storage (your cart and preferences) is used.</p>
        <div className="mt-4 flex justify-end">
          <Button size="md" onClick={() => setForceOpen(false)}>Close</Button>
        </div>
      </Panel>
    ) : null;
  }

  const show = forceOpen || (consent !== null && !consent.decided);
  const decide = (a: boolean, mk: boolean) => {
    const prev = readConsent();
    writeConsent({ analytics: a, marketing: mk });
    // Scripts that already loaded can't be unloaded; reload so revoked trackers stop.
    if ((prev.analytics && !a) || (prev.marketing && !mk)) window.location.reload();
    setForceOpen(false);
    setCustom(false);
  };

  return (
    <AnimatePresence>
      {show && (
        <Panel onClose={forceOpen ? () => setForceOpen(false) : undefined}>
          <p className="text-sm leading-relaxed text-ink/70">
            We use essential storage to run the store. With your permission we also use analytics and advertising cookies to understand
            what&apos;s working and measure our ads. See our{" "}
            <Link href="/privacy" className="underline underline-offset-2">privacy policy</Link>.
          </p>
          {custom && (
            <div className="mt-4 space-y-2">
              <Toggle label="Analytics" desc="Google Analytics" checked={analytics} onChange={setAnalytics} />
              <Toggle label="Marketing" desc="Meta Pixel, TikTok Pixel" checked={marketing} onChange={setMarketing} />
            </div>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {custom ? (
              <Button size="md" onClick={() => decide(analytics, marketing)}>Save choices</Button>
            ) : (
              <>
                <Button size="md" onClick={() => decide(true, true)}>Accept all</Button>
                <Button size="md" variant="ghost" onClick={() => decide(false, false)}>Reject non-essential</Button>
                <button type="button" onClick={() => setCustom(true)} className="px-3 text-sm font-medium text-ink/60 underline-offset-2 hover:underline">
                  Customize
                </button>
              </>
            )}
          </div>
        </Panel>
      )}
    </AnimatePresence>
  );
}

function Panel({ children, onClose }: { children: React.ReactNode; onClose?: () => void }) {
  return (
    <m.div
      role="dialog"
      aria-label="Cookie preferences"
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 24 }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      className="fixed inset-x-3 bottom-3 z-[60] mx-auto max-w-lg rounded-3xl bg-white p-5 shadow-[0_20px_60px_-20px_rgb(16_17_20/0.4)] ring-1 ring-ink/10 sm:left-6 sm:right-auto sm:bottom-6"
    >
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-semibold">Your privacy</h2>
        {onClose && (
          <button type="button" onClick={onClose} className="text-sm text-ink/50 hover:text-ink" aria-label="Close cookie preferences">
            ✕
          </button>
        )}
      </div>
      {children}
    </m.div>
  );
}

function Toggle({ label, desc, checked, onChange }: { label: string; desc: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between rounded-2xl bg-mist px-4 py-3">
      <span>
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-xs text-ink/50">{desc}</span>
      </span>
      <input type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="relative h-6 w-10 rounded-full bg-ink/15 transition-colors peer-checked:bg-ink peer-focus-visible:ring-2 peer-focus-visible:ring-amber-deep after:absolute after:left-1 after:top-1 after:size-4 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-4" />
    </label>
  );
}

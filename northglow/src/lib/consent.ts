"use client";

export type Consent = { analytics: boolean; marketing: boolean; decided: boolean };

const KEY = "ng-consent-v1";
export const CONSENT_EVENT = "ng:consent";

export function readConsent(): Consent {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...JSON.parse(raw), decided: true };
  } catch {}
  return { analytics: false, marketing: false, decided: false };
}

export function writeConsent(c: Omit<Consent, "decided">) {
  try {
    localStorage.setItem(KEY, JSON.stringify(c));
  } catch {}
  window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: { ...c, decided: true } }));
}

export function openConsentSettings() {
  window.dispatchEvent(new CustomEvent("ng:consent-open"));
}

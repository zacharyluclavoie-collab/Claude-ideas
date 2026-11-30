import { store } from "@/config/store";

const formatter = new Intl.NumberFormat("en-CA", {
  style: "currency",
  currency: "CAD",
  minimumFractionDigits: 2,
});

/** Formats a CAD amount as "CA$22.99". */
export function formatMoney(amount: number): string {
  // Intl renders "$22.99" for en-CA; make the currency explicit for clarity.
  const n = formatter.format(amount).replace(/^-?\$/, "");
  return `${amount < 0 ? "-" : ""}${store.currencyPrefix}${n}`;
}

/** Rounds to cents to avoid floating point drift. */
export function cents(amount: number): number {
  return Math.round(amount * 100) / 100;
}

export interface Savings {
  compareAt: number;
  amount: number;
  percent: number;
  perUnit: number;
}

/** Savings of a bundle against buying `units` single GlowBars. */
export function bundleSavings(price: number, units: number, singlePrice: number): Savings {
  const compareAt = cents(singlePrice * units);
  const amount = cents(compareAt - price);
  const percent = compareAt > 0 ? Math.round((amount / compareAt) * 100) : 0;
  return { compareAt, amount: Math.max(0, amount), percent: Math.max(0, percent), perUnit: cents(price / units) };
}

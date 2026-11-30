import "server-only";
import { shopifyHandles } from "./shopify";

/**
 * Reviews are provided by Judge.me (https://judge.me), which handles
 * moderation and verified-buyer badges. Nothing is shown until real
 * customers have submitted reviews and they have been published.
 */

export interface Review {
  id: string;
  rating: number;
  title: string;
  body: string;
  author: string;
  date: string;
  verifiedBuyer: boolean;
}

export interface ReviewSummary {
  enabled: boolean;
  reviews: Review[];
  count: number;
  average: number | null;
}

const token = process.env.JUDGEME_API_TOKEN;
const shop = process.env.JUDGEME_SHOP_DOMAIN || process.env.SHOPIFY_STORE_DOMAIN;
const BASE = "https://judge.me/api/v1";

export const reviewsEnabled = () => Boolean(token && shop);

async function judgemeProduct(): Promise<{ id: number; external_id?: number } | null> {
  const url = `${BASE}/products/-1?${new URLSearchParams({ shop_domain: shop!, api_token: token!, handle: shopifyHandles.glowbar })}`;
  const res = await fetch(url, { next: { revalidate: 3600 } });
  if (!res.ok) return null;
  const json = (await res.json()) as { product?: { id: number; external_id?: number } };
  return json.product ?? null;
}

export async function getReviews(): Promise<ReviewSummary> {
  if (!reviewsEnabled()) return { enabled: false, reviews: [], count: 0, average: null };
  try {
    const product = await judgemeProduct();
    if (!product) return { enabled: true, reviews: [], count: 0, average: null };
    const url = `${BASE}/reviews?${new URLSearchParams({
      shop_domain: shop!,
      api_token: token!,
      product_id: String(product.id),
      per_page: "50",
      page: "1",
    })}`;
    const res = await fetch(url, { next: { revalidate: 300, tags: ["reviews"] } });
    if (!res.ok) throw new Error(`Judge.me responded ${res.status}`);
    const json = (await res.json()) as {
      reviews?: {
        id: number;
        rating: number;
        title?: string;
        body?: string;
        created_at: string;
        published?: boolean;
        hidden?: boolean;
        verified?: string;
        reviewer?: { name?: string };
      }[];
    };
    const reviews: Review[] = (json.reviews ?? [])
      .filter((r) => r.published !== false && !r.hidden)
      .map((r) => ({
        id: String(r.id),
        rating: Math.max(1, Math.min(5, Math.round(r.rating))),
        title: r.title ?? "",
        body: r.body ?? "",
        author: r.reviewer?.name || "Customer",
        date: r.created_at,
        verifiedBuyer: r.verified === "buyer" || r.verified === "verified-purchase",
      }));
    const count = reviews.length;
    const average = count ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / count) * 10) / 10 : null;
    return { enabled: true, reviews, count, average };
  } catch (err) {
    console.error("[reviews] load failed:", err);
    return { enabled: true, reviews: [], count: 0, average: null };
  }
}

export async function submitReview(input: { name: string; email: string; rating: number; title: string; body: string }) {
  if (!reviewsEnabled()) throw new Error("not_configured");
  const product = await judgemeProduct();
  const res = await fetch(`${BASE}/reviews`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      shop_domain: shop,
      api_token: token,
      platform: "shopify",
      id: product?.external_id,
      name: input.name,
      email: input.email,
      rating: input.rating,
      title: input.title,
      body: input.body,
    }),
  });
  if (!res.ok) throw new Error(`Judge.me responded ${res.status}`);
}

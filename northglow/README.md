# NorthGlow GlowBar store

A headless Shopify storefront for NorthGlow GlowBar, built with Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4 and Motion.

Without any keys it runs in **preview mode**: every page, the bundle selector, the cart and the cart drawer work, but checkout is disabled and the site says so. It never shows a fake checkout. Connect Shopify (below) and checkout hands off to Shopify's hosted, secure checkout.

```bash
cd northglow
npm install
npm run dev          # http://localhost:3000
npm run build && npm start
npm run test:e2e     # with the server running; needs Playwright installed
```

## Pages

| Route | What it is |
| --- | --- |
| `/` | Homepage: hero, benefits, how it works, before/after slider, locations, bundles, trust, FAQ |
| `/products/glowbar` | Product page: gallery, bundle selector, sticky add-to-cart, details, reviews, FAQ, upsell |
| `/cart` | Full cart |
| `/checkout` | Order review, then redirect to Shopify checkout |
| `/faq`, `/contact` | Help centre and contact form |
| `/shipping`, `/returns`, `/privacy`, `/terms` | Policies |
| `/api/checkout` | Creates a Shopify cart from the local cart and returns `checkoutUrl` |
| `/api/contact` | Sends contact form email via Resend |
| `/api/reviews` | Reads and submits reviews via Judge.me |

## What needs connecting before you take orders

Copy `.env.example` to `.env.local` (or set the same variables on your host). Each service is optional for browsing; the site tells visitors honestly when one isn't connected.

1. **Shopify (required to sell).** Create a product with handle `northglow-glowbar` and one option (e.g. "Bundle") with three variants titled exactly `Single`, `Triple Pack`, `Six Pack`, priced CA$22.99 / CA$44.99 / CA$74.99. Prices, availability and the product title then come from Shopify, so you change prices in the Shopify admin, not in code. Create a Storefront API token (Headless channel or a custom app) with product and cart access, and set `SHOPIFY_STORE_DOMAIN` and `SHOPIFY_STOREFRONT_TOKEN`.
   - Inventory: each variant has its own stock in Shopify. If you want bundles to draw down one shared GlowBar stock, use Shopify's Bundles app (or similar) for the variants.
   - Product photography uploaded to Shopify appears first in the gallery, ahead of the illustrations.
2. **Hand warmer upsell.** Create a product with handle `rechargeable-hand-warmer` priced CA$26.99. It only appears while Shopify reports it available for sale. In preview mode it stays hidden unless you set `upsell.availableInPreview` in `src/config/store.ts`.
3. **Support email.** Set `NEXT_PUBLIC_SUPPORT_EMAIL`. It is shown in the footer, contact page, policies and FAQ. The default is `support@example.com`, which is a placeholder.
4. **Contact form.** Set `RESEND_API_KEY`, `CONTACT_FROM_EMAIL` (a sender on a domain verified in Resend) and `CONTACT_TO_EMAIL`. Until then the form is disabled and shows the support email.
5. **Reviews.** Install Judge.me on the Shopify store and set `JUDGEME_API_TOKEN`. Until then the product page says "No reviews yet" and offers the support email. No reviews, ratings or review counts are fabricated, and the Product structured data only includes a rating when real published reviews exist. The Judge.me request format in `src/lib/reviews.ts` should be checked against Judge.me's current API docs when you connect it.
6. **Analytics.** Set `NEXT_PUBLIC_GA_ID`, `NEXT_PUBLIC_META_PIXEL_ID` and/or `NEXT_PUBLIC_TIKTOK_PIXEL_ID`. Nothing loads until the visitor consents in the cookie banner (analytics and marketing are separate choices; "Cookie preferences" in the footer reopens it). If no IDs are set, no banner is shown because there is nothing to consent to.
   - Tracked on the storefront: product view, bundle selection, add to cart, remove from cart, upsell view, upsell add, checkout start.
   - **Purchases** happen on Shopify's checkout, so they are tracked there: paste `shopify/custom-pixel.js` into Shopify admin → Settings → Customer events, or install the official Google, Meta and TikTok Shopify apps (pick one approach to avoid double counting).
7. **Site URL.** Set `NEXT_PUBLIC_SITE_URL` for canonical URLs, the sitemap and Open Graph tags.

## Things to confirm with the business

- **Product specifications** (battery life, charge time, brightness, colour temperature, detection range, dimensions, what's in the box, warranty, etc.) live in `store.specs` in `src/config/store.ts`. They are all `null`, and a `null` spec is never shown. Fill them in only once verified with the manufacturer; a specification table then appears on the product page.
- **Policy values** in `store.policies`: delivery window (7–15 days, as briefed), processing time (1–3 business days), return window (30 days), refund timing, ship-to country (Canada), legal entity name and governing law (Ontario). The policy pages also state who pays return shipping and how partial bundle returns are refunded. These are sensible defaults, not facts about your business; review them, ideally with a lawyer.
- **Photography and video** live in `public/media` (wired up in `src/lib/media.ts`): a studio product shot, stairs, kitchen and closet/hallway scenes, and a muted looping stairs demo video (lazy-loaded). Lifestyle shots carry a small "Lifestyle imagery" caption; the before/after slider's lights-off side is a simulated, darkened copy of the kitchen photo and says so. The magnet, USB-C and sensor diagrams remain labelled illustrations. Photos uploaded to the Shopify product appear first in the gallery.
- **Free shipping over CA$50** is shown in the cart, bundle selector and policies (`store.freeShippingThreshold`). Create the matching free-shipping rate in Shopify so checkout agrees with the site.
- **Pending specs:** battery life, brightness and detection range display "Confirmed at launch" (`store.pendingSpecs`) until you fill in verified values. "3 colour temperatures" is shown because you supplied it.

## How it's built

- `src/config/store.ts`: brand copy, bundles, fallback prices, specs and policy values. `src/config/faq.ts`: FAQ content (also emitted as FAQPage structured data).
- `src/lib/catalog.ts`: loads products from Shopify (revalidated every 60s) or falls back to preview data. `src/lib/shopify.ts`: Storefront API client (server-only).
- `src/components/providers/StoreProvider.tsx`: cart state, saved to `localStorage` and kept in sync across tabs, plus the drawer, toasts and bundle selection. Cart lines store bundle IDs; prices always come from the current catalog, and the checkout API re-validates every line against Shopify before creating the checkout.
- Bundle savings are calculated against the single-unit price (Triple saves 35%, Six saves 46% at the briefed prices). The Six Pack is marked "Most popular" as the recommended option. There are no countdown timers, stock counters or other urgency messages.
- Motion: `LazyMotion` with the `domAnimation` feature set and `MotionConfig reducedMotion="user"`. The hero entrance and page transitions are pure CSS so content paints before JavaScript loads. All animation uses transform and opacity. Every looping effect stops under `prefers-reduced-motion`.

## Verified in this build

Production build passes with no TypeScript errors. The end-to-end script (`tests/e2e.cjs`) checks bundle selection, add to cart, quantity changes, bundle swapping in the cart, totals, Escape closing the drawer, cart persistence after reload, the sticky bar appearing and hiding, cart and checkout pages, checkout being disabled (and the API returning 503) in preview mode, removal to the empty state, every internal link returning 200, the FAQ accordion, the contact form's not-connected state, mobile menu navigation, and broken images. Pages were screenshotted at 390px, 820px and 1440px with no horizontal overflow and no console errors.

Lighthouse (mobile, local production server, with photos and video): homepage performance 94–95, product page 94–96, accessibility 100, best practices 100, SEO 100. Real-world scores depend on hosting; deploy on a CDN-backed host such as Vercel.

The live Shopify checkout, Judge.me, Resend and analytics integrations could not be exercised without accounts and keys; test them end to end once connected, including a real test order.

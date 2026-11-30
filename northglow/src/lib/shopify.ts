import "server-only";

/**
 * Minimal Shopify Storefront API client (server-only).
 * Docs: https://shopify.dev/docs/api/storefront
 */

const domain = process.env.SHOPIFY_STORE_DOMAIN;
const token = process.env.SHOPIFY_STOREFRONT_TOKEN;
const tokenType = process.env.SHOPIFY_TOKEN_TYPE === "private" ? "private" : "public";
const apiVersion = process.env.SHOPIFY_API_VERSION || "2025-10";

export const shopifyHandles = {
  glowbar: process.env.SHOPIFY_GLOWBAR_HANDLE || "northglow-glowbar",
  upsell: process.env.SHOPIFY_UPSELL_HANDLE || "rechargeable-hand-warmer",
};

export function isShopifyConfigured(): boolean {
  return Boolean(domain && token && !domain.includes("your-store"));
}

export class ShopifyError extends Error {}

export async function shopifyFetch<T>(
  query: string,
  variables: Record<string, unknown> = {},
  opts: { revalidate?: number | false; tags?: string[] } = {},
): Promise<T> {
  if (!isShopifyConfigured()) throw new ShopifyError("Shopify is not configured");

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (tokenType === "private") headers["Shopify-Storefront-Private-Token"] = token!;
  else headers["X-Shopify-Storefront-Access-Token"] = token!;

  const res = await fetch(`https://${domain}/api/${apiVersion}/graphql.json`, {
    method: "POST",
    headers,
    body: JSON.stringify({ query, variables }),
    ...(opts.revalidate === false
      ? { cache: "no-store" as const }
      : { next: { revalidate: opts.revalidate ?? 60, tags: opts.tags } }),
  });

  if (!res.ok) throw new ShopifyError(`Shopify responded ${res.status}`);
  const json = (await res.json()) as { data?: T; errors?: { message: string }[] };
  if (json.errors?.length) throw new ShopifyError(json.errors.map((e) => e.message).join("; "));
  if (!json.data) throw new ShopifyError("Empty Shopify response");
  return json.data;
}

// ---------------------------------------------------------------------------

export interface ShopifyVariant {
  id: string;
  title: string;
  availableForSale: boolean;
  price: { amount: string; currencyCode: string };
  selectedOptions: { name: string; value: string }[];
}

export interface ShopifyProduct {
  id: string;
  title: string;
  description: string;
  availableForSale: boolean;
  images: { nodes: { url: string; altText: string | null; width: number; height: number }[] };
  variants: { nodes: ShopifyVariant[] };
}

const PRODUCT_QUERY = /* GraphQL */ `
  query Products($glowbar: String!, $upsell: String!, $country: CountryCode!)
  @inContext(country: $country) {
    glowbar: product(handle: $glowbar) { ...P }
    upsell: product(handle: $upsell) { ...P }
  }
  fragment P on Product {
    id
    title
    description
    availableForSale
    images(first: 10) { nodes { url altText width height } }
    variants(first: 20) {
      nodes {
        id
        title
        availableForSale
        price { amount currencyCode }
        selectedOptions { name value }
      }
    }
  }
`;

export async function getShopifyProducts() {
  return shopifyFetch<{ glowbar: ShopifyProduct | null; upsell: ShopifyProduct | null }>(
    PRODUCT_QUERY,
    { glowbar: shopifyHandles.glowbar, upsell: shopifyHandles.upsell, country: "CA" },
    { revalidate: 60, tags: ["products"] },
  );
}

const CART_CREATE = /* GraphQL */ `
  mutation CartCreate($input: CartInput!, $country: CountryCode!) @inContext(country: $country) {
    cartCreate(input: $input) {
      cart { id checkoutUrl }
      userErrors { field message }
      warnings { code message }
    }
  }
`;

export async function createShopifyCheckout(lines: { merchandiseId: string; quantity: number }[]) {
  const data = await shopifyFetch<{
    cartCreate: {
      cart: { id: string; checkoutUrl: string } | null;
      userErrors: { message: string }[];
      warnings?: { message: string }[];
    };
  }>(
    CART_CREATE,
    { input: { lines, buyerIdentity: { countryCode: "CA" } }, country: "CA" },
    { revalidate: false },
  );
  const { cart, userErrors } = data.cartCreate;
  if (userErrors.length) throw new ShopifyError(userErrors.map((e) => e.message).join("; "));
  if (!cart) throw new ShopifyError("Shopify did not return a cart");
  return cart;
}

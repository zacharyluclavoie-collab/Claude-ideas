import "server-only";
import { cache } from "react";
import { store } from "@/config/store";
import type { BundleOffer, Catalog, ProductImage, UpsellOffer } from "./types";
import { getShopifyProducts, isShopifyConfigured, type ShopifyProduct } from "./shopify";

function previewCatalog(notice: string): Catalog {
  return {
    mode: "preview",
    notice,
    currency: store.currency,
    productTitle: store.productName,
    images: [],
    bundles: store.bundles.map((b) => ({
      id: b.id,
      label: b.label,
      units: b.units,
      tagline: b.tagline,
      recommended: Boolean("recommended" in b && b.recommended),
      price: b.fallbackPrice,
      merchandiseId: `preview:${b.id}`,
      available: true,
    })),
    upsell: store.upsell.availableInPreview
      ? {
          id: "upsell",
          name: store.upsell.name,
          description: store.upsell.description,
          price: store.upsell.fallbackPrice,
          merchandiseId: "preview:upsell",
          available: true,
        }
      : null,
  };
}

function toImages(p: ShopifyProduct): ProductImage[] {
  return p.images.nodes.map((i) => ({
    url: i.url,
    alt: i.altText || p.title,
    width: i.width,
    height: i.height,
  }));
}

function matchVariant(p: ShopifyProduct, title: string) {
  const t = title.toLowerCase();
  return p.variants.nodes.find(
    (v) => v.title.toLowerCase() === t || v.selectedOptions.some((o) => o.value.toLowerCase() === t),
  );
}

/**
 * Loads the catalog. Uses Shopify when configured; otherwise (or on error)
 * returns preview data with checkout disabled.
 */
export const getCatalog = cache(async (): Promise<Catalog> => {
  if (!isShopifyConfigured()) {
    return previewCatalog("Shopify is not connected yet. Checkout is disabled until it is.");
  }
  try {
    const { glowbar, upsell } = await getShopifyProducts();
    if (!glowbar) return previewCatalog("The GlowBar product was not found in Shopify.");

    const bundles: BundleOffer[] = [];
    for (const b of store.bundles) {
      const v = matchVariant(glowbar, b.shopifyVariantTitle);
      if (!v) continue;
      bundles.push({
        id: b.id,
        label: b.label,
        units: b.units,
        tagline: b.tagline,
        recommended: Boolean("recommended" in b && b.recommended),
        price: Number(v.price.amount),
        merchandiseId: v.id,
        available: v.availableForSale,
      });
    }
    if (!bundles.length) return previewCatalog("No GlowBar variants match the bundle names in store config.");

    let upsellOffer: UpsellOffer | null = null;
    const uv = upsell?.variants.nodes.find((v) => v.availableForSale);
    if (upsell && upsell.availableForSale && uv) {
      upsellOffer = {
        id: "upsell",
        name: upsell.title,
        description: upsell.description || store.upsell.description,
        price: Number(uv.price.amount),
        merchandiseId: uv.id,
        available: true,
        image: toImages(upsell)[0],
      };
    }

    return {
      mode: "shopify",
      currency: glowbar.variants.nodes[0]?.price.currencyCode || store.currency,
      productTitle: glowbar.title,
      productDescription: glowbar.description,
      images: toImages(glowbar),
      bundles,
      upsell: upsellOffer,
    };
  } catch (err) {
    console.error("[catalog] Shopify request failed:", err);
    return previewCatalog("The store could not reach Shopify. Checkout is temporarily unavailable.");
  }
});

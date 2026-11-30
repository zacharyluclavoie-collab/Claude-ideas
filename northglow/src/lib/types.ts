import type { BundleId } from "@/config/store";

export type StoreMode = "shopify" | "preview";

export interface ProductImage {
  url: string;
  alt: string;
  width: number;
  height: number;
}

export interface BundleOffer {
  id: BundleId;
  label: string;
  units: number;
  tagline: string;
  recommended: boolean;
  price: number;
  /** Shopify ProductVariant GID, or a local id in preview mode. */
  merchandiseId: string;
  available: boolean;
}

export interface UpsellOffer {
  id: "upsell";
  name: string;
  description: string;
  price: number;
  merchandiseId: string;
  available: boolean;
  image?: ProductImage;
}

export interface Catalog {
  mode: StoreMode;
  /** Human-readable reason when Shopify could not be used. */
  notice?: string;
  currency: string;
  productTitle: string;
  productDescription?: string;
  images: ProductImage[];
  bundles: BundleOffer[];
  upsell: UpsellOffer | null;
}

export type CartItemId = BundleId | "upsell";

export interface CartLine {
  id: CartItemId;
  quantity: number;
}

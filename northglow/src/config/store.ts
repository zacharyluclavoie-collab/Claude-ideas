/**
 * NorthGlow store configuration.
 *
 * This file is the single place for brand copy, fallback pricing, product
 * specifications and policy values. When Shopify is connected, prices and
 * availability come from Shopify and override the fallback values here.
 *
 * IMPORTANT: technical specifications are `null` until they are verified
 * against the actual product. A `null` spec is never shown to customers.
 */

export type BundleId = "single" | "triple" | "six";

export interface BundleConfig {
  id: BundleId;
  label: string;
  units: number;
  /** Fallback price in CAD, used only when Shopify is not connected. */
  fallbackPrice: number;
  /** Must match the Shopify variant title (option value) for this bundle. */
  shopifyVariantTitle: string;
  recommended?: boolean;
  tagline: string;
}

export const store = {
  brand: "NorthGlow",
  productName: "NorthGlow GlowBar",
  currency: "CAD",
  currencyPrefix: "CA$",
  locale: "en-CA",
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "support@example.com",

  tagline: "Light That Knows When You Need It.",
  supportingHeadline: "Transform dark spaces into beautifully illuminated spaces. Automatically.",
  seoDescription:
    "NorthGlow GlowBar is a rechargeable USB-C motion-sensor LED light bar with 3 colour temperatures and magnetic snap-off charging. No wiring, no drills. Made for stairs, closets, cabinets and hallways.",

  bundles: [
    {
      id: "single",
      label: "Single",
      units: 1,
      fallbackPrice: 22.99,
      shopifyVariantTitle: "Single",
      tagline: "Try it in one space",
    },
    {
      id: "triple",
      label: "Triple Pack",
      units: 3,
      fallbackPrice: 44.99,
      shopifyVariantTitle: "Triple Pack",
      tagline: "Closet, cabinets and hallway",
    },
    {
      id: "six",
      label: "Six Pack",
      units: 6,
      fallbackPrice: 74.99,
      shopifyVariantTitle: "Six Pack",
      recommended: true,
      tagline: "Best value for a whole staircase",
    },
  ] satisfies BundleConfig[],

  defaultBundle: "six" as BundleId,

  upsell: {
    name: "Rechargeable Hand Warmer",
    fallbackPrice: 26.99,
    description: "A pocket-sized, rechargeable warmer for cold Canadian mornings.",
    /**
     * Preview-mode availability. Keep `false` until the product is actually in
     * stock. When Shopify is connected, Shopify's availableForSale decides.
     */
    availableInPreview: false,
  },

  /**
   * Verified technical specifications. Leave as `null` until confirmed with
   * the manufacturer. Only non-null values appear on the product page.
   */
  specs: {
    batteryLife: null as string | null,
    chargeTime: null as string | null,
    brightness: null as string | null,
    colorTemperature: "3 selectable settings" as string | null,
    detectionRange: null as string | null,
    detectionAngle: null as string | null,
    autoOffDelay: null as string | null,
    dimensions: null as string | null,
    weight: null as string | null,
    waterResistance: null as string | null,
    inTheBox: null as string | null,
    warranty: null as string | null,
  },

  /** Specs shown as "Confirmed at launch" until verified (never guessed). */
  pendingSpecs: ["batteryLife", "brightness", "detectionRange"] as const,

  /** Order subtotal (CAD) for free shipping. Must match the shipping rate set in Shopify. */
  freeShippingThreshold: 50,

  /** Policy values. Review each with your business before launch. */
  policies: {
    deliveryWindow: "7–15 business days",
    processingTime: "1–3 business days",
    returnWindowDays: 30,
    refundProcessingDays: "5–10 business days",
    shipsTo: "Canada",
    legalEntity: "NorthGlow",
    jurisdiction: "the Province of Ontario and the federal laws of Canada applicable there",
    lastUpdated: "November 30, 2026",
  },
} as const;

export const specLabels: Record<keyof typeof store.specs, string> = {
  batteryLife: "Battery life",
  chargeTime: "Charge time",
  brightness: "Brightness",
  colorTemperature: "Colour temperatures",
  detectionRange: "Detection range",
  detectionAngle: "Detection angle",
  autoOffDelay: "Auto-off delay",
  dimensions: "Dimensions",
  weight: "Weight",
  waterResistance: "Water resistance",
  inTheBox: "In the box",
  warranty: "Warranty",
};

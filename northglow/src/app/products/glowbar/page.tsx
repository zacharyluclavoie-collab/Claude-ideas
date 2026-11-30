import type { Metadata } from "next";
import { getCatalog } from "@/lib/catalog";
import { getReviews } from "@/lib/reviews";
import { store } from "@/config/store";
import { ProductGallery } from "@/components/product/ProductGallery";
import { PurchasePanel, StickyAddToCart } from "@/components/product/PurchasePanel";
import { Specs } from "@/components/product/Specs";
import { BeforeAfter } from "@/components/home/BeforeAfter";
import { HowItWorks } from "@/components/home/HowItWorks";
import { VideoDemo } from "@/components/home/VideoDemo";
import { UpsellSection } from "@/components/product/UpsellSection";
import { Reviews } from "@/components/product/Reviews";
import { FaqSection } from "@/components/home/FaqSection";
import { ViewTracker } from "@/components/product/ViewTracker";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";

export const metadata: Metadata = {
  title: `${store.productName}: Rechargeable Motion-Sensor Light Bar`,
  description: store.seoDescription,
  alternates: { canonical: "/products/glowbar" },
  openGraph: { title: `${store.productName}: ${store.tagline}`, description: store.seoDescription, url: "/products/glowbar" },
};

export default async function ProductPage() {
  const [catalog, reviews] = await Promise.all([getCatalog(), getReviews()]);
  const prices = catalog.bundles.map((b) => b.price);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: catalog.productTitle,
    description: store.seoDescription,
    brand: { "@type": "Brand", name: store.brand },
    image: catalog.images.length ? catalog.images.map((i) => i.url) : [`${store.siteUrl}/media/hero-product.webp`, `${store.siteUrl}/media/stairs-night.webp`],
    offers: {
      "@type": "AggregateOffer",
      priceCurrency: "CAD",
      lowPrice: Math.min(...prices),
      highPrice: Math.max(...prices),
      offerCount: catalog.bundles.length,
      availability: catalog.bundles.some((b) => b.available) ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      url: `${store.siteUrl}/products/glowbar`,
    },
    // Ratings are only included when real, published reviews exist.
    ...(reviews.count > 0 && reviews.average !== null
      ? { aggregateRating: { "@type": "AggregateRating", ratingValue: reviews.average, reviewCount: reviews.count } }
      : {}),
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <ViewTracker />
      <section className="bg-white pb-20 pt-[calc(var(--header-h)+20px)] md:pb-28">
        <div className="container-x">
          <Breadcrumbs items={[{ href: "/", label: "Home" }, { label: store.productName }]} />
          <div className="mt-6 grid gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-16 [&>*]:min-w-0">
            <ProductGallery />
            <PurchasePanel heading="h1" />
          </div>
        </div>
      </section>
      <VideoDemo id="product-demo" />
      <Specs />
      <BeforeAfter />
      <HowItWorks />
      <UpsellSection />
      <Reviews />
      <FaqSection />
      <StickyAddToCart />
    </>
  );
}

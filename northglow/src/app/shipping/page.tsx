import type { Metadata } from "next";
import Link from "next/link";
import { PolicyLayout } from "@/components/policy/PolicyLayout";
import { store } from "@/config/store";

export const metadata: Metadata = { title: "Shipping Policy", description: "How NorthGlow ships orders, delivery estimates and tracking.", alternates: { canonical: "/shipping" } };

export default function ShippingPage() {
  const p = store.policies;
  return (
    <PolicyLayout current="/shipping" title="Shipping policy" intro="Clear, honest delivery information, so you know what to expect before you order.">
      <h2>Where we ship</h2>
      <p>We currently ship to addresses in {p.shipsTo}. The shipping options available for your address are shown at checkout.</p>

      <h2>Processing time</h2>
      <p>Orders are usually processed within {p.processingTime}. Orders placed on weekends or public holidays are processed the next business day.</p>

      <h2>Estimated delivery</h2>
      <p>
        The estimated delivery window is <strong>{p.deliveryWindow}</strong>. This is an estimate, not a guarantee: actual delivery times depend on the shipping method you
        choose, your destination, carrier volumes and weather. Remote and rural addresses may take longer.
      </p>

      <h2>Shipping costs</h2>
      <p>
        Shipping is <strong>free on orders over CA${store.freeShippingThreshold}</strong> (subtotal before taxes). For smaller orders, shipping costs are calculated and
        shown at checkout before you pay.
      </p>

      <h2>Holiday orders</h2>
      <p>
        We can’t guarantee delivery by a specific date, including Christmas and other holidays. If you’re ordering a gift, please order early and allow the full estimated
        delivery window.
      </p>

      <h2>Order tracking</h2>
      <p>
        When your order ships, we email a shipping confirmation that includes tracking details where the shipping method provides them. Tracking may take a day or two to
        update after the confirmation is sent.
      </p>

      <h2>Address accuracy</h2>
      <p>
        Please double-check your shipping address at checkout. If you notice a mistake, contact us as soon as possible. We can update the address only if the order hasn’t shipped
        yet.
      </p>

      <h2>Delayed, lost or damaged parcels</h2>
      <p>
        If your order hasn’t arrived after the estimated delivery window, or arrives damaged, contact us with your order number and we’ll work with the carrier to resolve it.
        For damaged items, photos of the packaging and product help us process your claim quickly. See our <Link href="/returns">returns policy</Link> for more.
      </p>
    </PolicyLayout>
  );
}

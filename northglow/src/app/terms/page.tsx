import type { Metadata } from "next";
import Link from "next/link";
import { PolicyLayout } from "@/components/policy/PolicyLayout";
import { store } from "@/config/store";

export const metadata: Metadata = { title: "Terms of Service", description: "Terms that apply when you use the NorthGlow website and buy our products.", alternates: { canonical: "/terms" } };

export default function TermsPage() {
  const p = store.policies;
  return (
    <PolicyLayout current="/terms" title="Terms of service" intro={`These terms apply when you use this website or buy products from ${p.legalEntity}. By placing an order, you agree to them.`}>
      <h2>Products and descriptions</h2>
      <p>
        We try to describe and display our products accurately. Some images on this site are illustrations that show how GlowBar is used; the actual product may differ in
        appearance. If a product is not as described, your remedy is to return it under our <Link href="/returns">returns policy</Link>.
      </p>

      <h2>Pricing and availability</h2>
      <p>
        Prices are shown in Canadian dollars (CAD) and may change without notice. Taxes and shipping are calculated at checkout. Products are subject to availability, and we
        may limit quantities. If an item becomes unavailable after you order, we’ll contact you and refund any amount paid for it.
      </p>

      <h2>Orders</h2>
      <p>
        An order confirmation email means we’ve received your order, not that it has been accepted. We may cancel an order, for example because of a pricing error,
        suspected fraud or stock issues, and will refund any payment in full if we do.
      </p>

      <h2>Payment</h2>
      <p>Payments are processed securely through Shopify’s checkout and its payment partners. You confirm that you’re authorized to use the payment method you provide.</p>

      <h2>Shipping and returns</h2>
      <p>
        Delivery estimates are described in our <Link href="/shipping">shipping policy</Link>, and returns in our <Link href="/returns">returns policy</Link>.
      </p>

      <h2>Safe use</h2>
      <p>
        Use GlowBar as described in its instructions and for indoor use. Charge it only with suitable USB-C charging equipment, and keep it away from water and heat sources unless the
        product instructions say otherwise.
      </p>

      <h2>Reviews and submissions</h2>
      <p>
        If you submit a review or other content, you confirm it reflects your genuine experience and grant us permission to display it on our site. We may decline or remove
        content that is unlawful, offensive or unrelated to the product.
      </p>

      <h2>Intellectual property</h2>
      <p>The NorthGlow name, logo, website design and content belong to {p.legalEntity} and may not be used without permission.</p>

      <h2>Limitation of liability</h2>
      <p>
        To the extent permitted by law, {p.legalEntity} is not liable for indirect or consequential losses arising from use of this website or our products. Nothing in these
        terms limits rights you have under applicable consumer protection laws.
      </p>

      <h2>Governing law</h2>
      <p>These terms are governed by the laws of {p.jurisdiction}.</p>

      <h2>Changes</h2>
      <p>We may update these terms from time to time. The version in effect when you place an order applies to that order.</p>
    </PolicyLayout>
  );
}

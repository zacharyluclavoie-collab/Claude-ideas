import type { Metadata } from "next";
import Link from "next/link";
import { PolicyLayout } from "@/components/policy/PolicyLayout";
import { store } from "@/config/store";

export const metadata: Metadata = { title: "Returns Policy", description: "How to return a NorthGlow order and get a refund.", alternates: { canonical: "/returns" } };

export default function ReturnsPage() {
  const p = store.policies;
  return (
    <PolicyLayout current="/returns" title="Returns policy" intro={`Not the right fit for your space? You can request a return within ${p.returnWindowDays} days of delivery.`}>
      <h2>Return window</h2>
      <p>You may request a return within {p.returnWindowDays} days of the date your order was delivered.</p>

      <h2>Eligibility</h2>
      <ul>
        <li>Items should be in their original condition, with all parts and accessories included.</li>
        <li>Please return items in their original packaging where possible.</li>
        <li>Proof of purchase (your order number) is required.</li>
      </ul>

      <h2>How to start a return</h2>
      <ul>
        <li>
          Email <a href={`mailto:${store.supportEmail}`}>{store.supportEmail}</a> or use our <Link href="/contact">contact form</Link> with your order number and the reason for
          the return.
        </li>
        <li>We’ll reply with return instructions and the return address. Please don’t send items back without contacting us first.</li>
        <li>Pack the items securely. We recommend a trackable shipping service.</li>
      </ul>

      <h2>Return shipping</h2>
      <p>
        If your item arrived damaged, defective or incorrect, we’ll cover the cost of the return. For other returns, return shipping costs are the customer’s responsibility, and
        original shipping charges are not refundable.
      </p>

      <h2>Refunds</h2>
      <p>
        Once we receive and inspect your return, we’ll email you to confirm. Approved refunds are issued to your original payment method, usually within{" "}
        {p.refundProcessingDays}. Your bank or card issuer may take additional time to post the refund.
      </p>

      <h2>Damaged or defective items</h2>
      <p>
        If something isn’t working or arrived damaged, contact us as soon as possible with your order number and a photo or short video of the issue. We’ll offer a replacement or
        refund.
      </p>

      <h2>Bundles</h2>
      <p>
        You can return a full bundle or individual GlowBars from a bundle. When returning part of a bundle, the refund is based on the per-unit price you paid for that bundle.
      </p>

      <p>This policy does not affect your rights under applicable consumer protection laws.</p>
    </PolicyLayout>
  );
}

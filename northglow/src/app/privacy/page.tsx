import type { Metadata } from "next";
import { PolicyLayout } from "@/components/policy/PolicyLayout";
import { store } from "@/config/store";

export const metadata: Metadata = { title: "Privacy Policy", description: "How NorthGlow collects, uses and protects your personal information.", alternates: { canonical: "/privacy" } };

export default function PrivacyPage() {
  const p = store.policies;
  return (
    <PolicyLayout
      current="/privacy"
      title="Privacy policy"
      intro={`This policy explains how ${p.legalEntity} collects, uses and protects your personal information when you visit our website or buy from us.`}
    >
      <h2>Information we collect</h2>
      <ul>
        <li><strong>Order information:</strong> name, email, shipping and billing address, phone number and order details, collected at checkout.</li>
        <li><strong>Payment information:</strong> processed securely by our checkout provider, Shopify, and its payment partners. We do not see or store your full card details.</li>
        <li><strong>Messages:</strong> information you send us through the contact form, email or a product review.</li>
        <li><strong>Device and usage data:</strong> with your consent, analytics and advertising tools collect information such as pages viewed, products added to cart, browser type and approximate location.</li>
        <li><strong>Essential storage:</strong> your browser stores your cart and cookie choices locally so the site works as expected.</li>
      </ul>

      <h2>How we use it</h2>
      <ul>
        <li>To process, ship and support your orders, including sending order and shipping updates.</li>
        <li>To respond to questions and handle returns.</li>
        <li>To understand how the site is used and improve it (only with your consent).</li>
        <li>To measure and improve our advertising (only with your consent).</li>
        <li>To send marketing emails, only if you have opted in. You can unsubscribe at any time.</li>
        <li>To prevent fraud and meet legal obligations.</li>
      </ul>

      <h2>Cookies and tracking</h2>
      <p>
        We only load analytics (Google Analytics) and advertising pixels (Meta Pixel, TikTok Pixel) after you consent through our cookie banner. You can change your choice at any
        time using “Cookie preferences” in the site footer.
      </p>

      <h2>Service providers</h2>
      <p>
        We share information with service providers only as needed to run our store, for example Shopify (store, checkout and payments), shipping carriers, our email provider,
        our reviews provider, and analytics and advertising platforms you have consented to. These providers may process information outside Canada, in which case it may be
        subject to the laws of those countries.
      </p>
      <p>We do not sell your personal information.</p>

      <h2>Retention</h2>
      <p>We keep personal information only as long as needed for the purposes above, including legal, tax and accounting requirements.</p>

      <h2>Your rights</h2>
      <p>
        Subject to applicable law, including Canada’s Personal Information Protection and Electronic Documents Act (PIPEDA), you may request access to or correction of your
        personal information, withdraw consent, or ask us to delete information we no longer need. Email {store.supportEmail} to make a request.
      </p>

      <h2>Security</h2>
      <p>We use reasonable safeguards to protect personal information. Checkout and payments are handled over encrypted connections by Shopify.</p>

      <h2>Children</h2>
      <p>Our store is not directed to children under 13, and we do not knowingly collect their personal information.</p>

      <h2>Changes</h2>
      <p>We may update this policy from time to time. The “last updated” date above shows when it was last changed.</p>

      <h2>Contact</h2>
      <p>For privacy questions or requests, email {store.supportEmail}.</p>
    </PolicyLayout>
  );
}

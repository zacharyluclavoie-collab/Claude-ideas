import { store } from "./store";

export interface Faq {
  q: string;
  a: string;
}

const p = store.policies;

export const faqs: Faq[] = [
  {
    q: "How does NorthGlow GlowBar work?",
    a: "GlowBar has a built-in motion sensor. When it detects movement nearby, the light switches on automatically, and it switches off again after no motion is detected for a while. There’s nothing to press as you walk into a dark space.",
  },
  {
    q: "Does it require wiring?",
    a: "No. GlowBar runs on its own rechargeable battery, so there’s no hard-wiring, no outlet and no electrician needed.",
  },
  {
    q: "How do I recharge it?",
    a: "Detach GlowBar from its magnetic mount and connect it to a USB-C cable and a USB power source. When it’s charged, place it back on the mount.",
  },
  {
    q: "How is it installed?",
    a: "Fix the magnetic mounting system in place where you want the light, then attach GlowBar to it magnetically. Because it’s magnetic, you can take it down for charging and put it back in seconds.",
  },
  {
    q: "Where can I use it?",
    a: "GlowBar is designed for indoor spaces such as stairs, closets, wardrobes, kitchen cabinets, pantries, hallways and entryways: anywhere you want light without reaching for a switch.",
  },
  {
    q: "How long does shipping take?",
    a: `Orders are usually processed within ${p.processingTime}. Estimated delivery is ${p.deliveryWindow}. Actual delivery times depend on the shipping method and your destination, and the options available for your address are shown at checkout.`,
  },
  {
    q: "Can I track my order?",
    a: "Yes. When your order ships, we email you a shipping confirmation with tracking details where your shipping method provides them. If you have trouble tracking your order, contact us and we’ll help.",
  },
  {
    q: "What is your return policy?",
    a: `You can request a return within ${p.returnWindowDays} days of delivery. Items should be returned in their original condition and packaging. Contact us to start a return; once we receive and inspect it, refunds are issued to your original payment method, usually within ${p.refundProcessingDays}. See the full returns policy for details.`,
  },
];

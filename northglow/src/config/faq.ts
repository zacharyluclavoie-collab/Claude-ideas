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
    a: "No. GlowBar runs on its own rechargeable battery, so there’s no hard-wiring, no outlet, no drilling and no electrician needed.",
  },
  {
    q: "How do I recharge it?",
    a: "Snap GlowBar off its magnetic mount and connect it to a USB-C cable and a USB power source. When it’s charged, snap it back on.",
  },
  {
    q: "What colour temperatures does it have?",
    a: "GlowBar has 3 colour temperatures, so you can choose a warmer or cooler tone for each space. Exact values are confirmed at launch.",
  },
  {
    q: "How long does the battery last?",
    a: "Battery life depends on how often the light is triggered and the setting you use. We’ll publish confirmed battery, brightness and detection-range specifications at launch rather than estimate them now.",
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
    a: `Orders are usually processed within ${p.processingTime}. Estimated delivery is ${p.deliveryWindow}. Actual delivery times depend on the shipping method and your destination. Shipping is free on orders over CA$${store.freeShippingThreshold}. We can’t guarantee delivery by a specific date, including holidays such as Christmas, so please order early.`,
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

/**
 * NorthGlow purchase tracking: Shopify Customer Events custom pixel.
 *
 * Purchases complete on Shopify's hosted checkout, so the storefront cannot
 * see them. Paste this into Shopify admin > Settings > Customer events >
 * Add custom pixel, replace the IDs, set "Customer privacy" to require
 * consent for analytics/marketing, then Connect.
 *
 * Alternative: install the official Google & YouTube, Facebook & Instagram
 * and TikTok sales-channel apps, which track purchases for you. Use one
 * approach, not both, to avoid double counting.
 */
const GA_ID = "G-XXXXXXXXXX"; // same as NEXT_PUBLIC_GA_ID
const META_PIXEL_ID = ""; // same as NEXT_PUBLIC_META_PIXEL_ID
const TIKTOK_PIXEL_ID = ""; // same as NEXT_PUBLIC_TIKTOK_PIXEL_ID

function load(src) {
  const s = document.createElement("script");
  s.async = true;
  s.src = src;
  document.head.appendChild(s);
}

if (GA_ID && !GA_ID.includes("XXXX")) {
  load(`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`);
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  window.gtag("js", new Date());
  window.gtag("config", GA_ID, { send_page_view: false });
}
if (META_PIXEL_ID) {
  !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version="2.0";n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,"script","https://connect.facebook.net/en_US/fbevents.js");
  window.fbq("init", META_PIXEL_ID);
}
if (TIKTOK_PIXEL_ID) {
  !function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie"],ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.load=function(e,n){var r="https://analytics.tiktok.com/i18n/pixel/events.js";ttq._i=ttq._i||{},ttq._i[e]=[],ttq._i[e]._u=r,ttq._t=ttq._t||{},ttq._t[e]=+new Date,ttq._o=ttq._o||{},ttq._o[e]=n||{};var o=d.createElement("script");o.type="text/javascript",o.async=!0,o.src=r+"?sdkid="+e+"&lib="+t;var a=d.getElementsByTagName("script")[0];a.parentNode.insertBefore(o,a)};ttq.load(TIKTOK_PIXEL_ID);}(window,document,"ttq");
}

analytics.subscribe("checkout_completed", (event) => {
  const c = event.data.checkout;
  const value = Number(c.totalPrice?.amount || 0);
  const currency = c.currencyCode || "CAD";
  const items = (c.lineItems || []).map((l) => ({
    item_id: l.variant?.id,
    item_name: l.title,
    item_variant: l.variant?.title,
    price: Number(l.variant?.price?.amount || 0),
    quantity: l.quantity,
  }));
  const orderId = c.order?.id || c.token;

  window.gtag?.("event", "purchase", { transaction_id: orderId, value, currency, tax: Number(c.totalTax?.amount || 0), shipping: Number(c.shippingLine?.price?.amount || 0), items });
  window.fbq?.("track", "Purchase", { value, currency, content_ids: items.map((i) => i.item_id), content_type: "product" }, { eventID: orderId });
  window.ttq?.track("CompletePayment", { value, currency, contents: items.map((i) => ({ content_id: i.item_id, quantity: i.quantity, price: i.price })) });
});

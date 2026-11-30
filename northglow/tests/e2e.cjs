// End-to-end smoke test (preview mode). Start the app first: npm run build && npm start
// Then: npm run test:e2e   (uses the Playwright package installed on your machine)
const { chromium } = require('playwright');
const assert = (c, m) => { if (!c) { console.log('FAIL:', m); process.exitCode = 1; } else console.log('ok:', m); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  const errs = [];
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  p.on('pageerror', e => errs.push(e.message));
  const B = process.env.BASE_URL || 'http://localhost:3000';
  await p.goto(B + '/products/glowbar', { waitUntil: 'networkidle' });
  // default six pack selected
  assert(await p.locator('input[value="six"]').first().isChecked(), 'six pack selected by default');
  await p.locator('label:has(input[value="triple"])').first().click();
  assert(await p.locator('input[value="triple"]').first().isChecked(), 'select triple');
  await p.waitForTimeout(500);
  const btnTxt = await p.locator('button:has-text("Triple Pack, 3 GlowBars")').first().innerText();
  assert(/44\.99/.test(btnTxt), 'ATC shows triple price: ' + btnTxt.replace(/\n/g,' '));
  await p.locator('button:has-text("Triple Pack, 3 GlowBars")').first().click();
  await p.waitForSelector('[role="dialog"][aria-label="Shopping cart"]');
  assert(true, 'drawer opened');
  await p.waitForTimeout(700);
  const drawer = p.locator('[role="dialog"][aria-label="Shopping cart"]');
  let t = await drawer.innerText();
  assert(t.includes('CA$44.99'), 'drawer shows line total 44.99');
  assert(t.includes('−CA$23.98'), 'bundle savings 23.98 shown');
  await drawer.locator('button[aria-label="Increase quantity"]').click();
  await p.waitForTimeout(600);
  t = await drawer.innerText();
  assert(t.includes('CA$89.98'), 'qty 2 → 89.98');
  // swap bundle to six
  await drawer.locator('select').selectOption('six');
  await p.waitForTimeout(600);
  t = await drawer.innerText();
  assert(t.includes('CA$149.98'), 'swap to six x2 → 149.98');
  // escape closes
  await p.keyboard.press('Escape');
  await p.waitForTimeout(800);
  assert(await drawer.count() === 0, 'Escape closes drawer');
  // persistence
  await p.reload({ waitUntil: 'networkidle' });
  await p.waitForTimeout(500);
  const badge = await p.locator('header button[aria-label^="Open cart"]').getAttribute('aria-label');
  assert(badge.includes('2 items'), 'cart persisted after reload: ' + badge);
  // sticky ATC appears after scrolling past purchase panel
  await p.evaluate(() => window.scrollTo(0, 2200));
  await p.waitForTimeout(900);
  assert(await p.locator('[aria-label="Quick add to cart"]').count() === 1, 'sticky ATC visible after scroll');
  
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.waitForTimeout(900);
  assert(await p.locator('[aria-label="Quick add to cart"]').count() === 0, 'sticky ATC hidden at top');
  // cart page
  await p.goto(B + '/cart', { waitUntil: 'networkidle' }); await p.waitForTimeout(500);
  t = await p.locator('main').innerText();
  assert(t.includes('CA$149.98'), 'cart page subtotal');
  // checkout
  await p.goto(B + '/checkout', { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
  const cb = p.locator('button:has-text("Checkout not yet available")');
  assert(await cb.count() === 1 && await cb.isDisabled(), 'checkout disabled in preview mode (no fake checkout)');
  
  const api = await p.evaluate(async () => (await fetch('/api/checkout', { method: 'POST', body: JSON.stringify({ lines: [{ id: 'six', quantity: 1 }] }) })).status);
  assert(api === 503, 'checkout API returns 503 when not connected');
  // remove all
  await p.goto(B + '/cart', { waitUntil: 'networkidle' }); await p.waitForTimeout(500);
  await p.locator('main button:has-text("Remove")').first().click();
  await p.waitForTimeout(800);
  assert((await p.locator('main').innerText()).includes('Your cart is empty'), 'remove → empty cart state');
  // links
  const hrefs = new Set();
  for (const path of ['/', '/products/glowbar', '/faq']) {
    await p.goto(B + path, { waitUntil: 'networkidle' });
    for (const h of await p.$$eval('a[href^="/"]', as => as.map(a => a.getAttribute('href')))) hrefs.add(h.split('#')[0] || '/');
  }
  for (const h of hrefs) { const r = await p.request.get(B + h); assert(r.status() === 200, `link ${h} → ${r.status()}`); }
  // FAQ accordion
  await p.goto(B + '/faq', { waitUntil: 'networkidle' });
  const q = p.locator('button[aria-expanded]:has-text("How do I recharge it?")');
  await q.click(); await p.waitForTimeout(600);
  assert(await q.getAttribute('aria-expanded') === 'true', 'accordion opens');
  // contact form disabled with message
  await p.goto(B + '/contact', { waitUntil: 'networkidle' });
  assert((await p.locator('main').innerText()).includes('isn’t connected to email yet'), 'contact form states not connected');
  // mobile menu
  await p.goto(B + '/', { waitUntil: 'networkidle' });
  await p.click('button[aria-label="Open menu"]'); await p.waitForTimeout(500);
  await p.click('#mobile-menu a:has-text("FAQ")'); await p.waitForURL('**/faq');
  assert(true, 'mobile menu navigates');
  // broken images
  const broken = await p.$$eval('img', imgs => imgs.filter(i => !i.complete || i.naturalWidth === 0).length);
  assert(broken === 0, 'no broken images');
  console.log('console errors:', errs);
  await b.close();
})();

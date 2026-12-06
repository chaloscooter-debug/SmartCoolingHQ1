// Creates a Stripe Checkout session for the cart. Runs inside the Cloudflare Worker (worker.js).
// Prices come from catalog.json on the server, never from the browser.
// Needs one secret in the Cloudflare Worker settings: STRIPE_SECRET_KEY
import CATALOG from './catalog.json' with { type: 'json' };

const CONFIG = {
  currency: 'eur',
  freeDeliveryOverCents: 29900,   // matches "Free delivery on orders over €299" on the site
  deliveryFeeBelowCents: null,    // set a number (in cents) to accept smaller orders with a delivery charge
  maxQtyPerLine: 20,
  // Countries Stripe will accept as a delivery address. Edit to match your Delivery page.
  countries: ['AT','BE','BG','HR','CY','CZ','DK','EE','FI','FR','DE','GR','HU','IE','IT','LV','LT','LU','MT','NL','PL','PT','RO','SK','SI','ES','SE','GB','CH','NO']
};

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

// Server-side analytics: an anonymous event line in the Worker log, plus an optional Plausible event
// when the PLAUSIBLE_DOMAIN variable is set. No names, emails or addresses are sent.
async function serverEvent(request, env, name, props) {
  console.log(JSON.stringify(Object.assign({ type: 'analytics', name: name }, props)));
  const domain = env.PLAUSIBLE_DOMAIN;
  if (!domain) return;
  try {
    await fetch('https://plausible.io/api/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': request.headers.get('user-agent') || 'smartcoolinghq-checkout', 'X-Forwarded-For': request.headers.get('cf-connecting-ip') || '' },
      body: JSON.stringify({ name: name, url: 'https://' + domain + '/checkout/', domain: domain, props: props })
    });
  } catch (e) { console.error('analytics event failed', e && e.message); }
}

export async function createCheckout(request, env) {
  if (request.method !== 'POST') return json(405, { error: 'method_not_allowed' });
  const key = env.STRIPE_SECRET_KEY;
  if (!key) return json(503, { error: 'not_configured' });

  let data;
  try { data = JSON.parse((await request.text()) || '{}'); } catch (e) { return json(400, { error: 'bad_request' }); }
  const items = Array.isArray(data.items) ? data.items : [];
  if (!items.length || items.length > 50) return json(400, { error: 'bad_request', message: 'Your cart is empty.' });

  const lines = []; let total = 0; const seen = new Set();
  for (const it of items) {
    const prod = it && typeof it.k === 'string' && Object.prototype.hasOwnProperty.call(CATALOG, it.k) ? CATALOG[it.k] : null;
    const q = it ? Number(it.q) : 0;
    if (!prod || !Number.isInteger(q) || q < 1 || q > CONFIG.maxQtyPerLine || seen.has(it.k))
      return json(400, { error: 'bad_item', message: 'An item in your cart is no longer available. Please review your cart.' });
    seen.add(it.k); lines.push({ name: prod.name, cents: prod.cents, q }); total += prod.cents * q;
  }
  const below = total < CONFIG.freeDeliveryOverCents;
  if (below && CONFIG.deliveryFeeBelowCents === null)
    return json(422, { error: 'below_minimum', message: 'Card checkout is available for orders of €' + (CONFIG.freeDeliveryOverCents / 100) + ' or more. Please send this order by WhatsApp or email.' });

  const ref = String(data.ref || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 30);
  const origin = new URL(request.url).origin;
  const p = new URLSearchParams();
  p.append('mode', 'payment');
  p.append('success_url', origin + '/order-confirmed/?ref=' + encodeURIComponent(ref) + '&session_id={CHECKOUT_SESSION_ID}');
  p.append('cancel_url', origin + '/checkout/');
  p.append('client_reference_id', ref);
  p.append('metadata[order_ref]', ref);
  p.append('payment_intent_data[description]', 'SmartCoolingHQ order ' + ref);
  p.append('phone_number_collection[enabled]', 'true');
  p.append('billing_address_collection', 'required');
  CONFIG.countries.forEach((c, i) => p.append('shipping_address_collection[allowed_countries][' + i + ']', c));
  lines.forEach((l, i) => {
    p.append('line_items[' + i + '][quantity]', String(l.q));
    p.append('line_items[' + i + '][price_data][currency]', CONFIG.currency);
    p.append('line_items[' + i + '][price_data][unit_amount]', String(l.cents));
    p.append('line_items[' + i + '][price_data][product_data][name]', l.name);
  });
  p.append('shipping_options[0][shipping_rate_data][type]', 'fixed_amount');
  p.append('shipping_options[0][shipping_rate_data][display_name]', below ? 'Delivery' : 'Free delivery');
  p.append('shipping_options[0][shipping_rate_data][fixed_amount][amount]', String(below ? CONFIG.deliveryFeeBelowCents : 0));
  p.append('shipping_options[0][shipping_rate_data][fixed_amount][currency]', CONFIG.currency);

  try {
    const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: p.toString()
    });
    const out = await res.json();
    if (!res.ok || !out.url) { console.error('Stripe error', res.status, out && out.error && out.error.message); return json(502, { error: 'payment_provider_error' }); }
    await serverEvent(request, env, 'Checkout started (server)', { ref: ref, items: lines.reduce((n, l) => n + l.q, 0), value_eur: Math.round(total / 100) });
    return json(200, { url: out.url });
  } catch (e) {
    console.error('Stripe request failed', e && e.message);
    return json(502, { error: 'payment_provider_unreachable' });
  }
}

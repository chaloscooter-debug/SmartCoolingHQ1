// Emails SmartCoolingHQ when a customer asks to pay by bank transfer or PayPal.
// The customer gets the account details from you by email, so they never appear on the website.
// Needs a "send_email" binding called ORDER_EMAIL in wrangler.jsonc, and Email Routing switched on
// for smartcoolinghq.com in Cloudflare, with smartcoolinghq@gmail.com verified as a destination address.
import CATALOG from './catalog.json' with { type: 'json' };

const METHODS = { bank: 'Bank transfer', paypal: 'PayPal' };
const DEFAULT_SENDER = 'orders@smartcoolinghq.com';   // any address on your domain; set SENDER_EMAIL to change it

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const clean = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
const esc = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const euro = cents => '€' + (cents / 100).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export async function paymentRequest(request, env) {
  if (request.method !== 'POST') return json(405, { error: 'method_not_allowed' });
  if (!env.ORDER_EMAIL) return json(503, { error: 'not_configured' });

  let data;
  try { data = JSON.parse((await request.text()) || '{}'); } catch (e) { return json(400, { error: 'bad_request' }); }
  if (data.website) return json(200, { ok: true });   // hidden field that only bots fill in

  const method = Object.prototype.hasOwnProperty.call(METHODS, data.method) ? data.method : null;
  const name = clean(data.name, 100), email = clean(data.email, 200), phone = clean(data.phone, 40), note = clean(data.note, 500);
  if (!method) return json(400, { error: 'bad_method', message: 'Please choose bank transfer or PayPal.' });
  if (name.length < 2) return json(400, { error: 'bad_name', message: 'Please enter your name.' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return json(400, { error: 'bad_email', message: 'Please enter a valid email address.' });

  const items = Array.isArray(data.items) ? data.items : [];
  if (!items.length || items.length > 50) return json(400, { error: 'bad_request', message: 'Your cart is empty.' });
  const lines = []; let total = 0; const seen = new Set();
  for (const it of items) {
    const prod = it && typeof it.k === 'string' && Object.prototype.hasOwnProperty.call(CATALOG, it.k) ? CATALOG[it.k] : null;
    const q = it ? Number(it.q) : 0;
    if (!prod || !Number.isInteger(q) || q < 1 || q > 20 || seen.has(it.k))
      return json(400, { error: 'bad_item', message: 'An item in your cart is no longer available. Please review your cart.' });
    seen.add(it.k); lines.push({ name: prod.name, cents: prod.cents, q }); total += prod.cents * q;
  }
  const ref = clean(data.ref, 30).replace(/[^A-Za-z0-9-]/g, '') || 'no number';
  const label = METHODS[method];

  const text = [
    'A customer wants to pay by ' + label + '. Reply to this email with your ' + (method === 'bank' ? 'bank details (IBAN and BIC)' : 'PayPal address') + '.',
    '',
    'Order number: ' + ref,
    'Payment method: ' + label,
    '',
    'Customer: ' + name,
    'Email: ' + email,
    'Phone: ' + (phone || 'not given'),
    'Note: ' + (note || 'none'),
    '',
    'Items:',
    ...lines.map(l => '- ' + l.q + ' x ' + l.name + ' (' + euro(l.cents) + ' each)'),
    'Total: ' + euro(total) + (total < 29900 ? ' (delivery to be quoted; under the €299 free-delivery threshold)' : ' (free delivery)'),
    '',
    'Prices are checked against the website price list, not taken from the browser.'
  ].join('\n');
  const html = '<p>A customer wants to pay by <b>' + label + '</b>. Reply to this email with your '
    + (method === 'bank' ? 'bank details (IBAN and BIC)' : 'PayPal address') + '.</p>'
    + '<table cellpadding="4" style="border-collapse:collapse">'
    + [['Order number', ref], ['Payment method', label], ['Customer', name], ['Email', email], ['Phone', phone || 'not given'], ['Note', note || 'none']]
        .map(([k, v]) => '<tr><td style="color:#555">' + k + '</td><td><b>' + esc(v) + '</b></td></tr>').join('')
    + '</table><p><b>Items</b></p><ul>'
    + lines.map(l => '<li>' + l.q + ' &times; ' + esc(l.name) + ' (' + euro(l.cents) + ' each)</li>').join('')
    + '</ul><p><b>Total: ' + euro(total) + '</b>' + (total < 29900 ? ' (delivery to be quoted)' : ' (free delivery)') + '</p>';

  try {
    await env.ORDER_EMAIL.send({
      from: { email: env.SENDER_EMAIL || DEFAULT_SENDER, name: 'SmartCoolingHQ website' },
      to: env.ORDER_NOTIFY_EMAIL || 'smartcoolinghq@gmail.com',
      replyTo: { email: email, name: name },
      subject: label + ' requested: order ' + ref + ' (' + euro(total) + ')',
      text: text,
      html: html
    });
  } catch (e) {
    console.error('payment request email failed', e && (e.code || ''), e && e.message);
    return json(502, { error: 'email_failed' });
  }
  console.log(JSON.stringify({ type: 'analytics', name: 'Payment details requested', method: method, ref: ref, items: lines.reduce((n, l) => n + l.q, 0), value_eur: Math.round(total / 100) }));
  return json(200, { ok: true });
}

// Cloudflare Worker for SmartCoolingHQ.
// Pages, images, CSS and JS are served straight from the files in this folder (see wrangler.jsonc).
// Dynamic routes: the Stripe card checkout, and the bank transfer / PayPal request that emails the shop.
import { createCheckout } from './api/checkout.js';
import { paymentRequest } from './api/payment-request.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/checkout') return createCheckout(request, env);
    if (url.pathname === '/api/payment-request') return paymentRequest(request, env);
    return env.ASSETS.fetch(request);
  }
};

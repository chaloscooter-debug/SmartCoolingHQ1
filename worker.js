// Cloudflare Worker for SmartCoolingHQ.
// Pages, images, CSS and JS are served straight from the files in this folder (see wrangler.jsonc).
// The only dynamic route is the Stripe checkout at /api/checkout.
import { createCheckout } from './api/checkout.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/checkout') return createCheckout(request, env);
    return env.ASSETS.fetch(request);
  }
};

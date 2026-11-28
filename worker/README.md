# ghf-checkout (Cloudflare Worker)

Creates Stripe Checkout Sessions from the site's `/catalog.json` and `/shipping.json`. The browser sends only `{ items: [{ slug, qty }], fulfillment }`; every name, price and shipping amount is rebuilt here.

## Secrets

```
cd worker
npx wrangler secret put STRIPE_SECRET_KEY
npx wrangler secret put STRIPE_WEBHOOK_SECRET
npx wrangler secret put TURNSTILE_SECRET
```

`TURNSTILE_SECRET` is required before a production deploy: the special-order form only checks Turnstile when it is set, so leaving it out disables spam protection. Deploy it together with `turnstileSiteKey` in `src/data/site.json`: once the secret is set the Worker rejects any request without a valid token, and the form only sends a token when the site key is set, so setting only the secret blocks every special-order request.

Plain variables (`SITE_ORIGIN`, `PICKUP_POSTAL_CODE`, `ORDER_EMAIL_FROM`, `ORDER_EMAIL_TO`) live in `wrangler.toml`.

## Commands

- Tests (from the repo root): `npx vitest run worker`
- Bundle check: `cd worker && npx wrangler deploy --dry-run`
- Deploy: `cd worker && npx wrangler deploy`

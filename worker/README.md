# ghf-checkout (Cloudflare Worker)

Creates Stripe Checkout Sessions from the site's `/catalog.json` and `/shipping.json`. The browser sends only `{ items: [{ slug, qty }], fulfillment }`; every name, price and shipping amount is rebuilt here.

## Secrets

```
cd worker
npx wrangler secret put STRIPE_SECRET_KEY
npx wrangler secret put STRIPE_WEBHOOK_SECRET
npx wrangler secret put TURNSTILE_SECRET
npx wrangler secret put ORDER_EMAIL_TO
```

`ORDER_EMAIL_TO` is required: the address that receives order and special-order emails. It is a secret so the address is not in the public repo; it must be a verified Email Routing destination. The `send_email` binding has no fixed `destination_address`, so it can send to any verified destination.

`TURNSTILE_SECRET` is required before a production deploy: the special-order form only checks Turnstile when it is set, so leaving it out disables spam protection. Deploy it together with `turnstileSiteKey` in `src/data/site.json`: once the secret is set the Worker rejects any request without a valid token, and the form only sends a token when the site key is set, so setting only the secret blocks every special-order request.

Plain variables (`SITE_ORIGIN`, `PICKUP_POSTAL_CODE`, `ORDER_EMAIL_FROM`) live in `wrangler.toml`.

## Commands

- Tests (from the repo root): `npx vitest run worker`
- Bundle check: `cd worker && npx wrangler deploy --dry-run`
- Deploy: `cd worker && npx wrangler deploy`

## Staging

- Site: https://ghf-staging.pages.dev (Pages project `ghf-staging`, branch `staging`; built with `workerUrl` pointed at the staging Worker, not committed).
- Worker: https://ghf-checkout-staging.jonyoder.workers.dev (`npx wrangler deploy --env staging`; no custom domain).
- Stripe sandbox webhook: `<worker>/stripe-webhook`, `checkout.session.completed`.

## Verified (sandbox), 2026-11-28 (partial)

Done:
- Stripe sandbox Tax is active: Eggleston, VA head office and an active Virginia registration.
- Worker deployed to staging; `STRIPE_WEBHOOK_SECRET` set; CORS preflight allows the staging site origin; `/checkout` rejects an unknown slug with 400.

Not yet done (blocked):
- Test purchases (2 bars shipped, 7 bars shipped, pickup): need `STRIPE_SECRET_KEY` on the staging Worker. The Stripe CLI profile `green-hollows` holds no extractable key, so a sandbox secret key from the dashboard is needed.
- Order and special-order emails: sending fails (`special-order email failed`) because `erin@greenhollowsfarm.com` is not a verified Email Routing destination on the account.

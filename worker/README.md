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

Plain variables (`SITE_ORIGIN`, `ORDER_EMAIL_FROM`) live in `wrangler.toml`.

## Commands

- Tests (from the repo root): `npx vitest run worker`
- Bundle check: `cd worker && npx wrangler deploy --dry-run`
- Deploy: `cd worker && npx wrangler deploy`

## Production launch

In order:

1. Merge `redesign` to `main` and wait for the GitHub Pages deploy.
2. Confirm `https://greenhollowsfarm.com/catalog.json` is served (only possible once DNS points at GitHub Pages). The Worker fetches the catalog from `SITE_ORIGIN` on every checkout, so checkout cannot work until this returns 200.
3. `cd worker && npx wrangler deploy` (production; this creates `checkout.greenhollowsfarm.com`).
4. Secrets (`npx wrangler secret put <NAME>`):
   - `STRIPE_SECRET_KEY`: the live key. Stripe Tax must be enabled in live mode with the Virginia registration.
   - `ORDER_EMAIL_TO`: a verified Email Routing destination.
   - `TURNSTILE_SECRET`: set together with `turnstileSiteKey` in `src/data/site.json` (see above).
5. Create the live webhook at `https://checkout.greenhollowsfarm.com/stripe-webhook` for `checkout.session.completed`, and pipe its signing secret into `STRIPE_WEBHOOK_SECRET`.
6. Make one live 1-bar pickup purchase, confirm the order email arrives, then refund it in Stripe.

## Staging

- Site: https://ghf-staging.pages.dev (Pages project `ghf-staging`, branch `staging`; built with `workerUrl` pointed at the staging Worker, not committed).
- Worker: the staging workers.dev URL that `npx wrangler deploy --env staging` prints (no custom domain).
- Stripe sandbox webhook: `<staging worker>/stripe-webhook`, `checkout.session.completed`.

## Verified (sandbox), 2026-11-28

Driven through https://ghf-staging.pages.dev in headless Chrome with card 4242 4242 4242 4242 against the Stripe sandbox. Prices are tax-inclusive: Stripe carves tax out of the total, so the total never changes.

| Purchase | Drawer total | Stripe total | Tax (carved out) | Shipping |
| --- | --- | --- | --- | --- |
| 2 bars, ship to Blacksburg VA | $22.00 | $22.00 | $0.81 | $6.00 |
| 7 bars (6 + 1), ship to Blacksburg VA | $71.00 | $71.00 | $2.82 | $15.00 (medium + small) |
| 2 bars, pickup | $16.00 | $16.00 | $0.81 | Free; no address asked |

- All three sessions completed and paid; Stripe tax is computed at the Virginia rate (about 5.3%).
- Webhook: `checkout.session.completed` delivers with a 200 and no error logged by the Worker (replayed once under `wrangler tail`). The order email goes to the `ORDER_EMAIL_TO` secret, a verified Email Routing destination. Arrival in the inbox was not checked from here; Erin or Jon should confirm the three order emails and the special-order email arrived.
- Special-order form on the staging site: 200, "Thanks. Erin will email you within a few days." Turnstile is unset on staging.
- Stripe asks for a phone number at checkout (Worker setting), and Link may offer saved details for a repeat email.

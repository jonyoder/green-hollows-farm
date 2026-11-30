# ghf-checkout (Cloudflare Worker)

The checkout server for greenhollowsfarm.com, live at `https://checkout.greenhollowsfarm.com`. The site itself is static pages on GitHub Pages and cannot keep secrets, so this small program runs on Cloudflare's servers and does the three things that need them:

- `POST /checkout`: builds a Stripe Checkout Session from the site's `/catalog.json` and `/shipping.json`. The browser sends only `{ items: [{ slug, qty }], fulfillment }`; every name, price and shipping amount is rebuilt here, so a visitor cannot change a price.
- `POST /stripe-webhook`: Stripe calls this when an order is paid; it emails Erin the full order.
- `POST /special-order`: the contact form for special orders; it emails Erin the request.

In the Cloudflare dashboard it is **Workers & Pages → ghf-checkout** (logs, settings, secrets).

## Wrangler and the Cloudflare account

Wrangler is Cloudflare's command-line tool for Workers. It runs through `npx` (no separate install) from the `worker/` folder.

- The Worker, the domain and Email Routing all live in Jon's Cloudflare account, the one that owns `greenhollowsfarm.com`. Jon has more than one Cloudflare account: on any machine, run `npx wrangler whoami` before a `deploy` or `secret put`, and `npx wrangler login` if it shows the wrong account.
- `npx wrangler deploy` uploads `worker/` and replaces the running production version. `--env staging` targets the staging copy instead.
- `npx wrangler tail` streams the live logs (useful while testing a purchase).
- Never run `wrangler pages ...` commands from inside `worker/`: Wrangler picks up this folder's config and can deploy the Worker by accident. Run Pages commands from the repo root.

## Secrets

Secrets are encrypted and stored by Cloudflare, attached to the Worker. They are never in this repository (it is public).

```
cd worker
npx wrangler secret list               # names only; values can never be read back
npx wrangler secret put STRIPE_SECRET_KEY
```

A secret takes effect as soon as it is put; no redeploy is needed. Cloudflare cannot show a secret's value, so the real copy lives at its source:

| Secret | What it is | Where the value comes from |
| --- | --- | --- |
| `STRIPE_SECRET_KEY` | Live **restricted** key (`rk_live_...`) named `ghf-checkout`, with exactly two permissions: Customers: Write, Checkout Sessions: Write | Stripe → Developers → API keys |
| `STRIPE_WEBHOOK_SECRET` | Signing secret (`whsec_...`) of the live webhook to `https://checkout.greenhollowsfarm.com/stripe-webhook`, event `checkout.session.completed`, payload style **Snapshot** (the code needs the full session; Thin breaks order emails) | Stripe → Developers → Webhooks → that endpoint → Signing secret |
| `ORDER_EMAIL_TO` | Where order and special-order emails go. A secret so the address is not in the public repo. Must be a verified Email Routing destination. | Jon and Erin |
| `TURNSTILE_SECRET` | Spam check for the special-order form (see Turnstile below) | Cloudflare → Turnstile → the `greenhollowsfarm.com` widget |

Plain, non-secret settings (`SITE_ORIGIN`, `ORDER_EMAIL_FROM`) live in `wrangler.toml`.

**Rotating a secret** (for example, a key was pasted somewhere it should not be): create the replacement at its source, `npx wrangler secret put <NAME>` with the new value, then delete or roll the old one at its source. For the Stripe key, create a new restricted key with the same two permissions, put it, then delete the old key. For the webhook, use **Roll secret** on the endpoint, then put the new `whsec_...`.

You can also view and edit secrets in the dashboard: Workers & Pages → ghf-checkout → Settings → Variables and Secrets.

## Turnstile (spam protection for special orders)

Turnstile is Cloudflare's free, mostly invisible CAPTCHA. It has two halves that must be set together:

- The **site key** (public) goes in `turnstileSiteKey` in `src/data/site.json`, so the form sends a token.
- The **secret** goes in the `TURNSTILE_SECRET` Worker secret, so the Worker checks the token.

Order matters. With the secret set, the Worker rejects any special-order request without a valid token, so set the site key and deploy the site first (the Worker ignores the token while the secret is unset), then put the secret. To turn it off, delete the secret first (`npx wrangler secret delete TURNSTILE_SECRET`), then clear the site key.

## Commands

- Tests (from the repo root): `npx vitest run worker`
- Bundle check: `cd worker && npx wrangler deploy --dry-run`
- Deploy: `cd worker && npx wrangler deploy`

## Staging

- Site: https://ghf-staging.pages.dev (Pages project `ghf-staging`, deployed from the repo root with `npx wrangler pages deploy dist --project-name ghf-staging --branch staging`; built with `workerUrl` in `src/data/site.json` temporarily pointed at the staging Worker, not committed).
- Worker: `npx wrangler deploy --env staging` (no custom domain; it prints its workers.dev URL). Its secrets are separate: `npx wrangler secret put <NAME> --env staging`, with Stripe **sandbox** values.
- Stripe sandbox webhook: `<staging worker>/stripe-webhook`, `checkout.session.completed`.
- As of 2026-11-29 the staging site was last built against the production Worker (for the live test purchase), so its checkout is refused until it is rebuilt with the staging Worker URL.

## Launch record

Launched 2026-11-29. Order of operations, for reference:

1. Site merged to `main`; GitHub Pages serves `greenhollowsfarm.com` with HTTPS enforced.
2. Worker deployed to `checkout.greenhollowsfarm.com`; secrets put; live webhook created (Snapshot).
3. One live $8 pickup purchase, made through the staging site with the production Worker briefly pointed at it: checkout created, webhook 200, order email arrived (landed in Gmail spam the first time; fixed with a Gmail filter and a `_dmarc` record, `v=DMARC1; p=none;`). Refunded.
4. DNS: apex A/AAAA records to GitHub Pages and `www` CNAME to `jonyoder.github.io`, all DNS only (grey cloud).

Before real orders, in Stripe (live): enter the Virginia sales tax registration under Settings → Tax, and clear the EIN verification warning.

### Sandbox verification, 2026-11-28 (shipping prices were the old estimates)

Prices are tax-inclusive: Stripe carves tax out of the total, so the total never changes.

| Purchase | Drawer total | Stripe total | Tax (carved out) | Shipping |
| --- | --- | --- | --- | --- |
| 2 bars, ship to Blacksburg VA | $22.00 | $22.00 | $0.81 | $6.00 |
| 7 bars (6 + 1), ship to Blacksburg VA | $71.00 | $71.00 | $2.82 | $15.00 (medium + small) |
| 2 bars, pickup | $16.00 | $16.00 | $0.81 | Free; no address asked |

Stripe asks for a phone number at checkout (Worker setting), and Link may offer saved details for a repeat email.

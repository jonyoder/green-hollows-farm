# Green Hollows Farm

Small-batch handmade soap from Eggleston, Virginia, near Blacksburg. Live at <https://greenhollowsfarm.com>.

## Stack

- [Astro](https://astro.build) static site generator (v6)
- Markdown content collections for soap entries
- Stripe Checkout through a Cloudflare Worker in `worker/` (see `worker/README.md`)
- [GitHub Pages](https://pages.github.com) for hosting, deployed via GitHub Actions
- Cloudflare for DNS

## Local development

```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # produces ./dist/
```

## Running the shop

Day-to-day changes (adding or hiding a soap, prices, shipping, stockists) are described in [AGENTS.md](AGENTS.md), which is written for the AI assistant Erin uses. Read it first. Tests, build and checks:

```bash
npm test && npm run build && npm run check
```

Soap files live in `src/content/soaps/` and photos are added with `node scripts/import-photo.mjs`; the exact file format is in AGENTS.md and `src/content.config.ts`.

## Project structure

```
src/
├── content/soaps/            # one .md per soap; photos in _photos/
├── content.config.ts         # soap schema
├── data/                     # site.json, shipping.json, stockists.json
├── components/               # Logo, Header, Footer, SoapCard, CartDrawer, ...
├── layouts/Base.astro        # master layout: head, fonts, header, footer
├── pages/                    # home, shop, shop/[slug], story, find-us, contact, thanks, 404
└── styles/                   # design tokens + base styles
worker/                       # Cloudflare Worker: checkout, order email, special orders
shared/                       # money and shipping logic used by site and Worker
scripts/                      # import-photo.mjs, check-dist.mjs, logo tools
public/
├── logo/                     # 5 background variants of the brand mark
├── favicon.svg               # primary logo as favicon
├── robots.txt
└── CNAME                     # custom-domain signal for GH Pages
assets/                       # source SVGs/PNGs (logo, photos), not served
```

## Logo variants

Five SVGs in `public/logo/`, one per background context:

| File | Use |
|---|---|
| `logo.svg` | Cream (the site default) |
| `logo-on-white.svg` | White (email signatures, press kits) |
| `logo-on-brand-green.svg` | Forest green BG (on-brand dark) |
| `logo-on-charcoal.svg` | Charcoal (neutral dark) |
| `logo-on-pure-black.svg` | Pure black (merch, OLED) |

The `Logo` component takes `variant` as a prop. To produce a new background variant: start from `assets/logo-source-vectorizer-ai.svg`, replace `stroke="#808080"` and `fill="#000000"` with the foreground color, and `fill="#ffffff"` with the new background color.

## Maintainer notes

Private planning notes (specs, design files, launch logs) live in a separate private repo. If you have access, clone it into `docs/superpowers/`, which this repo ignores:

```
git clone https://github.com/jonyoder/green-hollows-farm-notes docs/superpowers
```

## License

All content and design © Green Hollows Farm. The site code is private to this household.

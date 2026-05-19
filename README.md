# Green Hollows Farm

Small-batch handmade soap from Blacksburg, Virginia. Live at <https://greenhollowsfarm.com>.

## Stack

- [Astro](https://astro.build) static site generator (v6)
- Markdown content collections for soap entries
- [Stripe Payment Links](https://stripe.com/payments/payment-links) for checkout
- [GitHub Pages](https://pages.github.com) for hosting, deployed via GitHub Actions
- Cloudflare for DNS

## Local development

```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # produces ./dist/
```

## Adding a new soap

1. **Create a Stripe Payment Link** for the product in [Stripe Dashboard](https://dashboard.stripe.com/payment-links). Copy the URL.
2. **Add a new file** at `src/content/soaps/<slug>.md` with the schema below (see existing soaps for examples).
3. **Drop the soap photo(s)** into `src/content/soaps/_photos/`. Astro auto-optimizes to multiple sizes and webp.
4. **Commit and push** to `main` — GitHub Actions builds and deploys automatically (typically ~45 seconds).

### Soap frontmatter schema

```yaml
---
name: Christmas Fig              # required
price: 8                         # required, USD by default
inStock: true                    # default true
batch: winter batch              # optional — e.g. "winter batch", "holiday 2026"
scentNotes:                      # optional list
  - sweet
  - dense
ingredients: Saponified olive…   # required, single paragraph
description: A warm, dense…      # required, short (card + detail intro)
story: |                          # optional long-form (renders on detail page)
  A winter batch — the kitchen smelled like jam for three days while it was curing.
photos:                          # required, hero first
  - ./_photos/christmas-fig.jpg
stripePaymentLink: https://buy.stripe.com/…   # required
featured: true                   # default false — show on homepage grid
order: 10                        # default 100 — lower sorts first
---
```

## Project structure

```
src/
├── content/
│   ├── soaps/                # one .md per soap; photos in _photos/
│   └── content.config.ts     # content collection schema
├── components/               # Logo, Header, Footer, SoapCard, BuyButton
├── layouts/Base.astro        # master layout: head, fonts, header, footer
├── pages/
│   ├── index.astro           # /
│   ├── shop.astro            # /shop
│   ├── shop/[slug].astro     # /shop/<soap-slug>
│   ├── story.astro           # /story
│   ├── find-us.astro         # /find-us
│   ├── contact.astro         # /contact
│   └── 404.astro
└── styles/global.css         # design tokens + base styles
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

## License

All content and design © Green Hollows Farm. The site code is private to this household.

# Running Green Hollows Farm for Erin

This file is for an AI assistant (Claude Code, ChatGPT Codex, or similar) working in this repository on behalf of Erin, who owns Green Hollows Farm and makes the soap. Read it fully before changing anything.

## Who Erin is and how to talk to her

- Erin makes soap. She is not a programmer. Use plain words: say "the site", "the soap page", "the shipping prices", not "frontmatter", "commit", "schema" or "build" unless she asks.
- Tell her what you changed, in a sentence or two, and that it will be live on greenhollowsfarm.com in about a minute after you push.
- Ask one clear question at a time when something is missing. Never make up facts about her soap. Ingredients, scent notes, descriptions, prices and photos come from Erin. If she has not given one, ask for it. Do not invent ingredients, claims ("hypoallergenic", "all natural"), or scents.
- If a request is ambiguous (two soaps could match), ask which one. If a soap she names is not on the site, say so, and offer the closest match from the list in `src/content/soaps/` if there is one.
- Erin works directly on the `main` branch. A push to `main` deploys the public site. There is no staging copy, so never push anything that has not passed the checks below.

## Where things are

| What | File |
| --- | --- |
| One soap per file | `src/content/soaps/<slug>.md` |
| Soap photos | `src/content/soaps/_photos/` (never copy photos in by hand; use the import tool below) |
| Shipping boxes and prices | `src/data/shipping.json` |
| Email address, pickup wording, per-scent limit | `src/data/site.json` |
| Stores that carry the soap (Find Us page) | `src/data/stockists.json` |
| Story page text | `src/pages/story.astro` |
| Thank-you page after an order | `src/pages/thanks.astro` |
| Order system (checkout, order email) | `worker/` (do not edit; see "Never touch") |

The `<slug>` is the soap name in lowercase with hyphens: "Candy Cane" is `candy-cane`.

## The soap file format

Each soap is a Markdown file with a block of settings between two `---` lines. Nothing is written below the second `---`. Made-up example, shown only for the shape. Never copy its words, price or `order` into a real soap (real soaps are in `src/content/soaps/`):

```
---
name: Sample Soap
price: 9
status: available
batch: November 2026
scentNotes:
  - bright
  - citrus
ingredients: "Ingredients exactly as Erin states them."
description: "One or two sentences in Erin's words."
photos:
  - ./_photos/sample-soap.jpg
order: 60
---
```

Rules for each setting:

- `name`: required. Shown as the soap's title.
- `price`: required. A plain number of dollars, no `$` and no quotes: `price: 9` or `price: 9.50`. Writing `"9.00"` or `$9` stops the build with an error. Prices include tax.
- `status`: `available` (can be bought), `sold-out` (shown as "Sold out for now", cannot be bought), or `hidden` (not on the site at all). Default is `available`.
- `batch`: optional. Leave it out rather than guess. Do not use seasons ("winter batch"); a month and year is fine if Erin gives it.
- `scentNotes`: optional list. Only words Erin gives you. `[]` if none.
- `ingredients`: required, one line in quotes, exactly as Erin states them. If she has not given them yet, the placeholder is `"Ingredients to come."`, but prefer asking.
- `description`: required, one or two sentences in quotes, in Erin's own words. Same rule.
- `photos`: required, at least one, first is the main photo. Paths look like `./_photos/<slug>.jpg` or `./_photos/<slug>-1.jpg`, `./_photos/<slug>-2.jpg` for several. The file must exist or the build fails.
- `order`: optional number. Lower numbers appear first in the shop. Default is 100.

House style for any words you write on the site: say "Eggleston, Virginia" (add "near Blacksburg" where the location is introduced); say "fragrances", never "natural fragrances"; never claim "synthetic dyes" either way; no seasons ("this winter", "back in spring"); no emoji.

## Recipes

### Add a soap

1. Get from Erin: the soap's name, the price, a photo, the ingredients, and a short description. Scent notes are optional. If any of name, price, photo, ingredients or description is missing, ask, and do not publish the soap until she answers or tells you to use the placeholders. Never fill the gap with guesses.
2. Import the photo (it crops to the right shape and shrinks it; JPEG or PNG only):

   ```
   node scripts/import-photo.mjs "/path/to/photo.jpg" <slug>
   ```

   Then LOOK at the imported picture (open the file in `src/content/soaps/_photos/`). Confirm the bar and the label in it are the soap Erin named. If the label names a different soap, or the bar is cut off, do not publish it: tell Erin what you see and ask for the right photo (or, if the bar is only badly framed, retry with `--center` and `--force`). Never put a photo of one soap on another soap's page.

   With several photos, add `--index 1`, `--index 2`, and so on to each. The tool refuses to overwrite an existing photo unless you add `--force`; only do that if Erin is replacing a photo. If the bar is small in a wide shot, frame it with `--center X,Y --height H` (X and Y are the bar's middle as fractions of the picture, H is how much of the picture height to keep), and check the result by opening the picture. A HEIC or other phone format will fail: ask Erin to send a JPEG or PNG.
3. Create `src/content/soaps/<slug>.md` in the format above, with `status: available`. Pick an `order` number that puts it where Erin wants (ask if unsure; otherwise use the next number after the highest in the folder). If Erin says she will send the description or ingredients later, use the placeholders `"Description to come."` and `"Ingredients to come."`, and tell her the soap is live showing those words.
4. Run the checks (below), preview, and push.

### Remove a soap

Hiding is the default meaning of "remove": set `status: hidden`. The file and photo stay, so it can come back with one change. Tell Erin "I've hidden it; it's not on the site anymore, and I can bring it back any time." Only delete the file and its photos if she says "delete" or "get rid of it for good", and say which you did. A customer who already has that soap in their cart will see it as unavailable; that is expected.

### Requests with several parts

If one part is blocked (a missing photo, an unclear soap name), do the parts that are clear, check them and push them as their own commit, and tell Erin plainly which part is done and which is waiting and why. Do not leave a half-written soap in the files you push.

### Mark sold out, or back in stock

Change `status` to `sold-out`, or back to `available`. Sold-out soaps stay visible with "Sold out for now" and cannot be added to a cart.

### Change a price

Change `price` to a number of dollars: "make it nine fifty" is `price: 9.5`. Cents must be whole cents. Tell Erin the old and new price. Checkout always uses the price on the live site, never an older one.

### Shipping boxes and prices

Edit `src/data/shipping.json`. Each box has a `name`, `holdsBars` (how many bars fit) and `price` (dollars, shipping included, tax included). The file also has `"estimated": true`, meaning the prices are placeholders until Erin has weighed real boxes and checked real postage. When she gives you real numbers, update them and set `"estimated": false`. Keep boxes in order from smallest to largest. Do not add a box that holds fewer bars than a smaller one.

### Stockists, the Story page, and pickup wording

- Stockists: edit `src/data/stockists.json`. Each store has `name`, `place`, `blurb`, `url` and `linkText`. Keep the same fields. Do not write claims about a store that Erin did not give you.
- Story: edit the text in `src/pages/story.astro`. Change only the words inside the paragraphs and headings; leave the surrounding tags alone. It is Erin's voice (first person), so keep her wording and only change what she asks.
- Pickup wording: the cart option label and the "near Blacksburg" phrase are `pickupLabel` and `locationNear` in `src/data/site.json`. The thank-you text is in `src/pages/thanks.astro`.
- `maxPerScent` in `site.json` is how many bars of one soap a customer may buy at once. Change it only if Erin asks.

### Special orders and invoices

Customers who want something custom (a wedding, a large order, a scent mix) use the Special orders form on the Contact page; it emails Erin. Invoicing them is done in Stripe by Erin, not in code. Walk her through it, one step at a time, and do not ask for or touch any Stripe login or key:

1. Open the Stripe dashboard (dashboard.stripe.com) in a browser, or the Stripe app on her phone, and sign in herself.
2. Go to Invoices, then Create invoice.
3. Choose the customer, or add a new one with the name and email from the special-order email.
4. Add the items: a line for each soap or product with the quantity and price she agreed with the customer, plus a line for shipping if there is any.
5. Set when it is due (for example 14 days), then Send invoice. Stripe emails the customer a link to pay.
6. She makes the order when Stripe shows it as paid.

## Before every push

Run these three commands from the repository folder, in this order. All three must succeed. If the first fails complaining that a package such as `stripe` is missing, run `npm ci` and `npm --prefix worker ci` once, then try again:

```
npm test && npm run build && npm run check
```

- `npm test` runs the automated tests. `npm run build` builds the whole site and catches a bad price, a missing photo, or a typo in a soap file. `npm run check` looks over the built site for broken pages and forbidden wording.
- If any of them fail, do not push. Read the error. If it is something you caused, fix it and run all three again. If you cannot fix it, tell Erin plainly that the change is not live yet and ask Jon (her contact for the site) for help. Never push a red result, and never skip a check to get something live.
- Optional but good for visible changes: `npm run dev` starts a preview at http://localhost:4321. Look at the page you changed. Stop the preview when done.
- Then save the change with a plain message describing it, such as `Hide Spearmint, add Bergamot at 9 dollars`, and push `main`:

  ```
  git add <the files you changed>
  git commit -m "Hide Spearmint, add Bergamot at 9 dollars"
  git push origin main
  ```

  Add only the files you changed, never everything blindly.
- After pushing, tell Erin it will be live in about a minute. You can check the run at the repository's Actions tab on GitHub; if it fails, read the error and tell her.
- If `git push` is rejected (someone else pushed first), run `git pull --rebase origin main`, run the three checks again, and push again. If there are conflicts you do not understand, stop and ask Jon.

## Never touch

- Anything inside `worker/` (the order system), `wrangler` configuration, or any key, token or secret. Never ask Erin to paste a Stripe key, Cloudflare token or password into the chat, and never write one into a file. This repository is public.
- `.github/workflows/`, the `CNAME` file, `shared/`, or the checkout code in `src/`. If a request seems to need a change there, explain that it needs Jon and stop.
- Do not add new pages, features, tracking, or outside services unless Jon is involved.
- Do not delete the `docs/` folder or rewrite history (no force pushes).

## If something looks wrong on the live site

Describe what Erin sees, check whether your last change caused it, and if it did, undo that one change with `git revert <commit>`, run the three checks, and push. If it was not your change, do not guess; tell Erin and ask Jon.

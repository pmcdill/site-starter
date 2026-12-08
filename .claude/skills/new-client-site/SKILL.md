---
name: new-client-site
description: Start a new small-business client website from Paul's site-starter template, pulling content, images and brand from the client's existing site. Use when Paul says to start, set up or rebuild a site for a client, or gives a client's current website URL to redo.
---

# New client site

Builds a new client site from `pmcdill/site-starter` (plain HTML/CSS/JS, Vercel, Decap CMS), using the client's current website as raw material. The starter's `CLAUDE.md` explains its structure; read it before editing a site.

The output is a working preview site with the client's real content, a gap list of what's missing, and a launch checklist. Pause for Paul at the two points marked **Check in**.

## 0. Gather inputs

Get these from Paul's message; ask only for what's missing and can't be found:

- Client business name and niche: `therapist` (or other health/wellness practice), `contractor` (trades), `office` (any other professional office), `community` (nonprofits, clubs, advocacy groups, event series).
- Current website URL, if any.
- Domain for the new site, and whether the client already owns it.
- Brand assets Paul has (logo files, style guide, photos), and anything the client wants kept or dropped.
- Whether this is for a signed client or a spec mockup for a prospect (see "Spec mockups" below).

## 1. Create the repo

1. Create the client repo from the template, named after the business in kebab-case (e.g. `bend-family-counseling`):
   `gh repo create pmcdill/<name> --template pmcdill/site-starter --private --clone`
   If `gh` isn't signed in or can't create repos here, ask Paul to click "Use this template" on GitHub and give you the repo, then clone it.
2. `node scripts/apply-preset.mjs <niche>`.
3. In `site.json`, set `name`, `url` (the new domain), and `cms.repo` to `pmcdill/<name>`.

## 2. Pull the existing site

Run the crawler into `_intake/` (git-ignored and never deployed):

```sh
node .claude/skills/new-client-site/scripts/crawl_site.cjs https://client-site.com _intake --download-images
```

The crawler is also in this skill's own `scripts/` folder if you're running the installed skill outside a starter repo. It uses a real browser, so content built with JavaScript (Wix, Squarespace) comes through. It writes `_intake/content.md` (readable text per page, contact details, brand colours and fonts, logo candidates), `crawl.json`, `images.json`, `images/` and `shots/` (screenshots).

If the shell can't reach the site (proxy or network refusal), don't retry with other shell tools. Instead read each page with WebFetch, or open it in a browser tool if WebFetch returns little text (a sign of a JavaScript-built site). Save what you find to `_intake/content.md` in the same layout. WebFetch returns a summary rather than the exact wording, so ask it for every fact (names, numbers, dates, links, image URLs) and write the copy fresh from those facts; list every section under "Rewritten: needs client approval". Images can then only come from the client or Paul: list their URLs in the inventory so they can be downloaded later.

Then read `content.md` and look at the screenshots of the homepage and every distinct page type.

## 3. Write the content inventory

Write `_intake/inventory.md` using `references/inventory-template.md`. It holds:

- **Page map:** every old page → the new page it moves to, or "drop". The old URLs become redirects in step 8.
- **Facts to keep word for word:** credentials, license numbers, prices and fees, insurance accepted, hours, address, phone, email, service area, team names and titles. Note any conflicts (two phone numbers, different hours on two pages).
- **Tools to keep:** booking, scheduling, intake, CRM or lead forms (SimplePractice, Jane, Calendly, JobTread…). Link to or embed them; don't rebuild them.
- **Images:** for each one, likely source (client's own photo, platform stock, unknown) and whether it's big enough (about 1600px wide for full-width, 800px for cards).
- **Gaps:** content the new layout needs that the old site doesn't have.
- **Questions for the client.**

**Check in:** send Paul the page map, gaps and questions, and the brand read (colours, fonts, logo) in one short message. Carry on with step 4 unless he's said to wait for answers.

## 4. Fill the content

Put the content into `content/business.json` and `content/<page>.json`, and adjust `site.json` → `pages` to match the page map. Each page is an ordered list of sections; the section types and fields are listed in the starter's `CLAUDE.md` and in `SECTION_FIELDS` in `scripts/build.mjs`.

- **Never invent facts.** Testimonials, client names, years in business, credentials, prices, statistics and guarantees come from the source or stay as `[bracket placeholders]`, which `check.mjs` flags.
- Keep the client's voice. Tighten wordy copy, but keep the meaning and every condition. List each section you rewrote in the inventory under "Rewritten: needs client approval".
- Write a page title (about 55 characters) and description (about 150) for every page from its real content.
- Therapists: no testimonials, the contact form is for scheduling only, booking and intake link out to their own system, and the contact page shows crisis information (988).
- Contractors: put the license number (e.g. Oregon CCB #) in `license`.

## 5. Brand

- **The client has a brand** (logo, colours, maybe fonts): set `css/tokens.css` from the source. Use the crawl's palette (most-used background, text and button colours) and fonts, corrected against any style guide or logo file Paul supplies. Paid fonts the client hasn't licensed for the web get a close Google Fonts match via `fonts.google_url` in `site.json`; note this in the inventory.
- **No real brand, or Paul wants a refresh:** propose two or three directions. If a Design artifact type is available, show them as a design canvas (as was done for Sunder and Rooted&Open); otherwise describe them briefly. Each direction is a full set of `tokens.css` values plus a font pairing.
- Logo: use an SVG if one exists, otherwise a PNG at 2–3× display height. Without a logo, the site shows the business name in the heading font. Set `logo`, `favicon` and `og_image` in `site.json`; make a 1200×630 share image if there isn't one.
- Run `node scripts/check.mjs` and fix every contrast error by adjusting tokens, not by ignoring it.

**Check in** if the brand is a new direction: Paul picks before you build it out.

## 6. Images

- Use only photos the client owns or that are licensed for their own site. Stock photos from Wix, Squarespace and GoDaddy's built-in libraries are generally licensed only on that platform. Flag them in the inventory and leave a placeholder rather than reusing them.
- Convert the photos you keep to WebP at about 1600px wide (quality ~80) into `assets/uploads/` with descriptive file names. Write real alt text from what the photo shows.

## 7. Build and review

```sh
node scripts/build.mjs
npx serve .            # or any server with clean URLs
node scripts/check.mjs
```

Screenshot every page at 1280px and 390px wide and look at each one: hierarchy, spacing, nothing overflowing, no leftover template copy, photos cropped well. Small client-specific styling goes in `css/custom.css`. If something would help every site, change it in the starter instead.

## 8. Ship the preview

1. Add redirects from the old site's URLs that changed (from the page map) to `vercel.json`, e.g. `"redirects": [{ "source": "/about-1", "destination": "/about", "permanent": true }]`.
2. Commit and push (`git add -A && git commit -m "Initial site from site-starter"`), then create the Vercel project from the repo in Paul's Pro team (framework "Other", no build settings: `vercel.json` has them). Use the Vercel tools if they're connected; otherwise give Paul the steps.
3. Send Paul the preview link, the inventory's gaps and questions, and the launch checklist below with what's already done ticked.

## Launch checklist (for Paul)

- [ ] Client answers and approves the rewritten copy; placeholders filled. `node scripts/check.mjs --launch` reports 0 errors.
- [ ] Contact form endpoint set in `site.json` → `form.action`, and a real test message received.
- [ ] Domain added in Vercel; DNS records changed at the registrar. **Keep the existing MX and email records** so the client's email keeps working.
- [ ] Domain added to `ALLOWED_ORIGINS` on the `pmcdill-site-auth` Vercel project; client's GitHub account given Write access; client signs in at `/admin` once with Paul.
- [ ] Redirects from old URLs tested; Google Business Profile and social profiles updated to the new site.
- [ ] Old site's plan cancelled only after the new site is live and the domain has moved (keep the domain registration).

## Spec mockups for prospects

A mockup built from a prospect's current site is fine as a sales tool. Keep it off the public web: deploy as a Vercel preview with deployment protection on, or share screenshots, and don't connect a domain or index it. It becomes a real build only once they've signed.

## Improving the starter

When a client needs something every site could use (a new section type, a fix), make the change in `pmcdill/site-starter`, bump `core.json` → `version`, then run `node scripts/update-core.mjs` in each client site and check its preview.

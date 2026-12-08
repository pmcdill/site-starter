# Client site (built from pmcdill/site-starter)

A small-business marketing site: plain static HTML, CSS and JavaScript, no framework, hosted on Vercel, with a Decap CMS editor at `/admin` for the client. Read `site.json` first: it names the business, the domain, the pages and the setup.

To start a NEW client site from this starter, use the `new-client-site` skill (`.claude/skills/new-client-site/`).

## How it fits together

- **`site.json`** is the technical setup: name, domain (`url`), pages (`path`, `file`, `nav` label, `content` file), web fonts, contact-form endpoint, CMS repo, schema.org type, header button. Clients don't edit it.
- **`content/business.json`** is contact details, hours, address, license line, booking link and social links. Clients edit it in `/admin` ("Business info").
- **`content/<page>.json`** holds each page's `meta` (title, description) and an ordered list of `sections`. Each section has a `type`: `hero`, `page_title`, `text`, `cards`, `people`, `testimonials`, `faq`, `gallery`, `cta`, `booking`, `contact`, `events`, `stats`, `logos`, `newsletter`, `not_found`. Every section can set `tone` (`plain`, `tinted`, `accent`) and `hidden: true`. Text fields take light markdown: blank line between paragraphs, `- ` lists, `**bold**`, `[link](url)`.
- **`scripts/build.mjs`** renders everything. It writes the head, header, sections and footer into each page between `<!-- cms:NAME:start -->` / `<!-- cms:NAME:end -->` markers, creates a page file from a blank shell if it doesn't exist, and generates `sitemap.xml`, `robots.txt` and `admin/config.yml`. Vercel runs it on every deploy. Run it locally after any change: `node scripts/build.mjs`.
- Markup **outside** the markers is hand-editable and kept. Markup **inside** is overwritten, so change the renderer in `build.mjs`, not the HTML.
- **Placeholder images:** with `"placeholders": true` in `site.json`, every hero, text and card that has an empty `image` field shows a labelled placeholder in the site's colours (the label comes from `image_alt`, else the heading). Use it for previews before the real photos arrive; `check.mjs --launch` fails while it's on. Team and gallery sections always show placeholders for missing photos.
- **`scripts/check.mjs`** checks placeholders, setup, alt text, missing images and colour contrast. Run `node scripts/check.mjs --launch` before going live; it must report 0 errors.

## Core vs. site files

Core files (listed in `core.json`) come from the starter and are replaced by `node scripts/update-core.mjs`: `css/base.css`, `js/site.js`, `scripts/*.mjs` and `admin/index.html`. **Don't customise them in a client site.** Fix or extend them in `pmcdill/site-starter`, bump `version` in its `core.json`, then run `update-core` in each site.

Site files are this client's own and never overwritten: `site.json`, `content/`, `css/tokens.css`, `css/custom.css`, `assets/`, `vercel.json` (add redirects from the client's old URLs here) and anything outside the markers in the HTML.

- New section type or editor field: add the renderer in `build.mjs` (`R`), its editor fields in `SECTION_FIELDS`, and styles in `base.css`, all in the starter.
- One-off design for this client: `css/custom.css`, using variables from `tokens.css`. A one-off section can be hand-written HTML outside the markers.

## Design tokens

`css/tokens.css` holds every colour, font, size, radius and spacing value. `base.css` uses only these variables, so restyling a site means editing tokens (and maybe `custom.css`), never `base.css`. Load web fonts with `fonts.google_url` in `site.json`, or self-host licensed fonts with `@font-face` in `tokens.css`. After changing colours, run `check.mjs`: it tests every text/background pair the components use against WCAG 2.1 AA.

## Accessibility (WCAG 2.1 AA)

Keep the skip link, visible focus outlines, 44px touch targets, one `h1` per page (hero or page_title), descriptive alt text, and labelled form fields. All motion is switched off under `prefers-reduced-motion`.

## Contact form

Posts to `form.action` in `site.json` (any form service that accepts a normal POST, e.g. Formspree; add its hidden fields under `form.hidden`). The honeypot field name is `form.honeypot`. Without an action the form renders but says it isn't connected, and `check.mjs` reports an error. Send a real test submission after launch.

## Client editor (/admin)

Decap CMS, configured by `build.mjs` from `site.json` (`cms.repo`, `cms.section_types`). The client signs in with GitHub and needs Write access to the repo. Sign-in goes through Paul's shared helper `https://pmcdill-site-auth.vercel.app` (Vercel project `pmcdill-site-auth`); add each new site's domain to its `ALLOWED_ORIGINS` env var. Each save commits to `main` and Vercel redeploys.

## Niche rules

- **Therapists and other health practices:** don't collect health information on the site. The contact form is for scheduling only (the preset adds a note saying so), and intake and booking link out to the practice's HIPAA-compliant system (SimplePractice, TherapyNotes, Jane, etc.). Include crisis information (988) on the contact page. Most counseling ethics codes bar soliciting client testimonials, so the therapist preset has none.
- **Nonprofits and community groups (`community` preset):** schema type `NGO`. Donations link out to the organization's donation platform (Donorbox, Givebutter, PayPal Giving, Squarespace's donate page…); don't build payments. Only state 501(c)(3) status or an EIN the organization has confirmed. Events drop off automatically once their end date passes.
- **Contractors:** show the license (e.g. Oregon CCB number) in `content/business.json` → `license`; state law often requires it on advertising.
- Only use photos the client owns or has licensed for use on their own site. Stock photos from Wix or Squarespace are usually licensed only on that platform.

## Preview

Pages use root-relative links and clean URLs (`/about` serves `about.html`). Preview with `npx serve .` or `vercel dev`, not a plain `python3 -m http.server`.

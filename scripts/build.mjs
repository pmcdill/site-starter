// CORE FILE: comes from pmcdill/site-starter. Change it there, then run scripts/update-core.mjs in each site.
//
// Builds the site from its content. Runs on Vercel before each deploy (vercel.json) and locally with:
//   node scripts/build.mjs
//
// Reads:  site.json (technical setup: domain, pages, fonts, form, CMS)
//         content/business.json (contact details, hours, social: editable in /admin)
//         content/<page>.json (each page's meta + list of sections: editable in /admin)
// Writes: every page's HTML between <!-- cms:NAME:start --> / <!-- cms:NAME:end --> markers
//         (head, header, sections, footer), creating a page shell if the file doesn't exist yet,
//         plus sitemap.xml, robots.txt and admin/config.yml.
// Anything outside the markers in a page is yours to edit by hand and is never touched.
// No dependencies.

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const json = (p) => JSON.parse(read(p));
const write = (p, s) => { mkdirSync(dirname(join(root, p)), { recursive: true }); writeFileSync(join(root, p), s); };

const site = json('site.json');
const biz = existsSync(join(root, 'content/business.json')) ? json('content/business.json') : {};
const baseUrl = String(site.url || '').replace(/\/+$/, '');

// ---------- Helpers ----------
const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const safeUrl = (u) => {
  const s = String(u ?? '').trim();
  return /^(https?:|mailto:|tel:|\/|#)/i.test(s) ? s : '';
};
const isExternal = (u) => /^https?:/i.test(u) && !(baseUrl && u.startsWith(baseUrl));
const linkAttrs = (u) => (isExternal(u) ? ' target="_blank" rel="noopener"' : '');
const telHref = (phone) => 'tel:' + String(phone || '').replace(/[^\d+]/g, '').replace(/^(\d{10})$/, '+1$1');

// Small, safe markdown: paragraphs (blank line), "- " lists, **bold**, [text](url)
function inline(text) {
  let s = esc(text);
  s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, t, u) => {
    const href = safeUrl(u.replace(/&amp;/g, '&'));
    return href ? `<a href="${esc(href)}"${linkAttrs(href)}>${t}</a>` : t;
  });
  return s;
}
function md(text) {
  return String(text ?? '').split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean).map((b) => {
    const lines = b.split('\n').map((l) => l.trim());
    if (lines.every((l) => /^[-*] /.test(l))) return `<ul>${lines.map((l) => `<li>${inline(l.slice(2))}</li>`).join('')}</ul>`;
    return `<p>${lines.map(inline).join('<br>')}</p>`;
  }).join('\n');
}
const button = (b, cls = 'btn-primary') => {
  const href = b && safeUrl(b.url);
  return href && b.label ? `<a class="btn ${cls}" href="${esc(href)}"${linkAttrs(href)}>${esc(b.label)}</a>` : '';
};
const img = (src, alt, cls = '', extra = '') => src
  ? `<img${cls ? ` class="${cls}"` : ''} src="${esc(src)}" alt="${esc(alt || '')}" loading="lazy" decoding="async"${extra}>`
  : '';
// Placeholder image: a simple landscape drawn in the site's own colours, labelled with the photo that belongs there.
// People and gallery sections always show it for missing photos. Hero, text and card images show it only when
// site.json has "placeholders": true and the content has an empty "image" field (check.mjs blocks launch while it's on).
const placeholder = (label, cls = '') => `<div class="ph${cls ? ` ${cls}` : ''}" role="img" aria-label="${esc(`Placeholder image: ${label}`)}">
<svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><rect class="ph-sky" width="400" height="300"/><circle class="ph-sun" cx="300" cy="86" r="30"/><path class="ph-far" d="M0 214 70 150 118 186 192 112 262 178 312 140 400 196V300H0Z"/><path class="ph-near" d="M0 252 92 202 160 238 242 190 322 236 400 214V300H0Z"/></svg>
<span class="ph-label">${esc(label)}</span>
</div>`;
const wantPh = (o) => site.placeholders === true && o && 'image' in o && !o.image;
const phLabel = (...xs) => `Photo: ${xs.find((x) => x && String(x).trim()) || 'to come'}`;
const head = (s, id) => `${s.eyebrow ? `<p class="eyebrow">${esc(s.eyebrow)}</p>\n` : ''}${s.heading ? `<h2 class="h2"${id ? ` id="${id}"` : ''}>${esc(s.heading)}</h2>\n` : ''}`;
const slug = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function replaceBlock(html, name, inner, file) {
  const re = new RegExp(`(<!-- cms:${name}:start -->)[\\s\\S]*?(<!-- cms:${name}:end -->)`);
  if (!re.test(html)) throw new Error(`Marker cms:${name} missing in ${file}`);
  return html.replace(re, () => `<!-- cms:${name}:start -->\n${inner}\n<!-- cms:${name}:end -->`);
}

const SHELL = `<!doctype html>
<html lang="en" class="no-js">
<head>
<!-- cms:head:start -->
<!-- cms:head:end -->
</head>
<body>
<a class="skip-link" href="#main">Skip to content</a>
<!-- cms:header:start -->
<!-- cms:header:end -->
<main id="main">
<!-- cms:sections:start -->
<!-- cms:sections:end -->
</main>
<!-- cms:footer:start -->
<!-- cms:footer:end -->
</body>
</html>
`;

// ---------- Sections ----------
// Each section in content/<page>.json has a "type"; the renderer for that type is below.
// The matching editor fields are in SECTION_FIELDS further down. Add a type in both places.
let sectionCount = 0;
const R = {
  hero(s) {
    const media = s.image ? `<div class="hero-media">${img(s.image, s.image_alt, '', ' fetchpriority="high"').replace(' loading="lazy"', '')}</div>`
      : wantPh(s) ? `<div class="hero-media">${placeholder(phLabel(s.image_alt, s.heading))}</div>` : '';
    return `<section class="sec hero${media ? ' has-media' : ''} tone-${s.tone || 'plain'}">
<div class="wrap hero-in">
<div class="hero-text">
${s.eyebrow ? `<p class="eyebrow">${esc(s.eyebrow)}</p>\n` : ''}<h1 class="display">${esc(s.heading)}</h1>
${s.text ? `<div class="lead">${md(s.text)}</div>\n` : ''}<div class="actions">${button(s.primary)}${button(s.secondary, 'btn-secondary')}</div>
</div>
${media}
</div>
</section>`;
  },
  page_title(s) {
    return `<section class="sec page-head tone-${s.tone || 'plain'}">
<div class="wrap">
${s.eyebrow ? `<p class="eyebrow">${esc(s.eyebrow)}</p>\n` : ''}<h1 class="display">${esc(s.heading)}</h1>
${s.text ? `<div class="lead">${md(s.text)}</div>` : ''}
</div>
</section>`;
  },
  text(s) {
    const id = `s${++sectionCount}`;
    const media = s.image ? `<div class="split-media">${img(s.image, s.image_alt)}</div>`
      : wantPh(s) ? `<div class="split-media">${placeholder(phLabel(s.image_alt, s.heading))}</div>` : '';
    return `<section class="sec text tone-${s.tone || 'plain'}${media ? ` split split-${s.image_side === 'left' ? 'left' : 'right'}` : ''}"${s.heading ? ` aria-labelledby="${id}"` : ''}>
<div class="wrap${media ? ' split-in' : ' narrow'}" data-reveal>
<div class="prose">
${head(s, id)}${md(s.body)}
${button(s.button)}
</div>
${media}
</div>
</section>`;
  },
  cards(s) {
    const id = `s${++sectionCount}`;
    const items = (s.items || []).map((c) => `<article class="card">
${c.image ? img(c.image, c.image_alt, 'card-img') : wantPh(c) ? placeholder(phLabel(c.image_alt, c.title), 'card-img') : ''}<h3 class="h3">${esc(c.title)}</h3>
${md(c.text)}
${c.link && safeUrl(c.link.url) ? `<a class="card-link" href="${esc(safeUrl(c.link.url))}"${linkAttrs(c.link.url)}>${esc(c.link.label || 'Learn more')}<span aria-hidden="true"> →</span></a>` : ''}
</article>`).join('\n');
    return `<section class="sec cards tone-${s.tone || 'plain'}" aria-labelledby="${id}">
<div class="wrap">
<div class="sec-head">${head(s, id)}${s.intro ? md(s.intro) : ''}</div>
<div class="card-grid cols-${Math.min(Math.max((s.items || []).length, 1), 3)}" data-reveal>
${items}
</div>
</div>
</section>`;
  },
  people(s) {
    const id = `s${++sectionCount}`;
    const items = (s.items || []).map((p) => `<article class="person">
${p.photo ? img(p.photo, p.photo_alt || p.name, 'person-photo') : placeholder(p.name ? `Photo of ${p.name}` : 'Team photo')}
<h3 class="h3">${esc(p.name)}</h3>
${p.role ? `<p class="person-role">${esc(p.role)}</p>\n` : ''}${md(p.bio)}
</article>`).join('\n');
    return `<section class="sec people tone-${s.tone || 'plain'}" aria-labelledby="${id}">
<div class="wrap">
<div class="sec-head">${head(s, id)}</div>
<div class="people-grid${(s.items || []).length === 1 ? ' single' : ''}" data-reveal>
${items}
</div>
</div>
</section>`;
  },
  testimonials(s) {
    const id = `s${++sectionCount}`;
    const items = (s.items || []).filter((q) => q.quote).map((q) => `<figure class="quote">
<blockquote>${md(String(q.quote).trim().replace(/^["“]+|["”]+$/g, ''))}</blockquote>
${q.name || q.detail ? `<figcaption>${[q.name ? `<strong>${esc(q.name)}</strong>` : '', esc(q.detail || '')].filter(Boolean).join(' · ')}</figcaption>` : ''}
</figure>`).join('\n');
    return items ? `<section class="sec testimonials tone-${s.tone || 'tinted'}" aria-labelledby="${id}">
<div class="wrap">
<div class="sec-head">${head(s, id) || `<h2 class="visually-hidden" id="${id}">What clients say</h2>`}</div>
<div class="quote-grid" data-reveal>
${items}
</div>
</div>
</section>` : '';
  },
  faq(s) {
    const id = `s${++sectionCount}`;
    const items = (s.items || []).map((f) => `<details class="faq-item">
<summary>${esc(f.question)}</summary>
<div class="faq-a">${md(f.answer)}</div>
</details>`).join('\n');
    return `<section class="sec faq tone-${s.tone || 'plain'}" aria-labelledby="${id}">
<div class="wrap narrow">
${head(s, id)}<div class="faq-list">
${items}
</div>
</div>
</section>`;
  },
  gallery(s) {
    const id = `s${++sectionCount}`;
    const photos = (s.photos || []).filter((p) => p && p.image);
    const items = photos.length
      ? photos.map((p, i) => `<li><button type="button" class="thumb" data-index="${i}" aria-label="View photo ${i + 1} of ${photos.length} full size">${img(p.image, p.alt)}</button>${p.caption ? `<p class="thumb-cap">${esc(p.caption)}</p>` : ''}</li>`).join('\n')
      : Array.from({ length: 6 }, (_, i) => `<li>${placeholder(`Photo ${i + 1}`)}</li>`).join('\n');
    return `<section class="sec gallery tone-${s.tone || 'plain'}" aria-labelledby="${id}">
<div class="wrap">
<div class="sec-head">${head(s, id)}${s.intro ? md(s.intro) : ''}</div>
<ul class="gallery-grid" data-gallery data-title="${esc(s.heading || 'Photos')}">
${items}
</ul>
</div>
</section>`;
  },
  cta(s) {
    const id = `s${++sectionCount}`;
    return `<section class="sec cta tone-${s.tone || 'accent'}" aria-labelledby="${id}">
<div class="wrap cta-in" data-reveal>
<div>${head(s, id)}${s.text ? md(s.text) : ''}</div>
<div class="actions">${button(s.button)}${button(s.secondary, 'btn-secondary')}</div>
</div>
</section>`;
  },
  booking(s) {
    const id = `s${++sectionCount}`;
    const url = safeUrl(s.embed_url);
    return `<section class="sec booking tone-${s.tone || 'plain'}" aria-labelledby="${id}">
<div class="wrap narrow">
${head(s, id)}${md(s.text)}
${url ? `<iframe class="booking-frame" src="${esc(url)}" title="${esc(s.heading || 'Book an appointment')}" loading="lazy"></iframe>` : `<div class="actions">${button(s.button || { label: 'Book online', url: biz.booking_url })}</div>`}
</div>
</section>`;
  },
  contact(s) {
    const id = `s${++sectionCount}`;
    const f = site.form || {};
    const showForm = s.show_form !== false; // without form.action it renders but only shows a "not connected yet" note (check.mjs flags it)
    const addr = biz.address || {};
    const addrLine = [addr.street, [addr.city, addr.region].filter(Boolean).join(', '), addr.postal].filter(Boolean).join(' ');
    const hours = (biz.hours || []).filter((h) => h.days);
    const info = `<div class="contact-info">
${biz.phone ? `<p class="contact-line"><span class="label">Phone</span><a href="${telHref(biz.phone)}">${esc(biz.phone)}</a></p>\n` : ''}${biz.email ? `<p class="contact-line"><span class="label">Email</span><a href="mailto:${esc(biz.email)}">${esc(biz.email)}</a></p>\n` : ''}${addrLine && s.show_address !== false ? `<p class="contact-line"><span class="label">Address</span><span>${esc(addrLine)}</span></p>\n` : ''}${biz.service_area ? `<p class="contact-line"><span class="label">Serving</span><span>${esc(biz.service_area)}</span></p>\n` : ''}${hours.length && s.show_hours !== false ? `<div class="hours"><span class="label">Hours</span><dl>${hours.map((h) => `<div><dt>${esc(h.days)}</dt><dd>${esc(h.time)}</dd></div>`).join('')}</dl></div>\n` : ''}${biz.booking_url ? `<div class="actions">${button({ label: s.booking_label || 'Book online', url: biz.booking_url })}</div>\n` : ''}${safeUrl(s.map_embed_url) ? `<iframe class="map" src="${esc(safeUrl(s.map_embed_url))}" title="Map to ${esc(site.name)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>\n` : ''}</div>`;
    const hidden = Object.entries(f.hidden || {}).map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`).join('\n');
    const topics = (f.topics || []).length ? `<div class="field">
<label for="f-topic">${esc(f.topics_label || 'What can we help with?')}</label>
<select id="f-topic" name="topic"><option value="">Choose one</option>${f.topics.map((t) => `<option>${esc(t)}</option>`).join('')}</select>
</div>\n` : '';
    const form = showForm ? `<form class="form" id="contact-form" action="${esc(f.action || '')}"${f.action ? '' : ' data-unconnected'} method="POST" data-success="${esc(f.success_message || 'Thanks! We’ll be in touch soon.')}">
${hidden}
<div class="field"><label for="f-name">Name <span class="req">(required)</span></label><input id="f-name" name="name" type="text" autocomplete="name" required aria-describedby="f-name-err"><p class="field-error" id="f-name-err" hidden></p></div>
<div class="field"><label for="f-email">Email <span class="req">(required)</span></label><input id="f-email" name="email" type="email" autocomplete="email" required aria-describedby="f-email-err"><p class="field-error" id="f-email-err" hidden></p></div>
<div class="field"><label for="f-phone">Phone</label><input id="f-phone" name="phone" type="tel" autocomplete="tel"></div>
${topics}<div class="field field-wide"><label for="f-message">Message <span class="req">(required)</span></label><textarea id="f-message" name="message" rows="5" required aria-describedby="f-message-err f-note"></textarea><p class="field-error" id="f-message-err" hidden></p></div>
<div class="hp" aria-hidden="true"><label for="f-hp">Leave this empty</label><input id="f-hp" name="${esc(f.honeypot || '_gotcha')}" type="text" tabindex="-1" autocomplete="off"></div>
${f.note ? `<p class="form-note field-wide" id="f-note">${inline(f.note)}</p>\n` : ''}<div class="field-wide"><button class="btn btn-primary" type="submit">${esc(f.submit_label || 'Send message')}</button></div>
<p class="form-status field-wide" role="status" aria-live="polite"></p>
</form>` : '';
    return `<section class="sec contact tone-${s.tone || 'plain'}" aria-labelledby="${id}">
<div class="wrap${showForm ? ' contact-in' : ' narrow'}">
<div>${head(s, id)}${s.text ? md(s.text) : ''}${info}</div>
${form}
</div>
</section>`;
  },
  events(s) {
    const id = `s${++sectionCount}`;
    const today = new Date().toISOString().slice(0, 10);
    const fmt = (d) => { const x = new Date(`${d}T12:00:00Z`); return isNaN(x) ? esc(d) : x.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: x.getUTCFullYear() !== new Date().getUTCFullYear() ? 'numeric' : undefined, timeZone: 'UTC' }); };
    // Past events are dropped at build time and hidden in the browser (js/site.js), so the list stays current between deploys.
    const items = (s.items || []).filter((e) => e.title && e.date && (s.show_past || (e.end_date || e.date) >= today))
      .sort((a, b) => (a.date < b.date ? -1 : 1)).map((e) => {
        const x = new Date(`${e.date}T12:00:00Z`);
        const badge = isNaN(x) ? '' : `<p class="event-date" aria-hidden="true"><span>${x.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })}</span><strong>${x.getUTCDate()}</strong></p>`;
        const when = [fmt(e.date) + (e.end_date && e.end_date !== e.date ? ` – ${fmt(e.end_date)}` : ''), e.time].filter(Boolean).map(esc).join(' · ');
        return `<li class="event"${s.show_past ? '' : ` data-end="${esc(e.end_date || e.date)}"`}>
${badge}<div class="event-body">
<h3 class="h3">${esc(e.title)}</h3>
<p class="event-meta">${when}${e.location ? `<span class="event-loc">${esc(e.location)}</span>` : ''}</p>
${e.text ? md(e.text) : ''}
${e.link && safeUrl(e.link.url) ? `<a class="card-link" href="${esc(safeUrl(e.link.url))}"${linkAttrs(e.link.url)}>${esc(e.link.label || 'Details')}<span aria-hidden="true"> →</span></a>` : ''}
</div>
</li>`;
      }).join('\n');
    return `<section class="sec events tone-${s.tone || 'plain'}" aria-labelledby="${id}">
<div class="wrap">
<div class="sec-head">${head(s, id)}${s.intro ? md(s.intro) : ''}</div>
<ul class="event-list" data-events>
${items}
</ul>
<div class="events-empty"${items ? ' hidden' : ''}>${md(s.empty_text || 'Nothing scheduled right now. Check back soon.')}</div>
</div>
</section>`;
  },
  stats(s) {
    const id = `s${++sectionCount}`;
    const items = (s.items || []).filter((x) => x.number).map((x) => `<div class="stat"><dt>${esc(x.label)}</dt><dd>${esc(x.number)}</dd></div>`).join('\n');
    return items ? `<section class="sec stats tone-${s.tone || 'plain'}" aria-labelledby="${id}">
<div class="wrap">
<div class="sec-head">${head(s, id) || `<h2 class="visually-hidden" id="${id}">By the numbers</h2>`}${s.intro ? md(s.intro) : ''}</div>
<dl class="stat-grid" data-reveal>
${items}
</dl>
</div>
</section>` : '';
  },
  logos(s) {
    const id = `s${++sectionCount}`;
    const items = (s.items || []).filter((x) => x.name || x.image).map((x) => {
      const inner = x.image ? img(x.image, x.name, 'logo-img') : `<span class="logo-name">${esc(x.name)}</span>`;
      const href = safeUrl(x.url);
      return `<li>${href ? `<a href="${esc(href)}"${linkAttrs(href)}>${inner}</a>` : inner}</li>`;
    }).join('\n');
    return `<section class="sec logos tone-${s.tone || 'plain'}" aria-labelledby="${id}">
<div class="wrap">
<div class="sec-head">${head(s, id)}${s.intro ? md(s.intro) : ''}</div>
<ul class="logo-grid">
${items}
</ul>
</div>
</section>`;
  },
  newsletter(s) {
    const id = `s${++sectionCount}`;
    const action = safeUrl(s.form_action);
    const body = action
      ? `<form class="newsletter-form" action="${esc(action)}" method="POST" target="_blank">
<label class="visually-hidden" for="nl-email-${id}">Email address</label>
<input id="nl-email-${id}" type="email" name="${esc(s.email_field || 'email')}" autocomplete="email" placeholder="you@example.com" required>
<button class="btn btn-primary" type="submit">${esc(s.button_label || 'Subscribe')}</button>
</form>`
      : `<div class="actions">${button(s.button)}</div>`;
    return `<section class="sec newsletter tone-${s.tone || 'tinted'}" aria-labelledby="${id}">
<div class="wrap newsletter-in" data-reveal>
<div>${head(s, id)}${s.text ? md(s.text) : ''}</div>
<div>${body}${s.note ? `<p class="form-note">${inline(s.note)}</p>` : ''}</div>
</div>
</section>`;
  },
  not_found(s) {
    return `<section class="sec page-head">
<div class="wrap narrow">
<h1 class="display">${esc(s.heading || 'Page not found')}</h1>
${md(s.text || 'That page doesn’t exist or has moved.')}
<div class="actions">${button({ label: s.button_label || 'Go to the homepage', url: '/' })}</div>
</div>
</section>`;
  },
};

// ---------- Shared parts ----------
const pages = site.pages || [];
function headPart(page, c) {
  const meta = c.meta || {};
  const title = meta.title || (page.path === '/' ? `${site.name}${site.tagline ? ` — ${site.tagline}` : ''}` : `${page.nav || page.title || ''} — ${site.name}`);
  const desc = meta.description || site.description || '';
  const url = baseUrl + (page.path === '/' ? '/' : page.path);
  const og = site.og_image ? (site.og_image.startsWith('http') ? site.og_image : baseUrl + site.og_image) : '';
  const fonts = site.fonts && site.fonts.google_url;
  const addr = biz.address || {};
  const ld = page.path === '/' ? {
    '@context': 'https://schema.org',
    '@type': site.schema_type || 'LocalBusiness',
    name: site.legal_name || site.name,
    url: baseUrl || undefined,
    image: og || undefined,
    description: site.description || undefined,
    telephone: biz.phone || undefined,
    email: biz.email || undefined,
    areaServed: biz.service_area || undefined,
    address: addr.city ? { '@type': 'PostalAddress', streetAddress: addr.street || undefined, addressLocality: addr.city, addressRegion: addr.region || undefined, postalCode: addr.postal || undefined, addressCountry: addr.country || 'US' } : undefined,
    sameAs: (biz.social || []).map((x) => x.url).filter(Boolean),
  } : null;
  return [
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${esc(title)}</title>`,
    desc && `<meta name="description" content="${esc(desc)}">`,
    page.noindex && '<meta name="robots" content="noindex">',
    site.theme_color && `<meta name="theme-color" content="${esc(site.theme_color)}">`,
    '<meta property="og:type" content="website">',
    `<meta property="og:site_name" content="${esc(site.name)}">`,
    `<meta property="og:title" content="${esc(title)}">`,
    desc && `<meta property="og:description" content="${esc(desc)}">`,
    baseUrl && !page.noindex && `<link rel="canonical" href="${esc(url)}">`,
    baseUrl && `<meta property="og:url" content="${esc(url)}">`,
    og && `<meta property="og:image" content="${esc(og)}">`,
    og && '<meta name="twitter:card" content="summary_large_image">',
    `<link rel="icon" href="${esc(site.favicon || '/assets/favicon.svg')}">`,
    site.apple_touch_icon && `<link rel="apple-touch-icon" href="${esc(site.apple_touch_icon)}">`,
    fonts && '<link rel="preconnect" href="https://fonts.googleapis.com">',
    fonts && '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>',
    fonts && `<link rel="stylesheet" href="${esc(fonts)}">`,
    '<link rel="stylesheet" href="/css/tokens.css">',
    '<link rel="stylesheet" href="/css/base.css">',
    '<link rel="stylesheet" href="/css/custom.css">',
    '<script src="/js/site.js" defer></script>',
    site.analytics_snippet || '',
    ld && `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`,
  ].filter(Boolean).join('\n');
}

function headerPart(page) {
  const navPages = pages.filter((p) => p.nav);
  const brand = site.logo
    ? `<img class="brand-logo" src="${esc(site.logo)}" alt="${esc(site.name)}"${site.logo_width ? ` width="${site.logo_width}"` : ''}${site.logo_height ? ` height="${site.logo_height}"` : ''}>`
    : `<span class="brand-name">${esc(site.name)}</span>`;
  const links = navPages.map((p) => `<a href="${esc(p.path)}"${p.path === page.path ? ' aria-current="page"' : ''}>${esc(p.nav)}</a>`).join('\n');
  const cta = site.header_cta && site.header_cta.label ? button(site.header_cta, 'btn-primary btn-sm') : '';
  return `<header class="nav">
<div class="wrap nav-in">
<a class="brand" href="/">${brand}</a>
<button class="nav-toggle" type="button" aria-expanded="false" aria-controls="nav-menu"><span class="visually-hidden">Menu</span><span class="bars" aria-hidden="true"></span></button>
<div class="nav-menu" id="nav-menu">
<nav class="nav-links" aria-label="Main">
${links}
</nav>
${biz.phone && site.header_phone !== false ? `<a class="nav-phone" href="${telHref(biz.phone)}">${esc(biz.phone)}</a>\n` : ''}${cta}
</div>
</div>
</header>`;
}

function footerPart() {
  const addr = biz.address || {};
  const addrLine = [addr.street, [addr.city, addr.region].filter(Boolean).join(', ')].filter(Boolean).join(', ');
  const social = (biz.social || []).filter((x) => safeUrl(x.url)).map((x) => `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.label)}</a>`).join('\n');
  const navPages = pages.filter((p) => p.nav);
  const year = new Date().getFullYear();
  return `<footer class="footer">
<div class="wrap footer-in">
<div class="footer-brand">
<p class="footer-name">${esc(site.legal_name || site.name)}</p>
${site.tagline ? `<p>${esc(site.tagline)}</p>\n` : ''}</div>
<div class="footer-contact">
${biz.phone ? `<a href="${telHref(biz.phone)}">${esc(biz.phone)}</a>\n` : ''}${biz.email ? `<a href="mailto:${esc(biz.email)}">${esc(biz.email)}</a>\n` : ''}${addrLine ? `<span>${esc(addrLine)}</span>\n` : ''}${biz.service_area ? `<span>Serving ${esc(biz.service_area)}</span>\n` : ''}</div>
<nav class="footer-links" aria-label="Footer">
${navPages.map((p) => `<a href="${esc(p.path)}">${esc(p.nav)}</a>`).join('\n')}
${social}
</nav>
</div>
<div class="wrap footer-legal">
<span>© ${year} ${esc(site.legal_name || site.name)}${biz.license ? ` · ${esc(biz.license)}` : ''}</span>
${site.credit && site.credit.label && safeUrl(site.credit.url) ? `<a class="credit" href="${esc(site.credit.url)}" target="_blank" rel="noopener">${esc(site.credit.label)}</a>` : ''}
</div>
</footer>${site.has_lightbox !== false ? `
<dialog class="lightbox" id="lightbox" aria-label="Photo viewer">
<div class="lb-bar"><p class="lb-count" aria-live="polite"></p><button type="button" class="lb-close" aria-label="Close">×</button></div>
<div class="lb-stage"><button type="button" class="lb-prev" aria-label="Previous photo">‹</button><div class="lb-photo"></div><button type="button" class="lb-next" aria-label="Next photo">›</button></div>
</dialog>` : ''}`;
}

// ---------- Build pages ----------
const built = [];
for (const page of pages) {
  if (!page.file || !page.content) throw new Error(`Page ${JSON.stringify(page)} needs "file" and "content" in site.json`);
  const c = existsSync(join(root, page.content)) ? json(page.content) : { sections: [] };
  sectionCount = 0;
  const sections = (c.sections || []).filter((s) => s && s.hidden !== true).map((s) => {
    const fn = R[s.type];
    if (!fn) throw new Error(`Unknown section type "${s.type}" in ${page.content}`);
    return fn(s);
  }).filter(Boolean).join('\n');
  let html = existsSync(join(root, page.file)) ? read(page.file) : SHELL;
  html = replaceBlock(html, 'head', headPart(page, c), page.file);
  html = replaceBlock(html, 'header', headerPart(page), page.file);
  html = replaceBlock(html, 'sections', sections, page.file);
  html = replaceBlock(html, 'footer', footerPart(), page.file);
  write(page.file, html);
  built.push(page.file);
}

// ---------- sitemap.xml + robots.txt ----------
if (baseUrl) {
  const urls = pages.filter((p) => !p.noindex).map((p) => `  <url><loc>${esc(baseUrl + (p.path === '/' ? '/' : p.path))}</loc></url>`).join('\n');
  write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
}
write('robots.txt', `User-agent: *\nDisallow: /admin/\n${baseUrl ? `Sitemap: ${baseUrl}/sitemap.xml\n` : ''}`);

// ---------- admin/config.yml (Decap CMS) ----------
// JSON is valid YAML, so the editor config is generated straight from site.json.
const str = (name, label, o = {}) => ({ name, label, widget: 'string', required: false, ...o });
const txt = (name, label, o = {}) => ({ name, label, widget: 'text', required: false, ...o });
const image = (name, label, o = {}) => ({ name, label, widget: 'image', required: false, ...o });
const link = (name, label) => ({ name, label, widget: 'object', required: false, collapsed: true, fields: [str('label', 'Button text'), str('url', 'Link (page like /contact, or a full web address)')] });
const tone = (dflt = 'plain') => ({ name: 'tone', label: 'Background', widget: 'select', required: false, default: dflt, options: [{ label: 'Plain', value: 'plain' }, { label: 'Tinted', value: 'tinted' }, { label: 'Accent colour', value: 'accent' }] });
const hide = { name: 'hidden', label: 'Hide this section', widget: 'boolean', required: false, default: false };
const MD_HINT = 'Leave a blank line between paragraphs. **bold**, [link text](https://…) and lines starting with "- " for a list.';
const SECTION_FIELDS = [
  { name: 'hero', label: 'Hero (top of page)', fields: [str('eyebrow', 'Small label above heading'), str('heading', 'Heading', { required: true }), txt('text', 'Intro text', { hint: MD_HINT }), image('image', 'Image'), str('image_alt', 'Image description'), link('primary', 'Main button'), link('secondary', 'Second button'), tone()] },
  { name: 'page_title', label: 'Page title', fields: [str('eyebrow', 'Small label above heading'), str('heading', 'Heading', { required: true }), txt('text', 'Intro text', { hint: MD_HINT }), tone()] },
  { name: 'text', label: 'Text (with optional image)', fields: [str('eyebrow', 'Small label above heading'), str('heading', 'Heading'), txt('body', 'Text', { hint: MD_HINT }), image('image', 'Image'), str('image_alt', 'Image description'), { name: 'image_side', label: 'Image side', widget: 'select', options: ['right', 'left'], default: 'right', required: false }, link('button', 'Button'), tone()] },
  { name: 'cards', label: 'Cards (services, offerings…)', fields: [str('eyebrow', 'Small label above heading'), str('heading', 'Heading'), txt('intro', 'Intro text'), { name: 'items', label: 'Cards', label_singular: 'card', widget: 'list', summary: '{{fields.title}}', fields: [str('title', 'Title'), txt('text', 'Text', { hint: MD_HINT }), image('image', 'Image'), str('image_alt', 'Image description'), link('link', 'Link')] }, tone()] },
  { name: 'people', label: 'People / team', fields: [str('eyebrow', 'Small label above heading'), str('heading', 'Heading'), { name: 'items', label: 'People', label_singular: 'person', widget: 'list', summary: '{{fields.name}}', fields: [str('name', 'Name'), str('role', 'Role or credentials'), txt('bio', 'Bio', { hint: MD_HINT }), image('photo', 'Photo'), str('photo_alt', 'Photo description')] }, tone()] },
  { name: 'testimonials', label: 'Testimonials', fields: [str('eyebrow', 'Small label above heading'), str('heading', 'Heading'), { name: 'items', label: 'Quotes', label_singular: 'quote', widget: 'list', summary: '{{fields.name}}', fields: [txt('quote', 'Quote', { hint: 'Quotation marks are added automatically.' }), str('name', 'Name'), str('detail', 'Detail, e.g. "Kitchen remodel, NW Bend"')] }, tone('tinted')] },
  { name: 'faq', label: 'Questions & answers', fields: [str('eyebrow', 'Small label above heading'), str('heading', 'Heading'), { name: 'items', label: 'Questions', label_singular: 'question', widget: 'list', summary: '{{fields.question}}', fields: [str('question', 'Question'), txt('answer', 'Answer', { hint: MD_HINT })] }, tone()] },
  { name: 'gallery', label: 'Photo gallery', fields: [str('eyebrow', 'Small label above heading'), str('heading', 'Heading'), txt('intro', 'Intro text'), { name: 'photos', label: 'Photos', label_singular: 'photo', widget: 'list', summary: '{{fields.alt}}', fields: [image('image', 'Photo', { required: true }), str('alt', 'Photo description'), str('caption', 'Caption (optional)')] }, tone()] },
  { name: 'cta', label: 'Call to action band', fields: [str('heading', 'Heading'), txt('text', 'Text'), link('button', 'Button'), link('secondary', 'Second button'), tone('accent')] },
  { name: 'booking', label: 'Booking', fields: [str('heading', 'Heading'), txt('text', 'Text', { hint: MD_HINT }), link('button', 'Booking button'), str('embed_url', 'Booking page to embed (optional)', { hint: 'Only if your booking tool provides an embeddable page.' }), tone()] },
  { name: 'contact', label: 'Contact details + form', fields: [str('eyebrow', 'Small label above heading'), str('heading', 'Heading'), txt('text', 'Text', { hint: MD_HINT }), { name: 'show_form', label: 'Show the contact form', widget: 'boolean', default: true, required: false }, { name: 'show_hours', label: 'Show the hours', widget: 'boolean', default: true, required: false }, { name: 'show_address', label: 'Show the address', widget: 'boolean', default: true, required: false }, str('map_embed_url', 'Google Maps embed link (optional)'), tone()] },
  { name: 'events', label: 'Events', fields: [str('eyebrow', 'Small label above heading'), str('heading', 'Heading'), txt('intro', 'Intro text'), { name: 'items', label: 'Events', label_singular: 'event', widget: 'list', summary: '{{fields.date}}: {{fields.title}}', fields: [str('title', 'Event name', { required: true }), { name: 'date', label: 'Date', widget: 'datetime', time_format: false, date_format: 'MMM D, YYYY', format: 'YYYY-MM-DD', required: true }, { name: 'end_date', label: 'End date (multi-day events)', widget: 'datetime', time_format: false, date_format: 'MMM D, YYYY', format: 'YYYY-MM-DD', required: false }, str('time', 'Time, e.g. 9am–1pm'), str('location', 'Location'), txt('text', 'Description', { hint: MD_HINT }), link('link', 'Link (sign-up, details)')] }, txt('empty_text', 'Text when nothing is scheduled'), { name: 'show_past', label: 'Keep past events listed', widget: 'boolean', default: false, required: false }, tone()] },
  { name: 'stats', label: 'Numbers / impact', fields: [str('eyebrow', 'Small label above heading'), str('heading', 'Heading'), txt('intro', 'Intro text'), { name: 'items', label: 'Numbers', label_singular: 'number', widget: 'list', summary: '{{fields.number}} {{fields.label}}', fields: [str('number', 'Number, e.g. 1,200+'), str('label', 'What it counts, e.g. bolts replaced')] }, tone()] },
  { name: 'logos', label: 'Logos (sponsors, partners)', fields: [str('eyebrow', 'Small label above heading'), str('heading', 'Heading'), txt('intro', 'Intro text'), { name: 'items', label: 'Logos', label_singular: 'logo', widget: 'list', summary: '{{fields.name}}', fields: [str('name', 'Name', { required: true }), image('image', 'Logo image (optional: the name shows without one)'), str('url', 'Website')] }, tone()] },
  { name: 'newsletter', label: 'Newsletter sign-up', fields: [str('heading', 'Heading'), txt('text', 'Text'), str('form_action', 'Sign-up form address', { hint: 'From Mailchimp, Buttondown etc. Leave empty to show a button instead.' }), str('email_field', 'Email field name', { hint: 'Mailchimp: EMAIL. Buttondown: email.' }), str('button_label', 'Button text'), link('button', 'Button (used when there is no form address)'), str('note', 'Small print'), tone('tinted')] },
  { name: 'not_found', label: '"Page not found" message', fields: [str('heading', 'Heading'), txt('text', 'Text'), str('button_label', 'Button text')] },
].map((t) => ({ ...t, widget: 'object', fields: [...t.fields, hide] }));

if (site.cms && site.cms.repo) {
  const cms = site.cms;
  const config = {
    backend: {
      name: 'github', repo: cms.repo, branch: cms.branch || 'main',
      base_url: cms.auth_base_url || 'https://pmcdill-site-auth.vercel.app', auth_endpoint: 'auth',
      commit_messages: { update: 'Update {{slug}} (via site editor)', uploadMedia: 'Upload {{path}} (via site editor)', deleteMedia: 'Delete {{path}} (via site editor)' },
    },
    site_url: baseUrl || undefined, display_url: baseUrl || undefined,
    logo_url: site.apple_touch_icon || undefined,
    media_folder: 'assets/uploads', public_folder: '/assets/uploads',
    collections: [
      { name: 'business', label: 'Business info', editor: { preview: false }, files: [{
        name: 'business', label: 'Contact details, hours & links', file: 'content/business.json', fields: [
          str('phone', 'Phone'), str('email', 'Email'),
          { name: 'address', label: 'Address', widget: 'object', required: false, fields: [str('street', 'Street'), str('city', 'City'), str('region', 'State'), str('postal', 'ZIP')] },
          str('service_area', 'Area you serve'), str('license', 'License or credentials line (footer)'),
          str('booking_url', 'Online booking link'),
          { name: 'hours', label: 'Hours', label_singular: 'row', widget: 'list', required: false, summary: '{{fields.days}}: {{fields.time}}', fields: [str('days', 'Days, e.g. Mon–Fri'), str('time', 'Time, e.g. 9am–5pm')] },
          { name: 'social', label: 'Social links', label_singular: 'link', widget: 'list', required: false, summary: '{{fields.label}}', fields: [str('label', 'Name, e.g. Instagram'), str('url', 'Web address')] },
        ] }] },
      { name: 'pages', label: 'Pages', editor: { preview: false }, files: pages.filter((p) => p.editable !== false).map((p) => ({
        name: slug(p.file.replace(/\.html$/, '')) || 'home', label: p.nav || p.title || p.file, file: p.content, fields: [
          { name: 'meta', label: 'Search & sharing', widget: 'object', collapsed: true, required: false, fields: [str('title', 'Browser tab / Google title', { hint: 'About 50–60 characters. Leave empty for the default.' }), txt('description', 'Google description', { hint: 'About 150 characters.' })] },
          { name: 'sections', label: 'Sections', label_singular: 'section', widget: 'list', summary: '{{fields.heading}}', types: SECTION_FIELDS.filter((t) => (cms.section_types || SECTION_FIELDS.map((x) => x.name)).includes(t.name)) },
        ] })) },
    ],
  };
  write('admin/config.yml', '# Generated by scripts/build.mjs from site.json. Edit site.json or build.mjs, not this file.\n' + JSON.stringify(config, null, 2) + '\n');
}

console.log(`Built ${built.join(', ')}${baseUrl ? ', sitemap.xml' : ''}, robots.txt${site.cms && site.cms.repo ? ', admin/config.yml' : ''}`);

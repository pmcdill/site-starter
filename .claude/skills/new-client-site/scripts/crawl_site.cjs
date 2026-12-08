#!/usr/bin/env node
// Crawls a client's existing website and saves what's needed to rebuild it:
// page text and headings, images (with alt text and size), contact details, social links,
// embeds (booking, maps), forms, brand colours and fonts, logo candidates and screenshots.
//
//   node crawl_site.cjs https://example.com OUT_DIR [--max-pages 25] [--download-images]
//
// Uses Playwright (a real browser) so JavaScript-built sites (Wix, Squarespace, Weebly) come back
// with their content. Falls back to plain HTTP fetches if Playwright isn't installed; that misses
// JS-rendered content, so check the result. Writes into OUT_DIR:
//   crawl.json     everything, structured
//   content.md     readable digest: one section per page, site-wide text listed once
//   images.json    every content image (absolute URL, alt, size, pages it appears on)
//   shots/         screenshots (desktop full page for each page, mobile for the homepage)
//   images/        the images themselves, with --download-images
'use strict';
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const start = args[0];
const out = args[1];
if (!start || !out || !/^https?:\/\//.test(start)) {
  console.error('Usage: node crawl_site.cjs https://example.com OUT_DIR [--max-pages 25] [--download-images]');
  process.exit(1);
}
const maxPages = +(args[args.indexOf('--max-pages') + 1] || 0) || 25;
const download = args.includes('--download-images');
fs.mkdirSync(path.join(out, 'shots'), { recursive: true });

const origin = new URL(start).origin;
const host = new URL(start).hostname.replace(/^www\./, '');
const SKIP_EXT = /\.(pdf|jpe?g|png|gif|webp|svg|zip|docx?|xlsx?|mp4|mp3|ics)$/i;
const SOCIAL = /(facebook|instagram|linkedin|twitter|x\.com|youtube|tiktok|pinterest|yelp|nextdoor|houzz|google\.com\/maps|g\.page|psychologytoday)/i;
const BOOKING = /(simplepractice|therapynotes|janeapp|calendly|acuityscheduling|squareup|square\.site|vagaro|mindbodyonline|fresha|setmore|zocdoc|headway|alma|jobtread|housecall|jobber|cal\.com)/i;

function norm(u) {
  try {
    const x = new URL(u, origin);
    x.hash = '';
    if (x.hostname.replace(/^www\./, '') !== host) return null;
    if (SKIP_EXT.test(x.pathname)) return null;
    x.search = '';
    let s = x.origin.replace('://www.', '://') + x.pathname.replace(/\/+$/, '');
    return s || x.origin;
  } catch { return null; }
}

// Runs in the page: collects content and brand data from the rendered DOM.
function extract() {
  const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const clean = (t) => (t || '').replace(/\s+/g, ' ').trim();
  const abs = (u) => { try { return new URL(u, location.href).href; } catch { return u; } };
  const region = (el) => el.closest('header, nav, [role=banner], [role=navigation]') ? 'header' : el.closest('footer, [role=contentinfo]') ? 'footer' : 'main';
  const blocks = [];
  document.querySelectorAll('h1, h2, h3, h4, p, li, blockquote, dt, dd, address, td').forEach((el) => {
    if (!vis(el)) return;
    if (el.matches('li') && el.querySelector('p, li')) return;
    if (el.closest('p, blockquote') && el.tagName !== 'P' && !el.matches('blockquote')) return;
    const t = clean(el.innerText);
    if (!t || t.length < 2) return;
    blocks.push({ tag: el.tagName.toLowerCase(), text: t, region: region(el) });
  });
  const images = [];
  document.querySelectorAll('img').forEach((im) => {
    const src = im.currentSrc || im.src || im.getAttribute('data-src');
    if (!src || src.startsWith('data:')) return;
    const w = im.naturalWidth, h = im.naturalHeight;
    images.push({ src: abs(src), alt: clean(im.alt), width: w, height: h, region: region(im), logoHint: /logo/i.test(`${im.className} ${im.alt} ${src} ${im.id}`) });
  });
  document.querySelectorAll('*').forEach((el) => { // CSS background images on large blocks (hero banners)
    const bg = getComputedStyle(el).backgroundImage;
    const m = bg && bg.match(/url\(["']?([^"')]+)["']?\)/);
    if (!m || m[1].startsWith('data:')) return;
    const r = el.getBoundingClientRect();
    if (r.width > 300 && r.height > 150) images.push({ src: abs(m[1]), alt: '', width: Math.round(r.width), height: Math.round(r.height), region: region(el), background: true });
  });
  const links = [...document.querySelectorAll('a[href]')].map((a) => ({ href: a.href, text: clean(a.innerText) || a.getAttribute('aria-label') || '' }));
  const iframes = [...document.querySelectorAll('iframe[src]')].map((f) => f.src);
  const forms = [...document.querySelectorAll('form')].map((f) => ({ action: f.action, fields: [...f.querySelectorAll('input, textarea, select')].filter((x) => x.type !== 'hidden').map((x) => x.name || x.id || x.type) }));
  // Brand: colours weighted by visible area, fonts by text length
  const colors = {}, fonts = {};
  const add = (map, k, w) => { if (k) map[k] = (map[k] || 0) + w; };
  document.querySelectorAll('body, body *').forEach((el) => {
    if (!vis(el)) return;
    const cs = getComputedStyle(el), r = el.getBoundingClientRect();
    const area = Math.min(r.width * r.height, 2e6);
    if (cs.backgroundColor && !/rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor)) add(colors, 'bg ' + cs.backgroundColor, area);
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join('');
    if (own) {
      add(colors, 'text ' + cs.color, own.length);
      const kind = /^H[1-3]$/.test(el.tagName) ? 'heading' : el.closest('a, button') ? 'link/button' : 'body';
      add(fonts, `${kind} | ${cs.fontFamily.split(',')[0].replace(/["']/g, '').trim()} | ${cs.fontWeight}`, own.length);
    }
    if (el.matches('a, button, [class*=btn], [class*=button]')) add(colors, 'accent ' + cs.backgroundColor, 5000);
  });
  const ld = [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent).slice(0, 5);
  const meta = (n) => (document.querySelector(`meta[name="${n}"], meta[property="${n}"]`) || {}).content || '';
  return {
    title: document.title, description: meta('description'), ogImage: meta('og:image'), generator: meta('generator'),
    favicon: (document.querySelector('link[rel*="icon"]') || {}).href || '',
    html: document.documentElement.outerHTML.slice(0, 4000),
    blocks, images, links, iframes, forms, colors, fonts, ld,
  };
}

async function withPlaywright() {
  let chromium;
  try { ({ chromium } = require('playwright')); } catch { return null; }
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, userAgent: 'Mozilla/5.0 (site migration crawl)' });
  return {
    async visit(url, i) {
      const page = await ctx.newPage();
      try {
        const res = await page.goto(url, { waitUntil: 'networkidle', timeout: 45000 }).catch(() => page.goto(url, { waitUntil: 'load', timeout: 45000 }));
        // Scroll to trigger lazy-loaded images
        await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); } window.scrollTo(0, 0); });
        await page.waitForTimeout(600);
        const data = await page.evaluate(extract);
        data.status = res ? res.status() : 0;
        data.finalUrl = page.url();
        const name = String(i).padStart(2, '0') + '-' + (new URL(url).pathname.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'home');
        await page.screenshot({ path: path.join(out, 'shots', name + '.png'), fullPage: true }).catch(() => {});
        if (i === 0) {
          await page.setViewportSize({ width: 390, height: 844 });
          await page.waitForTimeout(400);
          await page.screenshot({ path: path.join(out, 'shots', name + '-mobile.png'), fullPage: true }).catch(() => {});
        }
        return data;
      } finally { await page.close(); }
    },
    close: () => browser.close(),
    mode: 'browser',
  };
}

function withFetch() {
  const strip = (s) => s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, '’').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
  return {
    async visit(url) {
      const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (site migration crawl)' } });
      const html = await r.text();
      const body = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, '');
      const blocks = [...body.matchAll(/<(h[1-4]|p|li|blockquote)[^>]*>([\s\S]*?)<\/\1>/gi)].map((m) => ({ tag: m[1].toLowerCase(), text: strip(m[2]), region: 'main' })).filter((b) => b.text.length > 1);
      const abs = (u) => { try { return new URL(u, url).href; } catch { return u; } };
      const attr = (tag, a) => { const m = tag.match(new RegExp(`${a}=["']([^"']*)["']`, 'i')); return m ? m[1] : ''; };
      const images = [...html.matchAll(/<img[^>]*>/gi)].map((m) => ({ src: abs(attr(m[0], 'src') || attr(m[0], 'data-src')), alt: attr(m[0], 'alt'), width: +attr(m[0], 'width') || 0, height: +attr(m[0], 'height') || 0, region: 'main', logoHint: /logo/i.test(m[0]) })).filter((x) => x.src && !x.src.startsWith('data:'));
      const links = [...html.matchAll(/<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)].map((m) => ({ href: abs(m[1]), text: strip(m[2]) }));
      const meta = (n) => { const m = html.match(new RegExp(`<meta[^>]*(?:name|property)=["']${n}["'][^>]*content=["']([^"']*)["']`, 'i')); return m ? m[1] : ''; };
      return {
        status: r.status, finalUrl: r.url, title: strip((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || ''),
        description: meta('description'), ogImage: meta('og:image'), generator: meta('generator'), favicon: '',
        html: html.slice(0, 4000), blocks, images, links,
        iframes: [...html.matchAll(/<iframe[^>]*src=["']([^"']+)["']/gi)].map((m) => abs(m[1])),
        forms: [], colors: {}, fonts: {}, ld: [...html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]),
      };
    },
    close: async () => {},
    mode: 'fetch (no JavaScript: JS-built sites may come back nearly empty)',
  };
}

function platformOf(pages) {
  const h = pages.map((p) => `${p.generator} ${p.html}`).join(' ').toLowerCase();
  if (/wix\.com|wixstatic/.test(h)) return 'Wix';
  if (/squarespace/.test(h)) return 'Squarespace';
  if (/weebly/.test(h)) return 'Weebly';
  if (/godaddy|websites\.godaddy|img1\.wsimg/.test(h)) return 'GoDaddy Website Builder';
  if (/wp-content|wordpress/.test(h)) return 'WordPress';
  if (/shopify/.test(h)) return 'Shopify';
  if (/webflow/.test(h)) return 'Webflow';
  return 'unknown';
}

const rgbToHex = (s) => {
  const m = s.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/);
  if (!m || (m[4] !== undefined && +m[4] < 0.5)) return null;
  return '#' + [m[1], m[2], m[3]].map((n) => (+n).toString(16).padStart(2, '0')).join('');
};

(async () => {
  const engine = (await withPlaywright()) || withFetch();
  console.log(`Crawling ${start} with ${engine.mode}, up to ${maxPages} pages`);
  const queue = [norm(start) || start], seen = new Set(queue), pages = [];
  while (queue.length && pages.length < maxPages) {
    const url = queue.shift();
    try {
      const d = await engine.visit(url, pages.length);
      d.url = url;
      pages.push(d);
      console.log(`  ${d.status} ${url}  (${d.blocks.length} text blocks, ${d.images.length} images)`);
      for (const l of d.links) { const n = norm(l.href); if (n && !seen.has(n)) { seen.add(n); queue.push(n); } }
    } catch (e) { console.log(`  ✗ ${url}: ${e.message}`); }
  }
  await engine.close();
  if (!pages.length) { console.error('Nothing could be fetched.'); process.exit(1); }

  // Text that appears on most pages (nav, footer, banners) is site-wide; list it once.
  const freq = {};
  for (const p of pages) for (const t of new Set(p.blocks.map((b) => b.text))) freq[t] = (freq[t] || 0) + 1;
  const siteWideMin = Math.max(2, Math.ceil(pages.length * 0.6));
  const siteWide = Object.keys(freq).filter((t) => pages.length > 1 && freq[t] >= siteWideMin);

  // Contacts, socials, booking, embeds
  const all = pages.flatMap((p) => p.links);
  const uniq = (a) => [...new Set(a.filter(Boolean))];
  const allText = pages.flatMap((p) => p.blocks.map((b) => b.text)).join('\n');
  const contacts = {
    phones: uniq([...all.filter((l) => l.href.startsWith('tel:')).map((l) => decodeURIComponent(l.href.slice(4))), ...(allText.match(/\(?\b\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b/g) || [])]),
    emails: uniq([...all.filter((l) => l.href.startsWith('mailto:')).map((l) => decodeURIComponent(l.href.slice(7).split('?')[0])), ...(allText.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) || [])]),
    social: uniq(all.map((l) => l.href).filter((h) => SOCIAL.test(h))),
    booking: uniq([...all.map((l) => l.href), ...pages.flatMap((p) => p.iframes)].filter((h) => BOOKING.test(h))),
    embeds: uniq(pages.flatMap((p) => p.iframes)),
    forms: pages.flatMap((p) => p.forms.map((f) => ({ page: p.url, ...f }))),
    addressCandidates: uniq((allText.match(/\d{2,6}\s+[\w .]+(?:St|Street|Ave|Avenue|Rd|Road|Blvd|Dr|Drive|Ln|Lane|Way|Ct|Pl|Hwy|Suite|Ste)\b[^\n]{0,60}/g) || []).map((s) => s.trim())).slice(0, 10),
  };

  // Images: merge across pages, drop tiny ones and tracking pixels
  const imgMap = new Map();
  for (const p of pages) for (const im of p.images) {
    if ((im.width && im.width < 120) && !im.logoHint) continue;
    const key = im.src.replace(/\/v1\/fill\/[^/]+/, '').split('?')[0];
    const e = imgMap.get(key) || { ...im, pages: [] };
    if (!e.pages.includes(p.url)) e.pages.push(p.url);
    if (!e.alt && im.alt) e.alt = im.alt;
    if ((im.width || 0) > (e.width || 0)) Object.assign(e, { src: im.src, width: im.width, height: im.height });
    imgMap.set(key, e);
  }
  const images = [...imgMap.values()].sort((a, b) => (b.width * b.height) - (a.width * a.height));
  const logos = images.filter((i) => i.logoHint || i.region === 'header').slice(0, 5).map((i) => i.src);

  // Brand palette + fonts, merged across pages
  const colorScores = {}, fontScores = {};
  for (const p of pages) {
    for (const [k, v] of Object.entries(p.colors)) { const [kind, ...rest] = k.split(' '); const hex = rgbToHex(rest.join(' ')); if (hex) colorScores[`${kind} ${hex}`] = (colorScores[`${kind} ${hex}`] || 0) + v; }
    for (const [k, v] of Object.entries(p.fonts)) fontScores[k] = (fontScores[k] || 0) + v;
  }
  const top = (obj, prefix, n) => Object.entries(obj).filter(([k]) => k.startsWith(prefix)).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k.slice(prefix.length));
  const brand = {
    backgrounds: top(colorScores, 'bg ', 6), text: top(colorScores, 'text ', 5), buttons: top(colorScores, 'accent ', 5),
    fonts: Object.entries(fontScores).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k]) => k),
  };

  const platform = platformOf(pages);
  const result = {
    source: start, crawledAt: new Date().toISOString(), mode: engine.mode, platform,
    pages: pages.map((p) => ({ url: p.url, status: p.status, title: p.title, description: p.description,
      headings: p.blocks.filter((b) => /^h[1-4]$/.test(b.tag) && b.region === 'main').map((b) => `${b.tag}: ${b.text}`),
      text: p.blocks.filter((b) => b.region === 'main' && !siteWide.includes(b.text)).map((b) => (b.tag === 'li' ? '- ' : /^h\d$/.test(b.tag) ? '#'.repeat(+b.tag[1] + 1) + ' ' : '') + b.text) })),
    siteWideText: siteWide, contacts, brand, logos, favicon: pages[0].favicon, ogImage: pages[0].ogImage,
    structuredData: pages[0].ld, imageCount: images.length,
  };
  fs.writeFileSync(path.join(out, 'crawl.json'), JSON.stringify(result, null, 2));
  fs.writeFileSync(path.join(out, 'images.json'), JSON.stringify(images, null, 2));

  // Readable digest
  const md = [`# Content from ${start}`, '', `Crawled ${result.crawledAt} with ${engine.mode}. Platform: **${platform}**. ${pages.length} pages, ${images.length} images.`, ''];
  md.push('## Contact details found', '', `- Phones: ${contacts.phones.join(', ') || 'none'}`, `- Emails: ${contacts.emails.join(', ') || 'none'}`, `- Address candidates: ${contacts.addressCandidates.join(' | ') || 'none'}`, `- Social: ${contacts.social.join(', ') || 'none'}`, `- Booking/scheduling: ${contacts.booking.join(', ') || 'none'}`, `- Embeds: ${contacts.embeds.join(', ') || 'none'}`, `- Forms: ${contacts.forms.map((f) => `${f.page} → ${f.fields.join(', ')}`).join('; ') || 'none'}`, '');
  md.push('## Brand', '', `- Backgrounds: ${brand.backgrounds.join(', ')}`, `- Text: ${brand.text.join(', ')}`, `- Buttons/links: ${brand.buttons.join(', ')}`, `- Fonts (role | family | weight): ${brand.fonts.join('; ')}`, `- Logo candidates: ${logos.join(', ') || 'none'}`, '');
  md.push('## Site-wide text (header, footer, banners)', '', ...siteWide.map((t) => `- ${t}`), '');
  for (const p of result.pages) md.push(`## ${p.title || p.url}`, '', `URL: ${p.url}${p.description ? `  \nDescription: ${p.description}` : ''}`, '', ...p.text, '');
  fs.writeFileSync(path.join(out, 'content.md'), md.join('\n'));

  if (download) {
    fs.mkdirSync(path.join(out, 'images'), { recursive: true });
    let n = 0;
    for (const im of images.slice(0, 80)) {
      try {
        const r = await fetch(im.src);
        if (!r.ok) continue;
        const ext = (r.headers.get('content-type') || '').split('/')[1]?.split(';')[0].replace('jpeg', 'jpg') || 'jpg';
        const file = `${String(++n).padStart(2, '0')}-${(im.alt || 'image').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}.${ext}`;
        fs.writeFileSync(path.join(out, 'images', file), Buffer.from(await r.arrayBuffer()));
        im.file = file;
      } catch {}
    }
    fs.writeFileSync(path.join(out, 'images.json'), JSON.stringify(images, null, 2));
    console.log(`Downloaded ${n} images`);
  }
  console.log(`Done: ${pages.length} pages. See ${path.join(out, 'content.md')}`);
})();

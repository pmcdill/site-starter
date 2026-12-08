// CORE FILE: comes from pmcdill/site-starter.
//
// Pre-launch checks. Run:   node scripts/check.mjs            (placeholders are warnings)
//                           node scripts/check.mjs --launch   (placeholders are errors)
// Checks: [bracket] placeholders, setup values still unset, missing image descriptions and files,
// page titles/descriptions, and colour contrast of the tokens in css/tokens.css (WCAG 2.1 AA).
// Exits with code 1 if there are errors. No dependencies.

import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const launch = process.argv.includes('--launch');
const errors = [], warnings = [];
const err = (m) => errors.push(m), warn = (m) => warnings.push(m);

const site = JSON.parse(read('site.json'));
const contentFiles = ['content/business.json', ...(site.pages || []).map((p) => p.content)].filter((f) => existsSync(join(root, f)));

// ---------- Placeholders ----------
const PH = /\[[^\]\n]{1,200}\](?!\()/g;
function walk(v, path, file) {
  if (typeof v === 'string') {
    const m = v.match(PH);
    if (m) (launch ? err : warn)(`${file} → ${path}: placeholder ${m.slice(0, 2).join(', ')}`);
  } else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}[${i}]`, file));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, path ? `${path}.${k}` : k, file);
}
walk(site, '', 'site.json');
for (const f of contentFiles) walk(JSON.parse(read(f)), '', f);

// ---------- Setup ----------
if (!site.url || /example\.com|\[/.test(site.url)) err('site.json → url: set the real domain (https://…).');
if (!site.cms || !site.cms.repo || /\[/.test(site.cms.repo)) warn('site.json → cms.repo: set the GitHub repo (owner/name) so /admin works.');
if (site.placeholders === true) (launch ? err : warn)('site.json → placeholders is on: empty image slots show placeholder art. Add the real photos and set it to false.');
if (!site.og_image) warn('site.json → og_image: add a 1200×630 share image (shown when the link is shared).');
const usesForm = contentFiles.some((f) => (JSON.parse(read(f)).sections || []).some((s) => s.type === 'contact' && s.show_form !== false && !s.hidden));
if (usesForm && !(site.form && site.form.action)) err('site.json → form.action: the contact form has nowhere to send. Set a form endpoint (e.g. Formspree) or turn the form off.');
if (site.niche === 'therapist' && contentFiles.some((f) => (JSON.parse(read(f)).sections || []).some((s) => s.type === 'testimonials' && !s.hidden))) {
  warn('Therapist site has a testimonials section. Most counseling ethics codes bar soliciting testimonials from clients; confirm with the therapist.');
}

// ---------- Pages + images ----------
for (const p of site.pages || []) {
  if (!existsSync(join(root, p.content))) { err(`${p.content} is missing (listed in site.json pages).`); continue; }
  const c = JSON.parse(read(p.content));
  const d = c.meta && c.meta.description;
  if (!p.noindex && p.path !== '/' && !d) warn(`${p.content} → meta.description is empty.`);
  if (d && d.length > 165) warn(`${p.content} → meta.description is ${d.length} characters; Google shows about 155.`);
  if (!(c.sections || []).length) warn(`${p.content} has no sections.`);
}
function images(v, file, path = '') {
  if (Array.isArray(v)) return v.forEach((x, i) => images(x, file, `${path}[${i}]`));
  if (!v || typeof v !== 'object') return;
  for (const [k, x] of Object.entries(v)) {
    if (['image', 'photo', 'portrait'].includes(k) && typeof x === 'string' && x) {
      const alt = v[`${k}_alt`] ?? v.alt;
      if (!alt) warn(`${file} → ${path}.${k}: image has no description (alt text).`);
      if (x.startsWith('/') && !existsSync(join(root, x))) err(`${file} → ${path}.${k}: ${x} doesn't exist.`);
    } else images(x, file, path ? `${path}.${k}` : k);
  }
}
for (const f of contentFiles) images(JSON.parse(read(f)), f);
for (const k of ['logo', 'favicon', 'og_image', 'apple_touch_icon']) {
  const x = site[k];
  if (x && x.startsWith('/') && !existsSync(join(root, x))) err(`site.json → ${k}: ${x} doesn't exist.`);
}
const listed = new Set((site.pages || []).map((p) => p.file));
for (const f of readdirSync(root).filter((f) => f.endsWith('.html'))) if (!listed.has(f)) warn(`${f} isn't in site.json pages, so it won't be rebuilt or linked. Delete it or add it.`);

// ---------- Contrast ----------
const tokens = {};
for (const m of read('css/tokens.css').matchAll(/--([\w-]+):\s*([^;]+);/g)) tokens[m[1]] = m[2].trim();
const resolve = (name, depth = 0) => {
  const v = tokens[name];
  if (!v || depth > 5) return null;
  const ref = v.match(/^var\(--([\w-]+)\)$/);
  return ref ? resolve(ref[1], depth + 1) : v;
};
const hex = (v) => {
  const m = v && v.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
};
const lum = (rgb) => { const [r, g, b] = rgb.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const PAIRS = [
  // [foreground, background, minimum, what it is]
  ['color-text', 'color-bg', 4.5, 'body text on page'], ['color-text', 'color-surface', 4.5, 'text on cards'], ['color-text', 'color-tint', 4.5, 'text on tinted sections'],
  ['color-text-muted', 'color-bg', 4.5, 'muted text on page'], ['color-text-muted', 'color-surface', 4.5, 'muted text on cards'], ['color-text-muted', 'color-tint', 4.5, 'muted text on tinted sections'],
  ['color-heading', 'color-bg', 4.5, 'headings on page'], ['color-heading', 'color-tint', 4.5, 'headings on tinted sections'],
  ['color-eyebrow', 'color-bg', 4.5, 'eyebrow labels on page'], ['color-eyebrow', 'color-tint', 4.5, 'eyebrow labels on tinted sections'],
  ['color-link', 'color-bg', 4.5, 'links on page'], ['color-link', 'color-tint', 4.5, 'links on tinted sections'], ['color-link', 'color-surface', 4.5, 'links on cards'],
  ['color-on-primary', 'color-primary', 4.5, 'button text'], ['color-on-primary', 'color-primary-hover', 4.5, 'button text (hover)'],
  ['color-on-accent', 'color-accent', 4.5, 'text on accent sections'],
  ['color-on-footer', 'color-footer', 4.5, 'footer text'],
  ['color-error', 'color-surface', 4.5, 'form error messages'],
  ['color-focus', 'color-bg', 3, 'focus outline'], ['color-input-border', 'color-surface', 3, 'form field borders'],
];
for (const [fg, bg, min, what] of PAIRS) {
  const a = hex(resolve(fg)), b = hex(resolve(bg));
  if (!a || !b) { warn(`Contrast: couldn't read --${fg} or --${bg} as a hex colour; check ${what} by hand.`); continue; }
  const r = ratio(a, b);
  if (r < min) err(`Contrast: ${what} is ${r.toFixed(2)}:1 (--${fg} on --${bg}); needs ${min}:1.`);
}

// ---------- Report ----------
for (const m of errors) console.log(`✗ ${m}`);
for (const m of warnings) console.log(`! ${m}`);
console.log(`\n${errors.length} error(s), ${warnings.length} warning(s)${launch ? '' : '. Run with --launch before going live to treat placeholders as errors.'}`);
process.exit(errors.length ? 1 : 0);

// CORE FILE: comes from pmcdill/site-starter.
//
// Starts a new site from a niche preset:   node scripts/apply-preset.mjs therapist
// Copies presets/<name>/site.json, content/*.json and tokens.css into place, removes the
// page files of the previous preset and rebuilds. Presets: see the presets/ folder.
// Refuses to run on a site that's already been set up (site.json name has no [placeholder])
// unless you add --force, because it replaces the content.

import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync, rmSync, copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const name = process.argv[2];
const force = process.argv.includes('--force');
const presets = readdirSync(join(root, 'presets')).filter((d) => existsSync(join(root, 'presets', d, 'site.json')));
if (!name || !presets.includes(name)) {
  console.error(`Usage: node scripts/apply-preset.mjs <${presets.join('|')}> [--force]`);
  process.exit(1);
}
const current = existsSync(join(root, 'site.json')) ? JSON.parse(readFileSync(join(root, 'site.json'), 'utf8')) : { name: '[new]', pages: [] };
if (!/\[/.test(current.name || '[') && !force) {
  console.error(`This site is already set up as "${current.name}". Re-run with --force to replace its content with the ${name} preset.`);
  process.exit(1);
}
const src = join(root, 'presets', name);
// Remove the old page files (they're rebuilt from the new preset)
for (const p of current.pages || []) if (existsSync(join(root, p.file))) rmSync(join(root, p.file));
rmSync(join(root, 'content'), { recursive: true, force: true });
mkdirSync(join(root, 'content'), { recursive: true });
for (const f of readdirSync(join(src, 'content'))) copyFileSync(join(src, 'content', f), join(root, 'content', f));
copyFileSync(join(src, 'site.json'), join(root, 'site.json'));
copyFileSync(join(src, 'tokens.css'), join(root, 'css', 'tokens.css'));
execFileSync(process.execPath, [join(root, 'scripts', 'build.mjs')], { stdio: 'inherit' });
console.log(`Applied the ${name} preset. Next: fill site.json and content/, then run node scripts/check.mjs.`);

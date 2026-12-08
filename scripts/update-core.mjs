// CORE FILE: comes from pmcdill/site-starter.
//
// Pulls the latest core files (the ones listed in core.json) from the starter repo into this site,
// so a fix made once in the starter reaches every client site. Never touches site.json, content/,
// css/tokens.css, css/custom.css or assets/.
//   node scripts/update-core.mjs            update
//   node scripts/update-core.mjs --dry-run  only list what would change
// Starter repo: site.json "core_repo" (default pmcdill/site-starter). For a private starter repo,
// set GITHUB_TOKEN. Commit the result, preview the deploy, then merge.

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dry = process.argv.includes('--dry-run');
const site = JSON.parse(readFileSync(join(root, 'site.json'), 'utf8'));
const repo = site.core_repo || 'pmcdill/site-starter';
const branch = site.core_branch || 'main';
const headers = process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, Accept: 'application/vnd.github.raw' } : {};
const url = (p) => process.env.GITHUB_TOKEN
  ? `https://api.github.com/repos/${repo}/contents/${p}?ref=${branch}`
  : `https://raw.githubusercontent.com/${repo}/${branch}/${p}`;
async function get(p) {
  const r = await fetch(url(p), { headers });
  if (!r.ok) throw new Error(`${p}: HTTP ${r.status} from ${repo}`);
  return r.text();
}

const local = existsSync(join(root, 'core.json')) ? JSON.parse(readFileSync(join(root, 'core.json'), 'utf8')) : { version: 'none', files: [] };
const remote = JSON.parse(await get('core.json'));
console.log(`Core: this site ${local.version} → starter ${remote.version}`);
let changed = 0;
for (const f of remote.files) {
  const next = await get(f);
  const prev = existsSync(join(root, f)) ? readFileSync(join(root, f), 'utf8') : null;
  if (prev === next) continue;
  changed++;
  console.log(`${prev === null ? 'add   ' : 'update'} ${f}`);
  if (!dry) { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), next); }
}
if (!dry) writeFileSync(join(root, 'core.json'), JSON.stringify(remote, null, 2) + '\n');
console.log(changed ? `${changed} file(s) ${dry ? 'would change' : 'updated'}.${dry ? '' : ' Run node scripts/build.mjs and check the preview before deploying.'}` : 'Already up to date.');

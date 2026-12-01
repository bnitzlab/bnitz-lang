import {cpSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const here = path => fileURLToPath(new URL(path, import.meta.url));
const defaultOrigin = 'https://bnitz-routing-0-2-3.enricobottazzi.workers.dev';
const worker = new URL(process.env.BNITZ_WORKER_ORIGIN ?? defaultOrigin);
const localWorker = worker.protocol === 'http:' && worker.hostname === '127.0.0.1';
if ((!localWorker && worker.protocol !== 'https:') ||
    worker.pathname !== '/' || worker.search || worker.hash || worker.username || worker.password) {
  throw new Error('BNITZ_WORKER_ORIGIN must be an HTTPS origin or http://127.0.0.1 for local development.');
}

const dist = here('dist');
rmSync(dist, {recursive: true, force: true});
mkdirSync(dist);

for (const path of ['panel', 'icons', 'arxiv.mjs', 'bnitz.css']) cpSync(here(path), `${dist}/${path}`, {recursive: true});
// Support the already-installed source directory and the standalone build.
const manifest = JSON.parse(readFileSync(here('manifest.json'), 'utf8').replaceAll('"dist/', '"'));
manifest.host_permissions = manifest.host_permissions.map(permission =>
  permission === `${defaultOrigin}/*` ? `${worker.protocol}//${worker.hostname}/*` : permission);
writeFileSync(`${dist}/manifest.json`, `${JSON.stringify(manifest, null, 2)}\n`);
writeFileSync(`${dist}/panel/config.mjs`, `export default ${JSON.stringify({origin: worker.origin})};\n`);
mkdirSync(`${dist}/lang`);
for (const file of ['model.js', 'view.js']) {
  cpSync(here(`../lang/${file}`), `${dist}/lang/${file}`);
}
mkdirSync(`${dist}/assets`);
for (const icon of ['core', 'problem', 'background', 'method', 'implication', 'evidence', 'scope', 'favicon']) {
  cpSync(here(`../lang/assets/${icon}.svg`), `${dist}/assets/${icon}.svg`);
}

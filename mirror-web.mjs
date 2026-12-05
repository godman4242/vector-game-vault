#!/usr/bin/env node
/**
 * mirror-web.mjs — zero-dependency mirror + static server + verifier for browser games.
 *
 *   node mirror-web.mjs crawl  <url> <outDir> [--max N] [--concurrency N] [--delay ms] [--scope PATH] [--allow-external]
 *   node mirror-web.mjs serve  <outDir> [--port N]
 *   node mirror-web.mjs verify <outDir>
 *
 * Preserves the full URL path so that serving <outDir> at "/" reproduces the exact URL space
 * the game expects. Idempotent: a re-run skips files whose on-disk size already matches.
 */
import { mkdir, writeFile, stat, readFile, readdir } from 'node:fs/promises';
import { existsSync, createReadStream } from 'node:fs';
import { dirname, join, extname, resolve, relative } from 'node:path';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36';
const ASSET_RE = /\.(js|mjs|css|json|png|jpe?g|webp|avif|gif|svg|ico|ktx2?|dds|basis|bin|glb|gltf|obj|fbx|mp3|ogg|wav|m4a|atlas|plist|skel|fnt|ttf|woff2?|wasm|xml|txt|dat|pak|pck|swf|unityweb|webmanifest|csv|lottie|riv|cur)$/i;

const args = process.argv.slice(2);
const cmd = args[0];
const flag = (name, def) => { const i = args.indexOf('--' + name); return i === -1 ? def : (args[i + 1]?.startsWith('--') ? true : args[i + 1]); };
const has = (name) => args.includes('--' + name);

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif',
  '.gif': 'image/gif', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg',
  '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.ttf': 'font/ttf', '.woff': 'font/woff', '.woff2': 'font/woff2',
  '.wasm': 'application/wasm', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.bin': 'application/octet-stream',
  '.ktx2': 'image/ktx2', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.swf': 'application/x-shockwave-flash',
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const norm = (u) => { const x = new URL(u); x.hash = ''; return x.href; };

/* ---------- reference extraction ---------- */

// A template literal ("${...}.webp") is not a filename; a static crawl cannot resolve it.
const resolvable = (p) => p && !p.includes('${') && !p.startsWith('data:') && !p.startsWith('#');

function fromJs(text, baseUrl) {
  const out = [];
  const push = (p) => { if (!resolvable(p)) return; try { out.push(new URL(p, baseUrl).href); } catch {} };
  // static + dynamic import specifiers
  const re = /(?:^|[^\w$.])(?:import|export)\s*(?:[\s\S]*?\sfrom\s*)?['"`]([^'"`]+)['"`]/g;
  let m; while ((m = re.exec(text))) if (!m[1].startsWith('data:') && !m[1].startsWith('http')) push(m[1]);
  const re2 = /\bimport\s*\(\s*['"`]([^'"`]+)['"`]/g;
  while ((m = re2.exec(text))) if (!m[1].startsWith('data:') && !m[1].startsWith('http')) push(m[1]);
  // quoted asset paths
  const re3 = /['"`]([^'"`\s]+\.(?:js|mjs|css|json|png|jpe?g|webp|avif|gif|svg|ktx2|dds|bin|glb|gltf|mp3|ogg|wav|m4a|atlas|plist|skel|fnt|ttf|woff2?|wasm|xml|txt|dat|pak|pck|swf|unityweb|webmanifest))(?:\?[^'"`\s]*)?['"`]/gi;
  while ((m = re3.exec(text))) if (!m[1].startsWith('data:')) push(m[1]);
  // fetch('/api/...') style endpoints — record but they are usually stubs, not files
  return out;
}

function fromHtml(text, baseUrl) {
  const out = []; const push = (p) => { if (!resolvable(p)) return; try { out.push(new URL(p, baseUrl).href); } catch {} };
  for (const m of text.matchAll(/<(?:script|link|img|source|audio|video|iframe|a)\b[^>]*?(?:src|href)\s*=\s*["']([^"']+)["']/gi)) push(m[1]);
  for (const m of text.matchAll(/<script[^>]*type=["']module["'][^>]*>([\s\S]*?)<\/script>/gi)) out.push(...fromJs(m[1], baseUrl));
  return out;
}

function fromCss(text, baseUrl) {
  const out = []; for (const m of text.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/gi)) { if (!resolvable(m[1])) continue; try { out.push(new URL(m[1], baseUrl).href); } catch {} }
  for (const m of text.matchAll(/@import\s+['"]([^'"]+)['"]/gi)) { try { out.push(new URL(m[1], baseUrl).href); } catch {} }
  return out;
}

function fromJson(text, baseUrl) {
  const out = [];
  for (const m of text.matchAll(/"([^"\n]{1,300})"/g)) {
    const s = m[1];
    if (!ASSET_RE.test(s) && !(s.includes('/') && /\./.test(s.slice(-6)))) continue;
    if (!resolvable(s) || s.startsWith('http')) continue;
    try { out.push(new URL(s, baseUrl).href); } catch {}
  }
  return out;
}

/* ---------- crawl ---------- */

async function fetchWithRetry(url, tries = 3) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept': '*/*' }, redirect: 'follow' });
      if (res.status === 429 || (res.status >= 500 && res.status < 600)) { await sleep(600 * (i + 1)); lastErr = new Error('HTTP ' + res.status); continue; }
      return res;
    } catch (e) { lastErr = e; await sleep(400 * (i + 1)); }
  }
  throw lastErr || new Error('fetch failed');
}

/* ---------- 404 rebase recovery ----------
 * A game frequently builds an asset URL like
 *   new URL('../../../art/x.webp', import.meta.url)
 * i.e. RELATIVE TO THE IMPORTING MODULE, not to the file the literal sits in. A crawler that resolves
 * the literal against its own file gets a path the server 404s (measured on vector.game 2026-12-05:
 * '/art/x.webp' 404 vs '/game/art/x.webp' 200). On a 404, retry with the crawl root prefixed and with
 * leading segments stripped; the first 200 wins and is saved at THAT url — the one the game will request.
 */
async function tryRebase(href, startDir, scopeRoot, origin) {
  const u = new URL(href);
  const segs = u.pathname.split('/').filter(Boolean);
  const roots = [startDir.replace(/\/+$/, ''), scopeRoot.replace(/\/+$/, '')].filter((r, i, a) => a.indexOf(r) === i);
  const cands = [];
  for (const root of roots) {
    cands.push(root + u.pathname);
    for (let i = 1; i < segs.length - 1; i++) cands.push(root + '/' + segs.slice(i).join('/'));
  }
  for (const c of cands) {
    const test = origin + c;
    if (test === href || !c) continue;
    try {
      const r = await fetch(test, { headers: { 'User-Agent': UA } });
      if (r.status === 200) return { url: test, buf: Buffer.from(await r.arrayBuffer()), ctype: r.headers.get('content-type') || '' };
    } catch {}
  }
  return null;
}

function fileFor(outDir, url) {
  const u = new URL(url);
  let p = decodeURIComponent(u.pathname);
  if (p.endsWith('/')) p += 'index.html';
  if (p.split('/').pop() === '') p += 'index.html';
  // strip dangerous segments
  p = p.split('/').filter((s) => s !== '..' && s !== '.').join('/');
  return { disk: join(outDir, p), rel: p, hadQuery: u.search.length > 1 };
}

async function crawl(startUrl, outDir) {
  const max = Number(flag('max', 3000));
  const concurrency = Number(flag('concurrency', 5));
  const delay = Number(flag('delay', 25));
  const allowExternal = has('allow-external');
  const startHost = new URL(startUrl).host;
  // --scope may be repeated; a game often lives in /game/ but its art in /art/ and /assets/.
  const scopes = [];
  args.forEach((a, i) => { if (a === '--scope' && args[i + 1]) scopes.push(args[i + 1]); });
  if (!scopes.length) scopes.push(new URL('./', startUrl).pathname);
  const startScope = scopes.join(' + ');

  const queue = [norm(startUrl)];
  const seen = new Map();       // href -> {status, bytes}
  const skipped = [];           // outside scope
  const failed = [];            // non-200
  const rebased = [];           // 404 -> recovered at a different path
  let saved = 0, resumed = 0, bytesTotal = 0;

  const inScope = (href) => {
    const u = new URL(href);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    if (u.host !== startHost && !allowExternal) return false;
    return scopes.some((s) => u.pathname.startsWith(s));
  };

  async function worker() {
    while (queue.length && seen.size < max) {
      const href = queue.shift();
      if (!href || seen.has(href)) continue;
      if (!inScope(href)) { if (!skipped.includes(href)) skipped.push(href); seen.set(href, { status: 'skip' }); continue; }
      try {
        const res = await fetchWithRetry(href);
        const buf = Buffer.from(await res.arrayBuffer());
        const ctype = res.headers.get('content-type') || '';
        const { disk, rel } = fileFor(outDir, href);
        seen.set(href, { status: res.status, bytes: buf.length, type: ctype, path: rel });
        if (res.status !== 200) {
          // Rebase recovery: the literal resolved against the wrong base (see tryRebase).
          const scopeRoot = scopes[0] === '/' ? '' : scopes[0].replace(/\/+$/, '');
          const startDirPath = new URL('./', startUrl).pathname;
          const alt = await tryRebase(href, startDirPath, scopeRoot, new URL(href).origin);
          if (alt) {
            const { disk: adk, rel: arl } = fileFor(outDir, alt.url);
            await mkdir(dirname(adk), { recursive: true });
            await writeFile(adk, alt.buf);
            saved++; bytesTotal += alt.buf.length;
            seen.set(alt.url, { status: 200, bytes: alt.buf.length, type: alt.ctype, path: arl, rebasedFrom: href });
            rebased.push({ from: href, to: alt.url });
            continue;
          }
          failed.push({ href, status: res.status }); continue;
        }

        // idempotent write
        let write = true;
        try { const st = await stat(disk); if (st.size === buf.length) { write = false; resumed++; } } catch {}
        if (write) { await mkdir(dirname(disk), { recursive: true }); await writeFile(disk, buf); saved++; }
        bytesTotal += buf.length;

        // expand references only for text-ish types
        if (/html/.test(ctype) || /\.html?$/i.test(rel)) fromHtml(buf.toString('utf8'), href).forEach((h) => queue.push(norm(h)));
        else if (/javascript|ecmascript/.test(ctype) || /\.m?js$/i.test(rel)) fromJs(buf.toString('utf8'), href).forEach((h) => queue.push(norm(h)));
        else if (/css/.test(ctype) || /\.css$/i.test(rel)) fromCss(buf.toString('utf8'), href).forEach((h) => queue.push(norm(h)));
        else if (/json/.test(ctype) || /\.json$/i.test(rel)) fromJson(buf.toString('utf8'), href).forEach((h) => queue.push(norm(h)));
      } catch (e) {
        seen.set(href, { status: 'err', error: String(e.message || e) });
        failed.push({ href, status: 'ERR', error: String(e.message || e) });
      }
      if (delay) await sleep(delay);
    }
  }

  await mkdir(outDir, { recursive: true });
  await Promise.all(Array.from({ length: concurrency }, worker));

  // manifest
  const manifest = { startUrl, startScope, crawledAt: new Date().toISOString(), files: [...seen.entries()].map(([url, m]) => ({ url, ...m })) };
  await writeFile(join(outDir, 'MIRROR.json'), JSON.stringify(manifest, null, 2));

  const ok = [...seen.values()].filter((m) => m.status === 200).length;
  console.log(`\n=== MIRROR ===`);
  console.log(`scope        : ${startScope} @ ${startHost}`);
  console.log(`files 200    : ${ok}`);
  console.log(`newly written: ${saved}   already present: ${resumed}`);
  console.log(`failed       : ${failed.length}`);
  if (rebased.length) console.log(`rebase-recovered: ${rebased.length}  (literal resolved against the importing module; saved at the URL the game really requests)`);
  console.log(`skipped(scope): ${skipped.length}`);
  console.log(`payload      : ${(bytesTotal / 1e6).toFixed(2)} MB (re-fetched bytes)`);
  if (failed.length) { console.log('\n-- FAILED (inspect: a real 404 here is a missing asset) --'); failed.slice(0, 40).forEach((f) => console.log(`  ${f.status}  ${f.href}${f.error ? '  [' + f.error + ']' : ''}`)); }
  if (skipped.length) {
    const sameHost = skipped.filter((s) => { try { return new URL(s).host === startHost; } catch { return false; } });
    console.log(`\n-- SKIPPED ${skipped.length} (${sameHost.length} on the same host = real files outside your scope) --`);
    skipped.slice(0, 12).forEach((s) => console.log('  ' + s));
    if (sameHost.length > 20) {
      const roots = [...new Set(sameHost.map((s) => { const p = new URL(s).pathname.split('/'); return '/' + (p[1] || '') + '/'; }))];
      console.log(`\n  ⚠️  SCOPE TOO NARROW. Add these roots and re-run:`);
      console.log(`     ${roots.slice(0, 8).join(' ')}`);
      console.log(`     e.g. --scope / --max 3000   (or a --scope per root)`);
    }
  }
  const byExt = {};
  for (const m of seen.values()) if (m.status === 200 && m.path) { const e = extname(m.path).toLowerCase() || '(none)'; byExt[e] = (byExt[e] || 0) + (m.bytes || 0); }
  console.log('\n-- bytes by type --');
  Object.entries(byExt).sort((a, b) => b[1] - a[1]).slice(0, 12).forEach(([e, b]) => console.log(`  ${e.padEnd(10)} ${(b / 1024).toFixed(0).padStart(8)} KB`));
  console.log(`\nNext: node mirror-web.mjs verify ${outDir}`);
}

/* ---------- verify ---------- */

const GATE_PATTERNS = [
  ['intro-gate', /intro-gate|introGate/i],
  ['entitlement/paywall', /entitlement|entitled|isPaid|paywall|web-payment|purchase|receipt/i],
  ['auth/login', /requireAuth|isAuthorized|accessToken|authToken|loginRequired|signedIn/i],
  ['origin/host check', /allowedOrigin|allowedHost|location\.hostname|document\.domain|origin\s*===/i],
  ['network call', /fetch\(\s*['"]\/api|\/api\/|XMLHttpRequest|WebSocket\(/i],
  ['storage key', /localStorage\.getItem|sessionStorage\.getItem|IndexedDB|indexedDB/i],
  ['anti-debug', /debugger|devtools|antiDebug|anti-debug/i],
];

async function walk(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '.git') continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...await walk(p)); else out.push(p);
  }
  return out;
}

async function verify(outDir) {
  if (!existsSync(outDir)) { console.error(`no such dir: ${outDir}`); process.exit(2); }
  const files = await walk(outDir);
  if (!files.length) { console.error(`FAIL: ${outDir} is empty — a mirror with no files is not a pass.`); process.exit(3); }
  let bytes = 0; const byExt = {}; const texts = [];
  for (const f of files) {
    const st = await stat(f); bytes += st.size;
    const e = extname(f).toLowerCase() || '(none)'; byExt[e] = (byExt[e] || 0) + st.size;
    if (/\.(html|m?js|jsx|ts|css|json)$/i.test(f)) texts.push(f);
  }
  const js = texts.filter((f) => /\.m?js$/i.test(f));
  console.log(`=== VERIFY ${outDir} ===`);
  console.log(`files: ${files.length}   bytes: ${(bytes / 1e6).toFixed(2)} MB`);
  console.log(`js modules: ${js.length}   other text: ${texts.length - js.length}`);
  console.log('\n-- bytes by type --');
  Object.entries(byExt).sort((a, b) => b[1] - a[1]).slice(0, 12).forEach(([e, b]) => console.log(`  ${e.padEnd(10)} ${(b / 1024).toFixed(0).padStart(9)} KB`));

  // broken refs: index.html referencing a missing local file
  const entry = files.find((f) => /(^|\/)index\.html$/i.test(f));
  let missing = [];
  if (entry) {
    const html = await readFile(entry, 'utf8');
    for (const m of html.matchAll(/<(?:script|link|img|source|audio|video)\b[^>]*?(?:src|href)\s*=\s*["']([^"']+)["']/gi)) {
      const ref = m[1];
      if (/^(https?:|data:|#|\/\/)/i.test(ref)) continue;
      const target = resolve(dirname(entry), ref.split('?')[0]);
      if (!existsSync(target)) missing.push(ref);
    }
  }
  if (missing.length) { console.log(`\n-- MISSING local refs from entry html (${missing.length}) --`); missing.slice(0, 30).forEach((r) => console.log('  ' + r)); }
  else console.log('\n-- entry html: all local refs resolve --');

  // patch candidates
  console.log('\n-- PATCH CANDIDATES (blocking gates live here; read before editing) --');
  let hits = 0;
  for (const [label, re] of GATE_PATTERNS) {
    const found = [];
    for (const f of texts) {
      const t = await readFile(f, 'utf8');
      if (!re.test(t)) continue;
      const idx = t.search(re);
      const line = t.slice(0, idx).split('\n').length;
      found.push(`${relative(outDir, f)}:${line}`);
    }
    if (found.length) { hits += found.length; console.log(`  [${label}] ${found.length} file(s)`); found.slice(0, 6).forEach((x) => console.log(`      ${x}`)); }
  }
  if (!hits) console.log('  none found — the game may be fully open; still verify in a real browser (Phase 4)');

  // manifest hash of what we have
  const h = createHash('sha256');
  for (const f of files.sort()) { const st = await stat(f); h.update(relative(outDir, f) + ':' + st.size + '\n'); }
  console.log(`\nshape hash: ${h.digest('hex').slice(0, 16)}  (same shape => same file set)`);
  console.log('\nNow: serve it and check in a real browser — canvas present, 0 console errors, 0 failed requests, boots offline.');
}

/* ---------- serve ---------- */

function serve(outDir, port, healOrigin) {
  if (!existsSync(outDir)) { console.error(`no such dir: ${outDir}`); process.exit(2); }
  const misses = new Map();
  const healed = [];
  const server = createServer(async (req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    let disk = join(outDir, p.split('/').filter((s) => s !== '..').join('/'));
    if (!existsSync(disk) && !extname(disk)) { const alt = join(disk, 'index.html'); if (existsSync(alt)) disk = alt; }
    if (!existsSync(disk)) {
      // SELF-HEAL: a runtime-requested file the static crawl could not predict.
      // Fetch that exact path from the origin once, save it, and serve it. This is what makes
      // the boot itself the completeness check (see references/web-html5.md).
      if (healOrigin && req.method === 'GET' && !p.startsWith('/api/')) {
        try {
          const r = await fetch(healOrigin.replace(/\/+$/, '') + p, { headers: { 'User-Agent': UA } });
          if (r.status === 200) {
            const buf = Buffer.from(await r.arrayBuffer());
            await mkdir(dirname(disk), { recursive: true });
            await writeFile(disk, buf);
            healed.push(p);
            console.log(`HEAL +${p} (${buf.length}b)`);
            res.writeHead(200, { 'content-type': MIME[extname(disk).toLowerCase()] || r.headers.get('content-type') || 'application/octet-stream', 'access-control-allow-origin': '*', 'cache-control': 'no-store' });
            return res.end(buf);
          }
        } catch {}
      }
      misses.set(p, (misses.get(p) || 0) + 1);
      console.log(`404 ${req.method} ${p}`);
      res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('not found');
    }
    const st = await stat(disk);
    if (st.isDirectory()) { const alt = join(disk, 'index.html'); if (existsSync(alt)) disk = alt; }
    const ext = extname(disk).toLowerCase();
    res.writeHead(200, {
      'content-type': MIME[ext] || 'application/octet-stream',
      'access-control-allow-origin': '*',
      'cache-control': 'no-store',
      'cross-origin-opener-policy': 'same-origin',
      'cross-origin-embedder-policy': 'require-corp',
    });
    createReadStream(disk).pipe(res);
  });
  server.listen(port, '127.0.0.1', () => {
    console.log(`serving ${outDir} at http://127.0.0.1:${port}/`);
    if (healOrigin) console.log(`SELF-HEAL ON -> missing files are fetched once from ${healOrigin}`);
    console.log(`open http://127.0.0.1:${port}/  (404s print here; harmless repeats are listed on exit)`);
  });
  process.on('SIGINT', () => {
    if (healed.length) { console.log(`\n-- healed ${healed.length} files --`); healed.slice(0, 60).forEach((h) => console.log('  +' + h)); }
    if (misses.size) { console.log('\n-- 404s seen (add the real ones to the mirror) --'); [...misses.entries()].slice(0, 40).forEach(([k, v]) => console.log(`  ${v}x  ${k}`)); }
    process.exit(0);
  });
}

/* ---------- dispatch ---------- */

if (cmd === 'crawl') {
  const [url, outDir] = args.slice(1).filter((a) => !a.startsWith('--') && !/^\d+$/.test(a));
  if (!url || !outDir) { console.error('usage: crawl <url> <outDir> [--max N] [--concurrency N] [--delay ms] [--scope /path/] [--allow-external]'); process.exit(2); }
  try { new URL(url); } catch { console.error(`FAIL: '${url}' is not a valid absolute URL (needs http:// or https://).`); process.exit(2); }
  crawl(url, outDir).catch((e) => { console.error(e); process.exit(1); });
} else if (cmd === 'verify') {
  const outDir = args[1]; if (!outDir) { console.error('usage: verify <outDir>'); process.exit(2); } verify(outDir);
} else if (cmd === 'serve') {
  const outDir = args[1]; if (!outDir) { console.error('usage: serve <outDir> [--port N]'); process.exit(2); }
  serve(outDir, Number(flag('port', 8080)), flag('heal', null));
} else {
  console.log('commands: crawl <url> <outDir> | serve <outDir> [--port N] | verify <outDir>');
  process.exit(2);
}

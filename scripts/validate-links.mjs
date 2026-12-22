// Static link and wayfinding contract for the published sitemap; no remote fetches.
import { readFileSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url));
const base = new URL('https://guyt1225.github.io/pastelint/');
const read = file => readFileSync(resolve(root, file), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
const urls = [...read('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]);
const manifest = JSON.parse(read('data/journal-manifest.json'));
const articles = new Map(manifest.articles.filter(a => a.status === 'published').map(a => [a.canonical,a]));
const destinations = ['index.html','second-draft.html','SSML_builder.html','text-preparation-journal.html','behind-the-build.html','about.html'];
const errors = [], edges = new Set(), targets = new Set(), cache = new Map();
const check = (condition, message) => { if (!condition) errors.push(message); };
const attr = (tag, key) => tag.match(new RegExp('(?:^|\\s)'+key+'\\s*=\\s*["\\\']([^"\\\']*)["\\\']','i'))?.[1];
const anchors = html => [...html.matchAll(/<a\b[^>]*>/gi)].map(m => m[0]);
const pathFor = u => decodeURIComponent(u.pathname.slice(base.pathname.length)) || 'index.html';
const content = file => {
  if (!cache.has(file)) cache.set(file, read(file));
  return cache.get(file);
};
check(new Set(urls).size === urls.length,'Duplicate sitemap URL');
for (const url of urls) {
  const source = new URL(url);
  check(source.origin === base.origin && source.pathname.startsWith(base.pathname), 'Unexpected sitemap URL: '+url);
  const file = pathFor(source);
  if (!existsSync(resolve(root,file))) { errors.push('Missing sitemap page: '+file); continue; }
  const html = content(file);
  const canonical = [...html.matchAll(/<link\b[^>]*>/gi)].map(m=>m[0]).filter(t=>attr(t,'rel')==='canonical');
  check(canonical.length===1 && attr(canonical[0]||'','href')===url, 'Canonical mismatch: '+file);
  const nav = html.match(/<nav\b[^>]*class="tool-nav"[^>]*>[\s\S]*?<\/nav>/i)?.[0] || '';
  const navLinks = anchors(nav);
  check(JSON.stringify(navLinks.map(a=>attr(a,'href')))===JSON.stringify(destinations), 'Primary nav mismatch: '+file);
  const current = articles.has(url) ? 'text-preparation-journal.html' : file;
  const active = navLinks.filter(t=>attr(t,'aria-current')==='page').map(t=>attr(t,'href'));
  check(JSON.stringify(active)===JSON.stringify(destinations.includes(current)?[current]:[]), 'Current navigation mismatch: '+file);
  if (articles.has(url)) {
    const article = articles.get(url);
    const crumb = html.match(/<nav\b[^>]*aria-label="Breadcrumb"[^>]*>[\s\S]*?<\/nav>/i)?.[0] || '';
    check(JSON.stringify(anchors(crumb).map(a=>attr(a,'href')))===JSON.stringify(['index.html','text-preparation-journal.html']) && /aria-current="page"/.test(crumb), 'Visible breadcrumb mismatch: '+file);
    const schema = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m=>JSON.parse(m[1])).filter(x=>x['@type']==='BreadcrumbList');
    const expected = [[1,'PasteLint',base.href],[2,'Text Preparation Journal',new URL('text-preparation-journal.html',base).href],[3,article.title,url]];
    check(schema.length===1 && JSON.stringify(schema[0]?.itemListElement.map(i=>[i.position,i.name,i.item]))===JSON.stringify(expected), 'Structured breadcrumb mismatch: '+file);
  }
  for (const tag of anchors(html)) {
    const href = attr(tag,'href');
    if (!href) continue;
    let target;
    try { target = new URL(href.replaceAll('&amp;','&'), source); } catch { errors.push('Invalid URL '+file+': '+href); continue; }
    if (target.origin!==base.origin || !target.pathname.startsWith(base.pathname)) continue;
    const path = pathFor(target), fragment = decodeURIComponent(target.hash.slice(1));
    edges.add(JSON.stringify([file,path,fragment])); targets.add(path);
    if (!existsSync(resolve(root,path)) || !statSync(resolve(root,path)).isFile()) { errors.push('Missing target '+file+': '+href); continue; }
    if (fragment && path.endsWith('.html')) {
      const ids = [...content(path).matchAll(/<[^>]+>/g)].map(m=>attr(m[0],'id')).filter(Boolean);
      check(ids.includes(fragment),'Missing HTML anchor '+file+': '+href);
    }
  }
}
if (errors.length) { console.error([...new Set(errors)].join('\n')); process.exitCode = 1; }
console.log(`${urls.length} sitemap pages; ${edges.size} unique internal edges; ${targets.size} local targets; ${articles.size} article breadcrumbs; ${errors.length} errors.`);

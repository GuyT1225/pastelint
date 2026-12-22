// Build-time only: the committed HTML remains the public, no-JS reading surface.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const page = new URL('behind-the-build.html', root);
const registry = new URL('data/behind-the-build-research.json', root);
const start = '<!-- btb-research:generated:start -->';
const end = '<!-- btb-research:generated:end -->';
const text = (s) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const date = (s, long = false) => new Intl.DateTimeFormat('en-US', {
  month: long ? 'long' : 'short', year: 'numeric', timeZone: 'UTC',
}).format(new Date(s + 'T00:00:00Z'));
const validDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
const validText = s => typeof s === 'string' && s.trim() === s && s.length > 0 && !/[\r\n]/.test(s);
const allowedTypes = new Set(['Research paper', 'Research report', 'Practitioner article', 'Book', 'Documentation', 'Open-source project', 'Talk', 'Case study']);
const fail = message => { throw new Error(message); };
export function validateRegistry(data) {
  if (data?.schemaVersion !== 1 || !Array.isArray(data.entries) || !data.entries.length) fail('Expected nonempty schema v1 research ledger');
  if (Object.keys(data).some(k => !['schemaVersion', 'entries'].includes(k))) fail('Unknown ledger field');
  const ids = new Set();
  let featured = 0;
  for (const e of data.entries) {
    if (!e || typeof e !== 'object' || typeof e.id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(e.id) || ids.has(e.id)) fail('Invalid or duplicate entry ID: ' + e?.id);
    ids.add(e.id);
    const allowed = ['id','title','topic','added','updated','status','featured','sourceType','attribution','sourceSummary','question','sources','disposition'];
    if (Object.keys(e).some(k => !allowed.includes(k))) fail(e.id + ': unknown entry field');
    for (const k of ['title','topic','attribution','sourceSummary','question']) {
      if (!validText(e[k])) fail(e.id + ': missing or invalid ' + k);
    }
    if (!e.question.endsWith('?')) fail(e.id + ': question must be framed as an open question');
    if (!validDate(e.added) || !validDate(e.updated) || e.updated < e.added) fail(e.id + ': invalid chronology');
    if (!allowedTypes.has(e.sourceType)) fail(e.id + ': unknown source type');
    if (!['exploring','archived'].includes(e.status) || typeof e.featured !== 'boolean') fail(e.id + ': invalid status or featured flag');
    if (e.status === 'archived') {
      if (e.featured || !validText(e.disposition)) fail(e.id + ': archived entries need a disposition and cannot be featured');
    } else if ('disposition' in e) fail(e.id + ': disposition is reserved for archived entries');
    if (e.featured) featured++;
    if (!Array.isArray(e.sources) || !e.sources.length) fail(e.id + ': at least one source is required');
    const urls = new Set();
    for (const source of e.sources) {
      if (!source || Object.keys(source).some(k => !['label','url'].includes(k)) || !validText(source.label) || !validText(source.url)) fail(e.id + ': malformed source');
      let url;
      try { url = new URL(source.url); } catch { fail(e.id + ': invalid source URL'); }
      if (url.protocol !== 'https:' || url.username || url.password || urls.has(url.href)) fail(e.id + ': sources must be unique, public HTTPS URLs');
      urls.add(url.href);
    }
  }
  if (featured > 3) fail('At most three featured entries');
  return data.entries;
}
const sort = (a,b) => b.updated.localeCompare(a.updated) || b.added.localeCompare(a.added);
function entry(e) {
  const t = text;
  const links = e.sources.map(s => '<a class="btb-source" href="' + t(s.url) + '">' + t(s.label) + ' ↗</a>').join('\n');
  return `<article id="research-${t(e.id)}" class="btb-research-entry">
<p class="btb-state"><time datetime="${e.updated}">${date(e.updated)}</time> · ${e.status === 'exploring' ? 'Exploring' : 'Archived'} · ${t(e.topic)}</p>
<h3>${t(e.title)}</h3>
<p class="btb-research-credit">${t(e.attribution)} · ${t(e.sourceType)}</p>
<p>${t(e.sourceSummary)}</p>
<p class="btb-research-question"><strong>${e.status === 'archived' ? 'Question explored:' : 'Open question:'}</strong> ${t(e.question)}</p>${e.status === 'archived' ? '\n<p class="btb-research-question"><strong>Disposition:</strong> ' + t(e.disposition) + '</p>' : ''}
<p class="btb-research-links">${links}</p>
</article>`;
}
export function renderResearch(data) {
  const all = validateRegistry(data);
  const active = all.filter(e => e.status === 'exploring').sort(sort);
  const featured = active.filter(e => e.featured);
  const other = active.filter(e => !e.featured);
  const archived = all.filter(e => e.status === 'archived').sort(sort);
  const updated = all.map(e => e.updated).sort().at(-1);
  return `${start}
<div class="btb-section-head"><div><h2 id="explore-title">Currently Exploring.</h2>
<p class="btb-label btb-section-date"><time datetime="${updated}">${date(updated, true)}</time></p></div>
<p>A notebook of active reading and experiments. These are directions of inquiry, not claims about the architecture currently running PasteLint.</p></div>
${featured.length ? '<div class="btb-research">\n' + featured.map(entry).join('\n') + '\n</div>' : ''}${other.length ? '\n<div class="btb-research-more">\n' + other.map(entry).join('\n') + '\n</div>' : ''}${archived.length ? '\n<details class="btb-research-archive"><summary>Earlier explorations (' + archived.length + ')</summary>\n<div class="btb-research-more">\n' + archived.map(entry).join('\n') + '\n</div></details>' : ''}
${end}`;
}
export function updatePage(html, data) {
  if (html.split(start).length !== 2 || html.split(end).length !== 2 || html.indexOf(start) >= html.indexOf(end)) fail('Missing, duplicated or reversed generated region markers');
  return html.slice(0,html.indexOf(start)) + renderResearch(data) + html.slice(html.indexOf(end)+end.length);
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const mode = process.argv[2] || '--check';
  if (!['--write','--check'].includes(mode) || process.argv.length > 3) fail('Usage: node scripts/render-btb-research.mjs [--check|--write]');
  const data = JSON.parse(readFileSync(registry,'utf8'));
  const original = readFileSync(page,'utf8');
  const rendered = updatePage(original,data);
  if (mode === '--write') writeFileSync(page,rendered);
  else if (rendered !== original) fail('Research HTML is stale; run node scripts/render-btb-research.mjs --write');
  console.log('Research ledger: ' + data.entries.length + ' entries; ' + data.entries.filter(e => e.featured).length + ' featured; static HTML ' + (mode === '--write' ? 'generated' : 'in sync') + '.');
}

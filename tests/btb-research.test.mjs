import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderResearch, updatePage, validateRegistry } from '../scripts/render-btb-research.mjs';

const data = JSON.parse(readFileSync(new URL('../data/behind-the-build-research.json', import.meta.url)));
const page = readFileSync(new URL('../behind-the-build.html', import.meta.url), 'utf8');
const copy = () => structuredClone(data);

test('Committed static research region exactly matches the ledger and is idempotent', () => {
  assert.equal(updatePage(page, data), page);
  for (const entry of data.entries) {
    assert.equal(page.split('id="research-' + entry.id + '"').length - 1, 1);
    for (const source of entry.sources) assert.ok(page.includes(source.url));
  }
});

test('Adding an entry renders it without layout changes; archiving keeps its source and disposition', () => {
  const next = copy();
  const sample = { ...next.entries[0], id: 'sample-new', title: 'New <method>', featured: false, added: '2026-12-23', updated: '2026-12-23' };
  next.entries.push(sample);
  next.entries[1].featured = false;
  next.entries[1].status = 'archived';
  next.entries[1].disposition = 'Not pursued; no implementation claim.';
  const html = renderResearch(next);
  assert.match(html, /December 2026/);
  assert.match(html, /New &lt;method&gt;/);
  assert.match(html, /Earlier explorations \(1\)/);
  assert.match(html, /Question explored:/);
  assert.match(html, /Not pursued; no implementation claim/);
  assert.ok(html.includes(next.entries[1].sources[0].url));
  assert.ok(html.indexOf('research-sample-new') < html.indexOf('research-augmenting-human-intellect'));
});

test('Rejects malformed records, ambiguous promotion and invalid URLs', () => {
  for (const mutate of [
    d => { d.entries[0].id = undefined; },
    d => { d.entries[1].id = d.entries[0].id; },
    d => { d.entries[0].added = '2026-02-30'; },
    d => { d.entries[0].updated = '2026-12-21'; },
    d => { d.entries[0].question = 'PasteLint implements this already.'; },
    d => { d.entries[0].status = 'adopted'; },
    d => { d.entries[0].status = 'archived'; },
    d => { d.entries[0].sources[0].url = 'javascript:alert(1)'; },
    d => { d.entries[0].sources[0].url = 'https://user:pass@example.com/'; },
    d => { d.entries[0].sources = []; },
    d => { d.entries[0].privateNote = 'not for publishing'; },
    d => { d.entries[3].featured = true; },
  ]) {
    const invalid = copy();
    mutate(invalid);
    assert.throws(() => validateRegistry(invalid));
  }
});

test('Generated region cannot silently overwrite unrelated content', () => {
  assert.throws(() => updatePage('<main>unmarked</main>', data));
  const changed = updatePage(page, { ...data, entries: data.entries.slice(0,1) });
  const before = '<!-- btb-research:generated:start -->';
  const after = '<!-- btb-research:generated:end -->';
  assert.equal(changed.split(before)[0], page.split(before)[0]);
  assert.equal(changed.split(after)[1], page.split(after)[1]);
});

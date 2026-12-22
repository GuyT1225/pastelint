const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const page = read("behind-the-build.html");

test("Behind the Build has a unique indexable canonical and discoverable entry points", () => {
  const canonical = "https://guyt1225.github.io/pastelint/behind-the-build.html";
  assert.ok(page.includes(`rel="canonical" href="${canonical}"`));
  assert.equal(read("sitemap.xml").split(`<loc>${canonical}</loc>`).length - 1, 1);
  assert.doesNotMatch(page, /noindex/i);
  for (const file of ["index.html", "about.html", "text-preparation-journal.html"]) {
    assert.match(read(file), /href="behind-the-build\.html"/);
  }
  assert.match(read("index.html"), /rel="canonical" href="https:\/\/guyt1225\.github\.io\/pastelint\/"/);
});

test("Overview respects privacy, stage boundaries and existing research authority", () => {
  assert.doesNotMatch(page, /Guy Teichman|data-statkit-event|analytics-(loader|browser-bootstrap|event-dispatcher)/i);
  assert.deepEqual([...page.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]), ["js/themes.js"]);
  for (const route of ["index.html", "second-draft.html", "SSML_builder.html", "text-preparation-journal.html#journal-influences-title"]) {
    assert.ok(page.includes(`href="${route}"`), route);
  }
  assert.match(page, /Concept Illustration · Does not execute PasteLint/);
  assert.match(page, /not claims about the architecture currently running PasteLint/);
  const research = JSON.parse(read("data/behind-the-build-research.json"));
  assert.equal((page.match(/class="btb-state"/g) || []).length, research.entries.length);
  for (const id of ["exploring", "journal-influences-title"]) {
    const source = id === "exploring" ? page : read("text-preparation-journal.html");
    assert.ok(source.includes(`id="${id}"`), id);
  }
});

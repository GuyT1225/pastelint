"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const loader = fs.readFileSync(path.join(root, "js/analytics-loader.js"), "utf8");
const statusScript = fs.readFileSync(path.join(root, "js/analytics-preference-status.js"), "utf8");
const privacy = fs.readFileSync(path.join(root, "privacy.html"), "utf8");

function runPreference(url, initial = {}, options = {}) {
  const data = { ...initial };
  const location = { href: url };
  const storage = {
    getItem(k) {
      if (options.storageFails) throw new Error("Storage unavailable");
      return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null;
    },
    setItem(k, value) {
      if (options.storageFails) throw new Error("Storage unavailable");
      data[k] = String(value);
    },
    removeItem(k) {
      if (options.storageFails) throw new Error("Storage unavailable");
      delete data[k];
    }
  };
  const history = {
    state: {},
    replaceState(_state, _unused, route) {
      location.href = new URL(route, location.href).href;
    }
  };
  const display = { textContent: "", dataset: {} };
  const document = { getElementById(id) { return id === "analytics-preference-status" ? display : null; } };
  let requests = 0;
  const window = {
    location, localStorage: storage, history,
    fetch() { requests += 1; throw new Error("Unexpected collection"); }
  };
  const context = { window, document, localStorage: storage, history, URL, console: { info() {} } };
  vm.runInNewContext(loader, context, { filename: "analytics-loader.js" });
  vm.runInNewContext(statusScript, context, { filename: "analytics-preference-status.js" });
  return { window, data, location, display, requests };
}

test("privacy page offers named, discoverable analytics choices while collection is paused", () => {
  assert.match(privacy, /analytics-preference-status[^>]*role="status"[^>]*aria-live="polite"/);
  assert.match(privacy, /href="privacy\.html\?analytics=exclude#analytics-preferences"/);
  assert.match(privacy, /href="privacy\.html\?analytics=include#analytics-preferences"/);
  assert.match(privacy, /Usage analytics are currently paused/);
  assert.match(privacy, /opt-out/);
  assert.match(privacy, /Cloudflare/);
  assert.match(privacy, /js\/analytics-preference-status\.js/);
  assert.match(privacy, /css\/privacy-analytics-preferences\.css/);
  assert.match(privacy, /class="analytics-choice-panel"/);
  assert.match(privacy, /class="analytics-choice-action"/);
  assert.ok(privacy.indexOf("js/analytics-loader.js") < privacy.indexOf("js/analytics-preference-status.js"));
});

test("exclude link saves exclusion, removes URL control and reports the resolved preference", () => {
  const x = runPreference("https://guyt1225.github.io/pastelint/privacy.html?analytics=exclude#analytics-preferences");
  assert.equal(x.data.pastelint_internal_analytics, "excluded");
  assert.equal(x.window.PasteLintAnalyticsPreferenceDecision.state, "excluded");
  assert.equal(x.location.href, "https://guyt1225.github.io/pastelint/privacy.html#analytics-preferences");
  assert.match(x.display.textContent, /✓ Current analytics preference: excluded for this browser/);
  assert.equal(x.display.dataset.preference, "excluded");
  assert.equal(x.requests, 0);
});

test("include link removes existing exclusion without initiating collection", () => {
  const x = runPreference("https://guyt1225.github.io/pastelint/privacy.html?analytics=include#analytics-preferences", {pastelint_internal_analytics:"excluded"});
  assert.equal(x.data.pastelint_internal_analytics, undefined);
  assert.equal(x.window.PasteLintAnalyticsPreferenceDecision.state, "included");
  assert.match(x.display.textContent, /included for this browser if analytics are activated/);
  assert.equal(x.display.dataset.preference, "included");
  assert.equal(x.requests, 0);
});

test("invalid or duplicate controls are conservatively excluded", () => {
  for (const q of ["analytics=include&analytics=include", "analytics=unknown", "analytics=include&analytics=exclude"]) {
    const x = runPreference("https://guyt1225.github.io/pastelint/privacy.html?" + q);
    assert.equal(x.window.PasteLintAnalyticsPreferenceDecision.state, "excluded");
    assert.equal(x.requests, 0);
  }
});

test("storage failure displays blocked and never initiates collection", () => {
  const x = runPreference("https://guyt1225.github.io/pastelint/privacy.html?analytics=exclude", {}, {storageFails:true});
  assert.equal(x.window.PasteLintAnalyticsPreferenceDecision.state, "blocked");
  assert.match(x.display.textContent, /blocked or unavailable/);
  assert.equal(x.display.dataset.preference, "blocked");
  assert.equal(x.requests, 0);
});

test("an existing excluded preference stays excluded without URL controls", () => {
  const x = runPreference("https://guyt1225.github.io/pastelint/privacy.html", {pastelint_internal_analytics:"excluded"});
  assert.equal(x.window.PasteLintAnalyticsPreferenceDecision.state, "excluded");
  assert.equal(x.requests, 0);
});

"use strict";

const { test } = require("node:test");
const { execFileSync } = require("node:child_process");
const path = require("node:path");

test("Published sitemap, navigation, internal links, and Journal breadcrumbs are consistent", () => {
  execFileSync(process.execPath, [path.resolve(__dirname, "../scripts/validate-links.mjs")], { stdio: "pipe" });
});

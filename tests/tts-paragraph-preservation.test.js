"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const source = fs.readFileSync(
  path.join(__dirname, "..", "js", "script.js"),
  "utf8"
);

function loadCleanupPage(bodyClass) {
  const classes = new Set(bodyClass.split(/\s+/).filter(Boolean));
  const context = vm.createContext({
    document: {
      addEventListener() {},
      body: {
        classList: {
          contains(name) {
            return classes.has(name);
          }
        }
      }
    }
  });

  vm.runInContext(source, context, { filename: "js/script.js" });
  return context;
}

function postProcess(context, input) {
  const result = { text: input, changes: [] };
  context.postProcessCleanResult(input, result, "paragraph", "standard");
  return result.text;
}

test("TTS cleanup collapses spaces without moving paragraph boundaries", () => {
  const context = loadCleanupPage("task-landing-page tts-cleanup-page");
  const input = [
    "The narrator   starts  with a clear introduction.",
    "",
    "The library   opens at  9:00 AM.",
    "Please   review the script before recording."
  ].join("\n");
  const expected = [
    "The narrator starts with a clear introduction.",
    "",
    "The library opens at 9:00 AM.",
    "Please review the script before recording."
  ].join("\n");

  assert.equal(postProcess(context, input), expected);
});

test("TTS cleanup preserves single breaks, multiple paragraphs and wording", () => {
  const context = loadCleanupPage("tts-cleanup-page");
  const input = "Press 1 for hours.\nPress 2 for events.\n\nWelcome back.\n\nEnd of message.";
  assert.equal(postProcess(context, input), input);
});

test("TTS cleanup normalizes CRLF, tabs and excessive blank lines safely", () => {
  const context = loadCleanupPage("tts-cleanup-page");
  const input = "First\t  line.\r\n\r\n\r\nSecond   line.\r\nThird line.";
  const expected = "First line.\n\nSecond line.\nThird line.";
  assert.equal(postProcess(context, input), expected);
});

test("Structure-preserving behavior remains available to hidden-character cleanup", () => {
  const context = loadCleanupPage("hidden-characters-page");
  const input = "First   line.\n\nSecond  line.";
  assert.equal(postProcess(context, input), "First line.\n\nSecond line.");
});

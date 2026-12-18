(() => {
  "use strict";

  // Display only the decision already computed by analytics-loader.js.
  // This module never sends requests, reads text-tool input, or changes preferences.
  const display = document.getElementById("analytics-preference-status");
  if (!display) return;

  const decision = window.PasteLintAnalyticsPreferenceDecision;
  const state = decision && Object.isFrozen(decision) &&
    Object.keys(decision).length === 1 ? decision.state : null;

  if (state === "excluded") {
    display.dataset.preference = "excluded";
    display.textContent = "✓ Current analytics preference: excluded for this browser. Usage analytics remain paused.";
  } else if (state === "included") {
    display.dataset.preference = "included";
    display.textContent = "Current analytics preference: included for this browser if analytics are activated. Usage analytics remain paused.";
  } else {
    display.dataset.preference = "blocked";
    display.textContent = "Current analytics preference: blocked or unavailable. Usage analytics remain paused.";
  }
})();

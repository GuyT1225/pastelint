(function (root, factory) {
  "use strict";

  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
    return;
  }
  // Deliberately not a bootstrap: publishing this file never starts collection.
  if (Object.prototype.hasOwnProperty.call(root, "PasteLintAnalyticsProductionTransportCandidate")) return;
  Object.defineProperty(root, "PasteLintAnalyticsProductionTransportCandidate", {
    value: api,
    writable: false,
    configurable: false
  });
})(typeof globalThis === "object" ? globalThis : this, function () {
  "use strict";

  const PREFERENCE_KEY = "pastelint_internal_analytics";
  const PRODUCTION_ORIGIN = "https://guyt1225.github.io";
  const TIMEOUT_MS = 10000;

  function result(attempted, accepted, status) {
    return Object.freeze({ attempted, accepted, status });
  }
  const inactive = () => result(false, false, null);

  function exactHttpsOrigin(origin) {
    if (typeof origin !== "string") return false;
    try {
      const u = new URL(origin);
      return u.protocol === "https:" && u.origin === origin;
    } catch (_) { return false; }
  }

  function exactCollectEndpoint(endpoint) {
    if (typeof endpoint !== "string") return false;
    try {
      const u = new URL(endpoint);
      return u.protocol === "https:" && u.username === "" && u.password === "" &&
        u.pathname === "/collect" && u.search === "" && u.hash === "" &&
        u.href === endpoint;
    } catch (_) { return false; }
  }

  function createTransport(browser, config, dispatcherApi) {
    const allowedOrigin = config?.allowedOrigin;
    const endpoint = config?.endpoint;
    const enabled = config?.enabled === true &&
      allowedOrigin === PRODUCTION_ORIGIN && exactHttpsOrigin(allowedOrigin) &&
      exactCollectEndpoint(endpoint) &&
      typeof dispatcherApi?.isAllowedEvent === "function";
    return Object.freeze({
      async send(payload) {
        // Re-evaluate browser preference and location for every event, including
        // events queued by JavaScript after an earlier preference decision.
        if (!enabled || !payload || typeof payload !== "object" || Array.isArray(payload) ||
            Object.keys(payload).sort().join(",") !== "event_type,page_path" ||
            typeof payload.event_type !== "string" || typeof payload.page_path !== "string" ||
            !dispatcherApi.isAllowedEvent(payload.event_type, payload.page_path)) return inactive();
        try {
          const url = new URL(browser.location.href);
          if (url.origin !== allowedOrigin || url.searchParams.has("analytics") ||
              browser.localStorage.getItem(PREFERENCE_KEY) !== null ||
              browser.PasteLintAnalyticsPreferenceDecision?.state !== "included" ||
              !Object.isFrozen(browser.PasteLintAnalyticsPreferenceDecision) ||
              typeof browser.fetch !== "function" ||
              typeof browser.AbortController !== "function" ||
              typeof browser.setTimeout !== "function" ||
              typeof browser.clearTimeout !== "function") return inactive();
        } catch (_) { return inactive(); }

        const body = JSON.stringify({event_type: payload.event_type, page_path: payload.page_path});
        let controller, timeout;
        try {
          controller = new browser.AbortController();
          timeout = browser.setTimeout(() => controller.abort(), TIMEOUT_MS);
          const response = await browser.fetch(endpoint, {
            method: "POST",
            mode: "cors",
            credentials: "omit",
            cache: "no-store",
            referrerPolicy: "no-referrer",
            headers: { "Content-Type": "application/json" },
            body,
            signal: controller.signal
          });
          const status = Number.isInteger(response?.status) ? response.status : null;
          return result(true, status === 202, status);
        } catch (_) {
          return result(Boolean(controller), false, null);
        } finally {
          if (timeout !== undefined) browser.clearTimeout(timeout);
        }
      }
    });
  }

  return Object.freeze({createTransport});
});

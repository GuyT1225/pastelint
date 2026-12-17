# 16E.16H — Controlled analytics integration readiness

Status: **preparation only; collection remains disabled**. This is a bounded review map, not deployment or activation approval.

## Current source of truth

- The site's `js/analytics-loader.js` resolves the existing per-browser exclusion preference. It does not load analytics.
- `js/analytics-event-dispatcher.js` owns the approved four event names, 27-page allowlist, and 36 eligible event/path pairs. Its browser gate must remain the authority for event eligibility.
- `js/analytics-operation-instrumentation.js` emits the approved lifecycle operations without transmitting text.
- `js/analytics-browser-bootstrap.js` has a reusable `initialize` API, but the actual site entry explicitly uses `enabled: false`, `sink: null`, and `emitPageView: false`.
- `js/analytics-production-transport-candidate.js` is a **standalone, not HTML-referenced candidate**. It requires explicit enablement, exact HTTPS origin and endpoint, approved payload fields, and rechecks exclusion before mock/real fetch.
- Analytics backend deployment and D1 belong to the separate private `pastelint-analytics` repository. Its production Worker and browser collection remain gated separately.

## Verified test-only integration pattern

`tests/analytics-controlled-integration.test.js` composes the existing browser lifecycle, dispatcher, operation adapter and production transport candidate **only in a Node test** with a synthetic in-memory fetch. It checks both independent disable gates, one page view per document, event transport format, post-initialization opt-out, rejection behavior, and the unchanged live disabled entry. The test's `https://synthetic.example.test/collect` URL is **not** a deployable endpoint.

Run from the public site repository root:

```sh
node --test tests/analytics-production-transport-candidate.test.js tests/analytics-controlled-integration.test.js
node --test
node tests/regression.js
```

Record actual results and baseline failures separately. The unrelated pre-existing Journal continuity failure seen in December 2026 is not waived by this document.

## Future activation requirements — not authorized by this change

1. Verify the current GitHub Pages deployment, site scripts, browser exclusion behavior, public privacy-policy wording, and explicit user-facing exclusion instructions. Review and publish the updated privacy policy **before** any real visitor tracking.
2. Independently review the production endpoint/hostname, allowed CORS origin, Cloudflare routing, production Worker configuration, and safety controls. Do not confuse a disabled Worker upload with an accessible route.
3. Decide deliberately whether and when to emit `page_view`; verify event accuracy, canonical paths, operation hooks, failure paths, and no duplicate page views on the intended pages.
4. Define a controlled, reversible rollout and independent rollback on **both** the public browser and Worker sides. Preserve separate permission for any activation, deployment, D1 migration, or retention changes.
5. Verify deployed Cloudflare D1 and Worker state afresh, including current schema, bindings, limiter configuration, and finalized-day protections. Source or historical screenshots are not live verification.
6. Re-run full client and backend suites and document any unrelated baseline failures; do synthetic end-to-end integration in isolated staging without production D1 writes. Review possible external provider/CDN request metadata separately from application-stored event fields.
7. Perform a separate authorization gate for first live visitor event before any change that enables the site's real browser sink or the Worker collection mode.

No new analytics browser script reference, endpoint value, `enabled: true` production entry, privacy-policy change, route, production database write, or deployment is introduced by 16E.16H.

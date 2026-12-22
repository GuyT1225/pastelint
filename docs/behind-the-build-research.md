# Behind the Build: research notebook

This contract implements the [Editorial Constitution](editorial-constitution.md), particularly Articles VII, XIII and XIV, and supplements [Workflow v2](workflow-v2.md). It does not change the Journal's publication identity or knowledge graph.

## Editorial boundary

Currently Exploring is a public notebook of questions, not a list of shipped technologies, endorsements, proof of effective methods, or a second Journal. A source can motivate inquiry without supporting a product claim. The question must make that distinction visible. The Journal manifest and knowledge ledger remain authoritative for published articles, verified influence evidence and durable internal findings.

The research registry contains **public content only**. Do not enter private client details, unpublished personal notes, credentials, confidential artifacts or speculative implementation claims. No name/byline or analytics is introduced on Behind the Build. Article authorship elsewhere is unchanged.

## Add, revisit or archive

Edit [data/behind-the-build-research.json](../data/behind-the-build-research.json). Each entry has:

| Field | Purpose |
| --- | --- |
| `id` | Unique, permanent lowercase slug; becomes a linkable HTML fragment `research-<id>`. |
| `title`, `topic` | Clear research question or subject and short discipline label. |
| `added`, `updated` | ISO dates of initial notebook entry and substantive update, not source publication dates. Preserve the initial date. |
| `status`, `featured` | `exploring` or `archived`; at most three active featured entries. |
| `sourceType`, `attribution` | Identify source type and creator/organization; avoid lending a source more authority than its evidence supports. |
| `sourceSummary` | A short, faithful description of the source, not a PasteLint capability claim. |
| `question` | A specific open question connecting the source to the project. |
| `sources` | One or more descriptive links to relevant public HTTPS sources, preferably primary and durable. |
| `disposition` | Required only for archived entries: why the inquiry was closed, deferred or transferred to another record. |

1. Read the actual source; verify attribution and links. Give a concrete reason the work is relevant rather than adding references for prestige or recency.
2. Add an entry, defaulting to `exploring`, `featured: false`. Feature at most three selected active items; remove the featured flag from an older one if needed. Entries are ordered by latest substantive update within each group (ties retain registry order).
3. Revisit when evidence or interest changes. For an archived item, retain its ID, sources and original question; set `featured: false`, record a bounded disposition, update its date. The archive appears only when populated. Archiving does not imply adoption.
4. If research produces a verified finding or directly influences a documented product decision, follow Workflow v2 for the appropriate knowledge destination and evidence chain. Do not duplicate the Journal's influence authority or infer adoption from an entry.
5. Generate and check the static section:

   ```sh
   node scripts/render-btb-research.mjs --write
   node scripts/render-btb-research.mjs --check
   node --test
   node scripts/validate-links.mjs
   ```

6. Review the generated diff and substantive sitemap date if changing published content. Validate links manually and preview the edited section across desktop and mobile in Light, Dark and Terminal when available. Approval and release follow the Codex Dispatch Standard.

The generator only replaces the marked section of `behind-the-build.html`. Never edit that generated region by hand. GitHub Pages serves ordinary HTML, so entries, source links and archive remain readable without a runtime request or JavaScript. The check rejects stale HTML, malformed fields, duplicate IDs, invalid dates, non-HTTPS sources and more than three featured entries; editorial accuracy and live source relevance still require human review.

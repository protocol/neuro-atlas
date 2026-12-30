# Review: publications feed continuity on a cold start

**Draft decision record, not an implementation, data refresh, scientific-method change, or release.** The current publications and citation source-method review is separate: [OpenAlex source-contract review](https://github.com/protocol/neuro-atlas/pull/194). This document proposes no choice for the OpenAlex corpus or statistics, and does not lift that hold.

## Observed and reproduced

On December 21, 2026 at 06:31 UTC, two separate public HTTP requests to `/neuro-atlas/api/publications` returned `revision: bundled` and snapshot SHA-256 `efc0f633ba4864d5270230f1dcea7df911cc20ce86450475029425827f18e483`. That snapshot's actual source capture was November 6, 2026 at 10:45:51.759874 UTC. These observations establish the served revision for those requests, **not** an independent browser-network receipt, a cold hosted process, or the precise internal error on the hosted instance: the reader suppresses load errors. The saved browser screenshot shows chart presentation, not the API response or server lifecycle.

The independently readable installed feed ref was `439f4f41cc1003032b8aa4b0b186676969b0384a` with a validated snapshot SHA-256 `7bbd3da4d2a6effe6d1c204d1aa18fa319dcb4e6966745b0f9c683da35e7206f` and its original acquisition time December 7, 2026 at 05:41:31.092701 UTC. It was accepted by the hosted consumer on December 7; that earlier acceptance does not prove continued service on December 21.

A local replay at consumer base `252003356c43154c7702b6f69f5719c982cf8e53` fetched and validated the immutable December 7 feed revision, then injected that feed into a new server and a hash-bound response into a fresh client, with an injected clock. Both accepted it at `2026-12-21T05:41:31.092Z` and selected the bundled fallback at `2026-12-21T05:41:31.093Z`. The source capture timestamp retains its microseconds, `2026-12-07T05:41:31.092701Z`; JavaScript `Date.parse` and `Date` use millisecond precision here, so the effective comparison uses `.092Z`, not a microsecond-accurate cutoff. The server's freshness check rejects at `.093Z` because it checks for age strictly greater than 14 days. This injected replay does **not** exercise live ref selection or reveal which hosted error was swallowed.

This demonstrates that the current age checks **can cause** the observed downgrade on both server and client; it does not prove that a hosted instance encountered this particular error instead of another suppressed load failure. It is not evidence of a Next.js caching defect. The installed Next.js 16.4.6 route-handler documentation says route handlers are not cached by default; the API also returns `private, no-store`.

Reproduce from a clean, isolated consumer checkout at exact commit `252003356c43154c7702b6f69f5719c982cf8e53` with its dependencies installed, against the exact immutable feed revision. The command asserts the consumer checkout identity before loading it. This is a read-only online diagnostic of injected server/client inputs, not a live-ref selection test, a publication, or a replacement for deterministic regression tests:

```sh
test "$(git rev-parse HEAD)" = 252003356c43154c7702b6f69f5719c982cf8e53 || { printf '%s\n' 'Wrong consumer checkout'; exit 1; }
git diff --quiet && git diff --cached --quiet || { printf '%s\n' 'Consumer checkout has tracked changes'; exit 1; }
node --import tsx --input-type=module <<'NODE'
import assert from 'node:assert/strict';
import {fetchPublicationRevision,publicationHash} from './scripts/weekly-publications-feed.ts';
import {createPublicationSourceServer} from './src/lib/publication-feed-server.ts';
import {loadNavigationPublication} from './src/components/publication-source-provider.tsx';
import initial from './src/data/publications/publication-charts.snapshot.json' with {type:'json'};
const revision='439f4f41cc1003032b8aa4b0b186676969b0384a';
const feed=await fetchPublicationRevision(revision);
assert.equal(feed.manifest.snapshotSha256,'7bbd3da4d2a6effe6d1c204d1aa18fa319dcb4e6966745b0f9c683da35e7206f');
const body=JSON.stringify({revision,snapshot:feed.snapshot,snapshotSha256:publicationHash(JSON.stringify(feed.snapshot,null,2)+'\n')});
for(const [label,time,expected] of [
 ['at-boundary','2026-12-21T05:41:31.092Z',revision],
 ['one-millisecond-later','2026-12-21T05:41:31.093Z','bundled'],
]) {
 const options={now:()=>new Date(time)};
 const server=await createPublicationSourceServer(initial,async()=>feed,options)();
 const client=await loadNavigationPublication({},'/field-velocity',initial,
  async()=>new Response(body,{headers:{'Content-Type':'application/json'}}),options);
 assert.equal(server.revision,expected);
 assert.equal(client.source.capturedAt,expected==='bundled'?initial.source.capturedAt:feed.snapshot.source.capturedAt);
 console.log(label,server.revision,client.source.capturedAt);
}
NODE
```

## Mechanism and constraints

- `src/lib/publication-feed-server.ts` first validates the bundled snapshot, then loads the ref and rejects candidates over 14 days old. `retainingPublicationReader` in `scripts/weekly-publications-feed.ts` suppresses failures and keeps only the process-local previous release. A cold process starts with the bundled snapshot. A warm process can retain a previously accepted release after later load failure.
- `src/components/publication-source-provider.tsx` independently checks the same 14-day age. A fresh document begins with the bundled snapshot; its path-level state is document-local and cannot recover a previous process's state. Its settled request is retained for the same pathname: an already-open client does not automatically refetch or enforce an active expiry merely because time passes. A pathname change can trigger a new fetch; reload starts a fresh document. Thus changing only the server age check is insufficient.
- The latest feed is selected through the established repository/ref transport; its snapshot and manifest have size, normalized-byte, schema, hash and proof-binding checks. The application also checks endpoint compatibility and science coverage. These controls must not be replaced with acceptance of arbitrary URLs, arbitrary JSON, mismatched manifests, test-only snapshots, future timestamps, or silently stripped schema fields. A self-consistent hash alone does not authenticate an untrusted source.
- Process memory is not durable across cold instances. If the trusted feed is unavailable at cold start, this implementation has no durable copy of the December 7 release: simply increasing an age limit cannot guarantee retrieval during an upstream outage. No new data feed, bundled snapshot or source data is published by this review.
- Preserve the capture and retrieval dates from the actual source. Neither a request time, render time, cache time nor redeployment is a new scientific observation. Chart scope, detail views and downloadable exports must remain bound to the exact displayed release and carry an intelligible stale/last-good qualification.

## Decision required before a repair

The scientific source-method hold does not authorize picking a new OpenAlex method, and the current code does not specify an approved maximum age or behavior after a stale-continuity window. Choosing a number or pretending an in-memory cache is durable would invent a policy. Reviewers should decide:

1. **Trusted last-good authority:** Is the validated current data ref the sole authority for admitting a stale release on a cold instance, or is a separately pinned/verified last-good reference needed? What should happen if the ref changes to a valid but unreviewed scientific method? Existing publication controls and the method hold must remain intact.
2. **Bound, expiry and recovery behavior:** What maximum age is acceptable for a validated installed release, and what is shown after that bound: an explicit unavailable state, or the older bundled snapshot with a prominent accurate date and downgrade warning? The latter may display an even older acquisition. Decide separately for a warm server and an already-open client whether the bound is enforced on the next request/navigation or actively when time expires; next-event enforcement must not be described as active expiry. A warm instance or open tab must not silently appear to meet a hard active limit it does not enforce. Decide whether recovery requires reload/navigation or an in-place retry, and how the chart, warning and exact-revision download stay consistent during expiry and recovery.
3. **Cold upstream failure:** If the trusted feed cannot be retrieved, is a clearly qualified bundled fallback acceptable, or is a separately reviewed durable, integrity-bound last-good mechanism required? A source-unavailable error must not masquerade as a current acquisition. Any persistent storage or data installation would be a separate design/authorization question, not a hidden side effect of this PR.
4. **Presentation:** Approve where the exact acquisition date and stale/last-good warning appear on all four publication/researcher cards, their detail routes, and exports. Distinguish source age from the latest observed data year. Do not imply the held updater successfully ran.

## Implementation and acceptance gates after the decision

- Exercise a deterministic cold server **and** cold client against a validated installed release at the millisecond-precision existing 14-day boundary and one millisecond after; preserve original revision, source dates, values and export hash. Verify the approved maximum-age boundary and post-expiry behavior for both a previously warm server and an already-open client. Test the chosen enforcement timing (next request/navigation versus active expiry) and chosen recovery (reload/navigation versus in-place retry), including a settled same-path request. Assert that displayed data, qualification, revision and downloads change consistently through expiry and recovery.
- Reject future-dated, malformed, oversize, schema-invalid, hash/manifest-mismatched, test-only, untrusted and incompatible-coverage candidates without accepting them as last-good. Exercise transport errors, cache retention, independent fresh-document/cold-process behavior, retry and recovery to a later valid release. Verify concurrent request coalescing and no-store behavior.
- Check real rendered chart cards, detail routes and displayed-revision downloads for visible, truthful qualification and traceable values. Test ordinary fresh data and bundled fallback as well as stale data. Run focused and full relevant tests and typecheck, comparing existing failures against the same base; obtain independent review.
- Consumer source files are included in the publication manifest's runtime attestation. A future reviewed implementation must separately plan the post-merge reviewed-runtime reconciliation against the installed manifest before the weekly publisher can resume; do not alter runtime hashes or bypass the method guard in this draft.
- A local replay or opened PR is not hosted adoption. No merge, deploy, access change, source publication or updater-state write is authorized by this document.

## Baseline test context

At base `252003356c43154c7702b6f69f5719c982cf8e53`, the publications-focused Node glob ran 185 tests: 183 passed and two failed. The failures were `annual legend matches the blue neurotech series` and the existing exact Vercel-branch configuration assertion (which already omits the `feat/chart-branding-only-20261124` branch present on base). The same glob on this draft has the same two failing test names and counts; this draft's additional, branch-specific suppression is also not in that exact configuration assertion. `npm run typecheck` passed on both base and draft. These are not results for a proposed implementation.

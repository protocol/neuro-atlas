# Detached chart-readout cleanup — December 2, 2026

## Request and scope

Remove the detached `neurotechnology: 5 · brain-computer interface: 4` summary from the Neurotech search terms chart and check other charts for equivalent stray readouts. Feature branch only; no merge or production release.

The live reading was the Google Trends **latest complete week beginning November 22, 2026**, captured November 30. The numbers are normalized search-interest index scores on the two terms’ shared 0–100 request scale, not search counts or percentages. The paragraph repeated values already attached to the plotted points and source table.

## Change

Remove only the latest-week paragraph from the shared Trends detail renderer and its unused CSS. The unused/retired Neuralink brand-context renderer shares this component, so it also loses that paragraph; it is not being restored to public navigation. All points, series, dates, normalization text, legends, hover/focus/tap inspection, source tables, downloads and URL identities remain unchanged.

## Evidence

- Baseline source: `16e02912d0c8e44c6a12e1ac51d24664febc0b69`.
- `live-before-1440.png`: actual public supplied fragment URL before the change.
- `local-after-1440.png`, `local-after-390.png`, `local-after-320.png`: actual Chrome captures of a production build on loopback, using the unchanged public-launch/access code and real source feeds. These are **local QA**, not hosted preview or production-after captures.
- `local-hover-1440.png`: native pointer inspection still shows the exact point’s date, term, score and Google Trends source.
- `browser-report.json`: each viewport retains 309 plotted complete-week points and all 158 source rows, exactly reconciled to the JSON download linked by that render. No detached latest summary, no resting source popup and no document overflow. Native Escape dismisses the popup first, then the chart. The dedicated `/neuro-atlas/field-velocity/neurotech-search-terms` page is checked too.
- Mobile plots retain their existing internal horizontal scrolling; this change does not redesign that behavior or claim physical-phone testing.

## Cross-chart audit

`rendered-chart-inventory.json` records all **25 persistent graph pages across 8 renderer families**, with exact page-title checks and rendered supporting-text inventory. A separate source review inspects the shared renderers, including the retired Trends sibling.

Other similar-looking text has a distinct role:

- **Citation latency:** a dated reading (`10.0 years (2023)`) with units, repeated in its methodology. Another redundant latest-reading candidate; left unchanged rather than broadening this targeted Trends removal.
- **Recording hours, chronic recipients, BCI communication rates, image/resource footprints, tissue volumes, neuron counts, EM acquisition rates and proofreading effort:** visible observation-specific approximation/lower-bound keys (`≈`, `>`, `≥`). Some are wordy, especially BCI rates and tissue volumes; deleting them would erase qualifications from the resting chart. Preserved.
- **Synapse counts and acquisition efficiency:** compact all-approximate notices; acquisition efficiency also identifies prospective PEEM and the ExA-SPIM author estimate. Preserved.
- **Fit keys, units, axis-break descriptions, legends and source links:** meaningful chart context, not stray readings. Preserved.

Other than the Citation latency repeat, no further equivalent orphan latest-reading summaries were found in the other public renderer families. This is a scoped readout audit, not a claim that every aspect of chart design is defect-free.

## Test/review closure

`test-summary.json` records the executed checks. The full repository suite has **2,013 passes and 67 failures out of 2,080 tests**. Every one of those 67 failed cases was replayed on the untouched baseline revision and failed with the equivalent assertion payload; no new failed cases were found. Diagnostic comparison excludes only root/line locations, stack frames, timing and a random React fiber property suffix. The focused Trends/point-detail run has 160 passes and three baseline-reproduced failures (one held-branch configuration expectation and two focus-wrap expectations). No failing expectations were relaxed.

Both new readout regressions passed after failing correctly on the original renderer. Production webpack build and TypeScript passed, as did changed-component ESLint. The initial Turbopack attempt could not resolve the external symlinked dependency tree; webpack used that same installed dependency set without any source/configuration change. Independent code review returned PASS with no P0/P1 findings; native screenshot inspection also passed the scoped removal bar.

# Explicit deep-chart navigation — December 2, 2026

## Tested artifact

Runtime **`89cc90af18a3befb99f40ec4f0d46a1636833a28`**, based on main `16e02912d0c8e44c6a12e1ac51d24664febc0b69` (including PNG-only copying).

- [Explore / latency](https://neuro-atlas-ebiocm657-protocol.vercel.app/neuro-atlas/field-velocity#latency-compression)
- [Deep latency page and category carousel](https://neuro-atlas-ebiocm657-protocol.vercel.app/neuro-atlas/field-velocity/latency-compression)
- [Selected BCI example](https://neuro-atlas-ebiocm657-protocol.vercel.app/neuro-atlas/field-velocity/bci-information-transfer-over-time?chartHidden=bci-information-transfer-over-time%3Aspeech&chartModel=bci-information-transfer-over-time%3Afit)

Git-triggered deployment `dpl_3W9L5duyL67L2ScLvS4zxD7tMoHm`: READY, nonproduction, exact source/project and branch alias read back. Production remained `dpl_9Q6tYei3RW1fox4xr77mGK19Z1A3` / main16e0291 during preview verification. This publication adds evidence only after the tested runtime; no merge or production release.

## Implemented

1. Explore titles are ordinary headings. A separate named native expand-icon link, using the Explore card glyph, opens the exact selected deep page with normal pointer/keyboard activation. Title double-click does nothing; internal navigation is untagged and Back restores selected exploration.
2. All25 chart URL actions say **Copy deep link**, including accessible names, feedback and denied-clipboard fallback. Deliberate share UTMs and actual selected-state preservation remain; copying does not navigate the sender. PNG-only clipboard copying stays separate.
3. Deep pages replace the name list with actual Explore preview cards in a horizontally scrolling same-category rail, excluding the current chart. All25 identities reuse the existing SVG producers, labels and source scopes. No static stand-in plots or full-catalog hidden mounts. Native peer links open peer deep pages; peer copy/PNG actions retain their default/source-qualified view rather than inheriting an unrelated primary-page recording view. Keyboard focus reveals offscreen cards locally.

The changed narrow header action row wraps its full labels, rather than retaining the inherited320px Download PNG clipping. No new chart branding, scientific-data, measurement/fit math, authentication, slug or legacy-alias change.

## Verification

- Production build/TypeScript and targeted ESLint passed at the exact runtime. Required Contributor checks passed, including frozen install/typecheck/build.
- Critical37/37; prefixed27/27; affected old prefix-parser checks2/2. These overlap, not an additive unique total. Other focused controls33/33. Actual per-file totals: [test-totals.json](test-totals.json).
- Independent full review found a peer recording-view leak and an old label-prefix parser; both were reproduced and fixed with RED→GREEN. A native keyboard-reveal failure was also reproduced and closed using the existing Explore handler. [Original findings and bounded independent closure PASS](review-summary.md) are retained, not overwritten.
- Actual hosted Chrome:24 header cases (four families×1440/390/320×light/dark),30 carousel cases (five categories×three widths×two themes), five actual peer-pointer navigation cases, and three selected expand→Back→native clipboard→fresh recipient journeys. All changed header controls contained/nonoverlapping; ordinary titles,44px narrow expand target, last-peer local focus reachability and no document overflow checked.
- Actual related-recording Copy deep link and Copy PNG were invoked from a BCI page carrying an extraneous optical recording parameter. Native clipboard read back only `image/png`,386429bytes,2400×1892; decoded image inspected as the historical/default electrical view. The source page and primary registration remained; temporary peer host cleaned up.
- All25 pages /50GET+HEAD checks, correct canonicals, preview noindex and unknown404 passed. Existing scientific inputs and full primary renderer are preserved. Preview/current production publication API revision and snapshot hash match; source-bound readback is [live-publication-source-parity.json](live-publication-source-parity.json). Screenshot timing is not a claim that every local/hosted provider snapshot was identical at capture.

Responsive browser emulation is not physical-phone certification. No receiving-editor paste or production verification is claimed.

## Retained baseline qualifications

A broader baseline/candidate affected batch was **cancelled, not passed**, after old raster/export and long alias cases exceeded its useful bounded scope. Complete green repository-wide results are not claimed. Its five completed baseline failure signatures matched exactly: old all-SVG golden, two null-element export/copy assertions, and two old acquisition-title assertions. Their diagnostic values were compared, not blindly rehashed. The new Trends fallback-regex and both label-prefix parser issues were corrected and their focused checks passed. No scientific snapshot was regenerated.

## Actual captures

Before, current production at16e0291:

![Before Explore header](before-explore-header.png)
![Before related name list](before-related-list.png)

After, hosted89cc90a:

![Explicit expand and deep-link action](after-explore-header-1440.png)
![Narrow header with complete controls](after-explore-header-320.png)
![Real same-category preview carousel](after-related-carousel-1440.png)
![Narrow related preview rail](after-related-carousel-320.png)
![Actual related-recording native clipboard PNG](recording-peer-native.png)

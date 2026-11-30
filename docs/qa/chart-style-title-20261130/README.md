# Chart consistency and Explore title navigation — November 30, 2026

## Verified preview

[Open Field velocity](https://neuro-atlas-rjic1eaeu-protocol.vercel.app/neuro-atlas/field-velocity).

Hosted Git source: `9433d84b8671e79e6a856e788cf2acf2578f5549`. Runtime source is byte-identical to final local production build `99a42ea8ac8962ed6a1262a2d00557ef659a8869`; the descendant adds tests only. This directory is later evidence only. No main merge or production deployment.

## Changes

- Shared 2px screen-space series/fit strokes and 1px grids/references; named interval/reference-tick/separator roles. SVG resizing no longer changes comparable line weight.
- Shared default categorical palette and exact repeated fly-scope/Neuralink identity mappings. Species, BCI task/method, acquisition-method, recording-dataset, sector/status colors and quantitative Sankey widths remain meaningful exceptions. Scientific observations, source objects and fit math unchanged by styling.
- Double-click the real Explore heading to open its dedicated page with the current selected view. Ordinary single clicks stay put; focus+Enter is the accessible equivalent. Internal navigation has no share UTMs; explicit Copy link keeps the established share tuple.
- Current-main neuron reference/provenance controls compose with the chart-page architecture. A queued-neuron image/link mismatch found by independent review was fixed with captured-spec/actual-owner/request binding and its queue regression.
- Narrow selected-view guidance sits below Copy link, rather than shrinking its grid beside prose.

## Real evidence

- Node24 production build and TypeScript passed on final runtime source.
- Independent source/code review of `1f88a16` PASS (the later two-rule CSS correction has separate parent/native closure), including closure of the queued-neuron P1 with the complete binary binding matrix and public queue probes.
- Native hosted Chrome: 36 painted-style cases (6 families × 3 widths × 2 themes), all comparable lines 2px, grids 1px, no document overflow.
- Five actual title journeys: selected BCI double-click at 1440/390/320, browser Back to selected Explore and one-action Escape; publication Enter and Trends double-click at 390.
- Three actual Copy link→fresh recipient journeys preserve plotted selection, models, overview search/rails/scroll/focus and explicit share UTMs.
- All 25 chart pages: 50 GET/HEAD responses, canonical/noindex checks; unknown chart404.
- Actual Download PNG handlers exercised for Trends, annual publications and historical recordings. All three native PNGs decoded and visually inspected. Existing image-export branding was not changed.
- Three hosted header-guidance cases show no overlap at 1440/390/320.
- Final focused regression run: 338 tests / 336 pass / 2 fail / 0 cancelled. **Not a full-suite-green claim.** The two remaining historical render snapshots are `bci-sensory-context.test.mjs` (all-default/preview SVGs; already failed before this pass) and `neuron-reference-lines.test.mjs` (unrelated-main markup/export golden, first tissue-cm3 hash). Historical goldens were not blindly rehashed or broadly ignored. Source/data mutation guards and the reconciled byte ledgers pass.

## Release/freshness boundary

Preview only; PR remains draft. Main advanced during this pass with separate related-tools PR #157 (`4d37413`); this pinned preview does not include that addition. Branch was reported MERGEABLE/BEHIND, not current or merge-ready. No production/main action by this work. Production readback unchanged from the immediate pre-preview intake: `True`.

Responsive/browser pointer emulation is not physical-phone certification. No receiving-editor image paste, public feedback submission, live analytics-delivery or retrospective general-security certification is claimed.

## Screenshots

`before-trends-1440.png` is the original Nov25 preview source `20a5939`, captured November 30. All after images are actual hosted screenshots of the new preview source above, not mockups. No charts were redrawn for these captures.

# Multimodal Brain Map related-tool link

Scope: add one compact external link beneath the Mapping Scale charts in Field Velocity. No chart data, evidence, source-directory entries, navigation, routes, redirects, or access settings changed. Target: https://atlas.neuro2.ai/.

Runtime revision: `4de65c2042610697866a421a071bd279e3c6bea8`.
Base: `a5931c3951a486ff6d2fab2393fc55f971589882`.

## Passed

- Regression observed RED before implementation: zero approved links vs one required.
- `node --import tsx --test tests/metrics-related-tools.test.mjs tests/metrics-chapters.test.mjs`: 3 passed. Checks exact URL/name, external/new-tab labeling and safe rel attributes; correct category; exclusion from chart cards, chart count and navigation; collapse/reopen visibility.
- Targeted ESLint for `src/components/sections/metrics-section.tsx`.
- `npm run typecheck`.
- `npm run build` (Next 16.4.6 production build).
- Actual production server `/field-velocity`: HTTP 200 and exact approved link.
- Headed Chrome: 1440px desktop, 390px mobile and 320px mobile. Mobile inner/client/scroll widths match requested width. Related-tool row remains below chart rail and within viewport. Light/dark rendering and native collapse/reopen checked. Keyboard focus outline verified as 2px solid.
- Independent code reviewer: PASS, no material issues, candidate `4de65c2` against base `a5931c3`. Browser evidence independently inspected by parent.

Screenshots are from the local production build, not production or a hosted preview. `desktop.png`: desktop light; `mobile-320.png`: 320px mobile; `dark-keyboard.png`: dark keyboard-focus state.

## Broader checks are not green

A full `npm test` run was stopped after approximately six minutes after unrelated failures were observed; it did not finish and its cancellation counts are not regression counts. Three observed failures were individually replayed on the unchanged base and candidate:

- `bci-sensory-context.test.mjs:175`: acquisition-economics default/preview SVG hashes differ from the pinned fixture. Actual and expected hash maps match exactly between base and candidate; all other map entries match their expected values.
- `chart-sharing.test.mjs:212`: null `textContent` access in the existing Bounded evidence test, same location/type on base and candidate.
- `chart-sharing.test.mjs:257`: null `textContent` access in the existing curated-image test, same location/type on base and candidate.

Other incomplete full-suite results were not exhaustively classified. A later `tests/metrics-*.test.mjs` run reached the 120-second execution limit, so it is also incomplete. Neither run is represented as a full-suite pass. No unrelated tests or chart data were altered to hide these results.

## Release boundary

Feature PR only. Not merged; no production deployment authorized or performed. Existing published Neuro Atlas URLs are unchanged and require no new redirects.

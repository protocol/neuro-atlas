# Missing milestone company logos — December 2, 2026

## Scope

13 official company icons replace initials in 24 existing milestone records. The shared manifest also fills 7 existing BCI Funding Index company logos. No company additions, financing changes, new evidence claims, route changes, redirects, merge, or production release.

Added: Envoy Medical, NeuroPace, Augmental, Epia Neuro (existing EpiAneura record), SubSense, Coherence Neuro, Hemispheric, NeuroBionics, EON Systems, Nanochap, Zhiran Medical, BCI-Sonics, and Active Technology.

The source manifest is `data/logos/manifest.csv`; `data/logos/milestone-additions-sources.json` records official page/asset URLs, exact output hashes and dimensions, and transformations. Source bytes are unchanged except the documented lossless WebP-to-PNG conversions, Active's official SVG rasterization with a white contrast matte, and transparent square padding around Nanochap (no mark cropping).

Five company fallbacks remain: Forest Neurotech, Echo Neurotech, NeuCyber NeuroTech, Conmind, and Xinsheng Shijie. No generic website-builder favicon, another company's logo, institution logo, or invented mark was substituted. This was a bounded fill, not an exhaustive logo hunt. Logo/trademark reuse licensing is not independently established.

## Verification

Runtime/assets: `3aa2ef3` (screenshots captured from its production build, local loopback, not a hosted deployment). Before: public Milestones on production `16e0291`.

- Fresh `npm ci`.
- 28 focused company-logo / Milestones tests pass, including regeneration, exact source integrity, square assets, timeline geometry, scope reconciliation and existing event assertions. Tests first failed on missing logo mappings before integration.
- `npm run typecheck` and `NEXT_PUBLIC_BASE_PATH=/neuro-atlas npm run build` pass.
- Changed test files pass ESLint.
- Semantic comparison to fetched main: all non-logo milestone and Funding Index data are identical. No runtime component/config/routing change.
- Headed Chrome: actual `/neuro-atlas/milestones` at 1600px desktop and 390/320px mobile; light and dark; real Hemispheric hover still shows the source details.
- All 13 new served assets decode; all 73 rendered milestone images load in the 2026 timeline state. Document client/scroll widths: 1585/1585 (1600px desktop with scrollbar), 390/390 and 320/320 mobile. Timeline's intended local horizontal scrolling remains.
- Dark QA caught Active's black transparent mark disappearing in the dark lane. Fixed by compositing white behind the unchanged official mark; final screenshots use the corrected asset.
- Full default `npm test` was attempted but hit the 240-second execution limit with broad parallel-run promise/event-loop cancellations. **No full-suite-green claim.** Focused tests were rerun with `--test-concurrency=1` and all passed.

Screenshots are real browser captures: `before-desktop.png`, `after-desktop.png`, `after-dark-desktop.png`, `after-mobile.png`, `after-mobile-320.png`. `browser-results.json` records the observed local runtime checks.

No URL behavior changes, so existing compatibility coverage is retained without a new redirect.

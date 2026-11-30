# CorTec grant date verification

Runtime revision: `2775c61ba18112e035c830c72bc48d9d6048a551`. Later compatibility-test commits leave the runtime and data unchanged.

- CORDIS's structured record gives the grant-agreement signature as April 6, 2023, with a €2.5m EU contribution to CorTec. The checked-in source excerpt preserves the distinct project and registry-update dates.
- Exactly one canonical milestone and its generated record change date, precision, basis and note; every other milestone, amount, source and ordering remains unchanged. The Funding index payload is byte-identical to main.
- Production webpack build, TypeScript and scoped ESLint passed.
- Local production-build Chrome checks passed at 1440, 390 and 320 pixels. The CorTec source context and historical card display April 6, 2023. Mobile document width equals the requested width. Capital filtering hides/restores the historical cards; keyboard focus opens the CorTec detail and Escape dismisses it.
- All nine served client script assets matched the corresponding build files. Screenshots are from the local production build; the before image shows the current public page captured November 30, 2026.
- Independent runtime/data review passed. A separate in-memory replay of the original undated record preserves the Date unknown shelf and emits no fabricated time element.
- Historical financing/copy fixtures stay immutable. An exact, pinned correction delta preserves their earlier checkpoints; raw current tests verify the actual corrected record.
- The full baseline suite has 1,861 passes and 36 pre-existing failures. The integrated full comparison is pending; this document will be updated with its outcome.

The plotted timeline remains 2024–2026. Three already-sourced historical records, including the corrected CorTec grant, are accessible below it. Routes, access controls and financing totals are unchanged. These are browser pointer/keyboard and viewport-emulation checks.

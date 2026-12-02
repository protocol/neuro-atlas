# Dedicated chart pages: tabbed supporting inspector

**Current-main follow-up:** [CURRENT-MAIN.md](CURRENT-MAIN.md) records the bounded integration of the separately merged Google Trends cleanup. The original implementation/closure evidence below retains its tested revision labels.

## Requested artifact

Real Neuro Atlas deep pages keep their chart, controls, sharing actions, and legend in the main canvas. Supporting evidence moves into a right-hand **Sources / Method / Data** inspector on desktop, and below the chart on narrower screens. The existing related-chart carousel follows the evidence. This implements the approved tabbed mockup, rather than publishing the standalone mockup as the product.

## Source boundary

Initial implementation reviewed/tested locally: `94d6d23591c1aa37df3911121bff1ef3bc91a695`; final corrected runtime `136c15105fd98c1e26aa28fe0214868da4706e2a`, against prior PR165 head `7190e789a1f497225707e9a671e1fc0163d17282`. The build is a real Next.js production build with `/neuro-atlas` base path, canonical public-site metadata, and nonindexable preview configuration. No source data, dependencies, hosting configuration, scientific golden files, or new chart branding changed. Merge and production remain separate.

All 25 dedicated identities are implemented through their real producers and source components. Latency Sources exposes all five real endpoint/source pairs plus the existing review credit and checked date. Other families use their own actual records. Point details begin empty and populate from the actual focused/hovered/pinned observation. Tabs, hiding/reopening, keyboard focus, clearing, and first-Escape dismissal work without altering the chart's selected view.

## Reconciled local verification

- Production build and TypeScript: pass. Served client assets matched the pinned build.
- Final new/bounded tests: **72/72**. Affected existing tests: **72/72**. These are bounded sets, not a whole-repository-green claim.
- Changed TSX/test ESLint and `git diff --check`: pass.
- **169** protected data/library/asset/config/dependency blobs unchanged.
- All **25** SSR pages match across title, renderer, source tables, scientific data attributes, source URLs, and source-download payloads: **150** exact semantic comparisons, including **686** table rows and **242** unique-per-page source URL references.
- Independent SSR geometry comparison retains all **2,397** SVG node templates and their enumerated coordinate/path/transform/domain attributes exactly. Responsive painted sizes intentionally differ.
- Actual browser source/table/identity/value comparison: all **25** pages match the previous hosted baseline. The only enumerated accessibility delta is adding actual accessible names to the two existing application-event marks; their event identities/data remain intact.
- **64** actual browser layout cases: eight renderer families ×1600/1440/390/320px ×light/dark. No document overflow; single primary chart registration; real populated Sources; no invented initial point or eager peer export host.
- **8** additional breakpoint/tablet cases at1200/1199/1024/768px: correct right/below placement, document/action containment, and usable Data flow.
- **24** native tab/hide/reopen/focus interactions across eight families and1600/390/320px.
- **11** native point cases across all eight families, including narrow latency/application-event cases: keyboard pin, exact trigger-to-detail ARIA linkage, real source links, first Escape clears and restores the same trigger.
- **3** actual selected BCI journeys at1440/390/320px: plain heading does not navigate on double-click; explicit expand opens exact selected deep view; Back restores Explore; actual Copy deep link clipboard carries scoped selections and deliberate share attribution; fresh recipient matches.
- Actual primary Copy chart and Download PNG:2400×1532. Clipboard is **image/png only**. Decoded pixels match exactly, despite OS clipboard PNG re-encoding.
- Actual related-recording clipboard PNG:2400×1860, image/png only; default peer identity is not polluted by unrelated primary recording state, source page preserved, temporary export host cleaned.

## Images and evidence

All `after-*` images here are actual browser screenshots of local production builds, not prototype renders. Unchanged initial surfaces are retained at94d6d23; the date/hide closure images are from136c151, as individually recorded in the image manifest. `before-layout-1600.png` is the actual prior hosted layout at7190e78. `primary-native-download.png` and `peer-native-clipboard.png` are actual product-generated PNGs, not page screenshots. The local PNG footer correctly names its loopback test origin; it is not a hosted export capture. `image-manifest.json` binds these files by SHA-256.

The compact JSON receipts separate source/geometry parity, native layout/point interactions, clipboard/download output, and selected-view sharing. Detailed execution logs and immutable before/after snapshots remain in the private task evidence archive; those are not substituted for the rendered screenshots.

## Review and located corrections

Independent full review of94d6d23 was CANDIDATE with two P2 findings, not a pass. Both were reproduced and fixed at136c151. Independent bounded closure at136c151 returned **PASS** on both findings, with33/33 focused tests and paired prior/candidate source/lifecycle probes; no new P0 found. This does not imply a second full-site review or release authority.

The corrected Sources cards show all13 real source dates/bases separately from their graph years; hidden pinned evidence stays inside the hidden inspector, not a floating body popup. Native closure covers9 cases across five families and1600/390/320, including exact source date/basis inventory at all three widths. Final source/table/download/geometry gates remain exact.

## Qualifications

This is not physical-phone touch certification or a receiving-editor paste test. Wide plots and source tables scroll locally on narrow screens; Data retains complete source tables rather than hiding columns or fabricating summaries. JavaScript tabs require hydration; server HTML retains the existing inline evidence fallback for no-JavaScript users.

An initial primary export harness incorrectly waited for the button label to become `Copied`; the real producer reports `PNG copied.` in its status region. The corrected native replay passed without a product change. Existing unrelated historical snapshot/null/title failures remain unrehashed and are not represented as green here.

Hosted deployment identity, HTTP checks, screenshots, independent review verdict, and final PR state are added only after actual readback; local evidence does not by itself claim a published preview or production release.

## Located-review corrections at136c151

The initial independent review found two P2 presentation/lifecycle issues. BCI Sources now shows each real source-owned date and date basis separately from the graph year, including Bacher2015 versus first online publication2014-11-10; it no longer promises a date in a different tab. Hiding a pinned inspector now keeps its evidence hidden instead of converting it into a floating body tooltip; reopening retains the chosen point. Six new RED→GREEN regressions, final72/72 affected checks, production rebuild,11 exact served client-asset matches, and9 actual native closure cases across five families and1600/390/320px pass. All13 sourced BCI date/basis records are verified at all three widths. All25 SSR semantic/geometry comparisons and169 protected blobs remain exact at136c151. Prior source/data, sharing/export, and unaffected layout evidence is retained under its original tested revision.

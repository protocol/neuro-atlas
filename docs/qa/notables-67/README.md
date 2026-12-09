# Notables #67 — native render evidence

These are actual headed Chrome screenshots of **local standalone production builds**, not live or hosted-preview captures. No auth, noindex, routing or application code was changed to obtain them. Public production was inspected read-only before capture; the proposed records have not been merged or published by this workflow.

- Before runtime/data source: `d3209f28216759b03bb51a91462ff97b92161f91`.
- After runtime/data source: `3b0c72be45694d6d97e59a3e8687e2e93d8a023e`.
- Captures: `/milestones` and `/funding` on separate loopback-only Next production servers built from those exact sources. Later commits change only tests/evidence, with runtime/data equivalence checked separately.
- Desktop viewport: 1,440 × 1,300. Narrow Axoft viewport: 390 × 1,000, with document/client/scroll widths all 390. Pointer/viewport emulation does not establish physical-phone touch behavior.

## Observed data

- Three new 2026 marks render with the exact canonical source links: Axoft research (November 19), Paradromics NVIDIA partnership (November 23), Neuralink LINK study authorization (November 25).
- 2026 timeline summary: clinical/regulatory 29→31; commercial 12→13. Financing stays **$2.0b / 29 financing records / 3 awards**.
- Funding index company detail: existing Neuralink BDD retained, one new IDE-class marker added with the company-announcement and investigational-use qualifications. No financing, investor, company or as-of change.
- The Axoft tooltip retains temporary intraoperative use, undisclosed cohort overlap, announcement/procedure distinction and preliminary company-reported evidence. Counts occur only in the timeline note; no implant-count/field-velocity series was changed.

## Files

- `before-milestone-timeline-1440.png`, `after-milestone-timeline-1440.png` — matched timeline views.
- `before-neuralink-regulatory-1440.png`, `after-neuralink-regulatory-1440.png` — matched Neuralink company-detail regulatory sections.
- `after-axoft-detail-390.png` — full source-qualified Axoft tooltip.
- `after-neuralink-detail-1440.png`, `after-paradromics-detail-1440.png` — affected timeline tooltips.

## Check qualifications

The original main full suite has **99 failures in 2,148 tests**; this proposal does not claim a green whole suite. Build and typecheck passed. The newly added exact-delta/render tests pass; inherited frozen-checkpoint readers receive only this issue's pinned exact inverse, with original baseline hashes retained and unrelated mutations preserved. Complete final-suite and independent-review receipts are retained privately and summarized in the PR. The pre-existing source-inventory gap (`atlas.neuro2.ai`) remains unchanged; this proposal adds no missing evidence URL.

Approval required — no auto-merge.

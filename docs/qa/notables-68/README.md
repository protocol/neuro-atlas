# Notables #68 — rendered evidence

These are genuine **local production-build** screenshots of `/neuro-atlas/milestones`, not live production or hosted-preview captures.

- Before source: `75485269cb885e90ffb664b4caff31dfd2bcbd2b` (untouched main).
- After source: `f7d4b52683b07cae70556fa0a56eded8619d20df` (corrected data and tests, independently reviewed).
- No application, auth, noindex or base-path changes. The app's actual post-launch behavior was used; no authentication bypass was introduced.
- Candidate: frozen npm install, typecheck and native Turbopack production build. Baseline: same installed dependencies; webpack production build after Turbopack rejected sibling-symlinked dependencies. The failed baseline attempt remains in the private run receipts.
- Browser: headed Chrome through browser-harness. Desktop widths 1440px; narrow captures 390px use viewport and pointer emulation, not a physical phone.

## Screenshot inventory

1. `before-milestone-timeline-1440.png` — full affected timeline and financing readouts before.
2. `after-milestone-timeline-1440.png` — same surface after. The full timeline grows from 138 to 144 records. The 2026 view retains $2.0b / 31 financing records; awards change 3→6 and clinical/regulatory records 35→38.
3. `after-1-neuroxess-390.png` — source-qualified speech-BCI registrational-trial announcement, not a marketing approval or first-implant claim.
4. `after-2-neuralink-1440.png` — company-reported independent robotic-arm use, publication date and investigational caveats.
5. `after-3-axoft-1440.png` — $1m grant and separately attributed CEO report of an opened ISO 7 foundry, without an invented opening date or full-project completion.
6. `after-4-neurobionics-390.png` — $850,000 award under broader neurotech, not a BCI-specific award or the November ARIA grant.
7. `after-5-neuralink-1440.png` — exact $5,842,037 TSIF grant, distinct from the more-than-$100m project investment.
8. `after-6-paradromics-1440.png` — approved eligibility amendment, with site implementation still pending.

Every added marker was located by its exact source URL and company/activity label; native hover exposed its complete note. Tooltip and document bounds were checked at the capture width. The native BCI-only control excludes the new NeuroBionics award and retains the other five additions. `native-results.json` and `bci-scope-result.json` contain the actual rendered readbacks.

The source-qualified proposal changes no Funding index rounds, amounts, companies, regulatory markers, FX or review/as-of dates. The three standalone awards do not enter financing totals. Images document the proposed data; they do not imply approval, merge or publication.

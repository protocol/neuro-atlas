# Remaining chart-readout cleanup — December 2, 2026

## Scope and revisions

Follow-up to merged PR #166. Lukas asked for the other detached chart readouts to be fixed in a **new PR**.

- Initial baseline: `4a0e7128b2a5bc9ec1316a02f2006e53fbc94919` (merged #166).
- Final current-main baseline: `9d9dce70b120ea89c2fd11dce2182b3032ec3cac` (newly merged #165, integrated before delivery).
- Final application code: `269fb2c2b02b6612ba4d9c34a9d922bdf7851ea6`.
- Screenshots are actual local production builds mounted at `/neuro-atlas`, not hosted-preview captures. The native PNG correctly contains the loopback origin used to exercise the export.
- No data, source records, published URLs, methodology, chart export code, or access/indexing settings changed. No merge or production deployment is authorized by this work.

## Changes

1. Remove the repeated latest-value paragraph from Citation latency's methodology area. Retain the preview reading, series, intervals, under-indexing warning, source values, and downloads.
2. Remove the loose per-observation qualification lists from these eight compact previews. In the expanded/dedicated charts, replace the lists with only the relevant symbol meanings (`≈ Approximate`, `≥ At least`, `> Greater than`) and a **Data and sources** shortcut to the existing exact-value table.

| Plot ID | Public chart |
| --- | --- |
| `tissue-cm3` | Selected tissue-volume checkpoints |
| `largest-connectome-neurons` | Selected published connectomes — neuron counts |
| `acquisition-rates` | Selected EM acquisition rates |
| `proofreading-effort` | Reported project proofreading effort |
| `neuralink-cumulative` | Selected chronic intracortical recipients |
| `recording-hours` | Neural recording hours — selected datasets |
| `public-data-size` | Selected public image/resource footprints |
| `bci-bitrate` | BCI communication rates over time |

The preexisting concise all-approximate branch is unchanged. Approximation/lower-bound symbols remain with exact values in full-chart point details, source tables, and native export evidence. Essential scope notes, legends, dataset keys, and source links remain.

## Verification

- Production build succeeds; affected-component ESLint and `git diff --check` pass.
- **88 focused cleanup/inspector/evidence tests pass** after integration with current main, including source-qualified values, citations, accessible point labels, source-table shortcut/focus behavior, hide/reopen, and export registration. The inspector shortcut selects the actual dedicated Data tab rather than scrolling to a hidden table.
- **27 production-browser cases:** nine affected charts at 1440, 390, and 320px. Exact source table rows/links/downloads and plotted point identities/geometry are compared with untouched immutable main. All pass.
- **Nine standalone routes** open their intended titles and cleaned content. Legacy fragment routes still work. The source-table shortcut does not alter URL/history or background scroll.
- **24 fresh resting previews:** eight affected previews at the same three widths, no detached mixed-qualification notes and no inner-figure scrolling. The initial pre-#165 strict geometry comparison passed. After #165 integration, all mark identities/text inventories still match and final native screenshots were inspected, but the strict preview pixel comparison is **not certified**: the baseline sometimes retained an initial 560-unit viewBox while the candidate had reflowed to the measured card width. Actual measured differences are retained in `fresh-preview-geometry.json`; they are not normalized away or described as an exact pixel pass. Full-chart point geometry/source parity was rerun successfully against current main.
- **Eight real Download PNG actions** exercised and decoded. Eyewire II's `>25,000` neurons, Neuralink's `>50,000` hours, and POYO's `>100` hours remain in the native images.
- Independent source/UI review and final exact-fixture closure: **PASS, no P0/P1 findings**. The historical inverse fixture is pinned to raw Git bytes at the baseline and final code revisions; original scientific goldens are not regenerated or relaxed.

### Test-suite caveat

The broad test runs below predate #165 integration; the final integration reran the 88 focused tests and native matrix, not another full repository suite. The repository-wide suite is **not green**, and this PR does not claim otherwise.

- Initial full run: **2,014 pass / 70 fail** out of 2,084 tests.
- Final isolated replay of all affected helpers, changed tests, and prior failing files: **376 pass / 67 fail** out of 443 tests.
- The exact same 67 failed test names reproduce against immutable main; there are no newly failing names. Of their diagnostic blocks, 63 match after environment-path/timing normalization. Three already-failing raw file/markup hash checks naturally change with this intentional UI edit; one React Fiber dump varies by instance key. These differences are retained in `test-summary.json`, not hidden by comparing counts alone.
- The broad replay uses a detached worktree pinned to final code. No unrelated inventory, feed, funding, historical test, or data fixes were included to make the inherited suite appear green.

### Rejected intermediate evidence

An intermediate design put a symbol key above the compact SVG. Native review found that it displaced calendar labels under the existing capped-card footer, so it was rejected. Final compact previews omit that prose and restore original SVG placement; expanded charts retain the key. An early baseline capture taken before preview-width hydration settled was also rejected and replayed with an explicit SVG-width readiness check. Final accepted evidence is the geometry ledger and screenshots in this directory.

## Evidence files

- `tissue-before-desktop.png` / `tissue-after-desktop.png`: original numeric paragraph versus concise key and source-table shortcut.
- `compact-after-mobile.png`: final compact preview, with calendar labels in their original position and no additional prose row.
- `citation-after-desktop.png`: Citation latency without the duplicate methodology reading.
- `connectome-native-export.png`: real native PNG, including the Eyewire II bound.
- `dedicated-data-after-mobile.png`: actual Data tab revealed by the shortcut after the inspector was hidden.
- `fresh-preview-geometry.json`: all 24 final fresh resting previews.
- `modal-matrix.json`: all 27 affected chart/width cases.
- `test-summary.json`: actual run totals, baseline failure inventory, and diagnostic differences.

# Current-main integration — December 2

While PR165 was at its final handoff check, main advanced from16e0291 to **4a0e7128b2a5bc9ec1316a02f2006e53fbc94919** through separately merged PR166. The follow-up removes the detached Google Trends “Latest complete week” paragraph and its unused `.gt-latest` rule. It does not change measured values, plots, point-source inspection, tables, exports, URLs, or the retired sibling's navigation eligibility.

The feature incorporates that current main in runtime **23523ce632233f0ea4055d2c15b6974678ef7116**. Its runtime/test delta from the previously accepted inspector head exactly matches the incoming main patch after excluding only Git blob-index header metadata; patch content and whitespace remain literal. No merge conflict or new hand-edited product behavior was introduced. The inspector's Copy deep link wording, real point destination, Source/Method/Data tabs and preceding located-finding fixes remain intact.

## Focused verification

- Production build and TypeScript pass.
- Final inspector new/bounded72/72 and affected72/72 tests pass again.
- All three upstream-named Trends/Metrics regressions pass, without broadening this into an unrelated full-suite rerun.
- Changed Trends ESLint and diff whitespace checks pass.
- All25-page title/renderer/scientific data/table/source-link/download semantic snapshots remain exact;169 protected source/config/dependency blobs remain unchanged.
- Actual local Trends replay: eight width/theme cases at1600/1440/390/320 in light/dark, with three native source/tab/hide/reopen/point cases. The current admitted source release is awaited; every plotted date/term/numeric value/qualified label matches the actual source payload. The detached summary is absent. Pointer inspection verifies the actually hit dense mark; exact first-mark selection is tested separately by native keyboard pin, because neighboring weekly points can overlap at their real coordinates.

The second bounded composition review returned **PASS** at23523ce: exact incoming patch, retained deep-link/inspector behavior, no newP0. Its focused12-test run had10pass/2fail on both prior and candidate with identical failure identities/diagnostics: existing neurotech standalone/flat closed-table Shift+Tab assertions. No full-suite-green claim or unrelated focus fix is made. Earlier full review and DL01/DL02 closure remain valid on unchanged inputs. Source/visual/export proofs retained elsewhere here keep their original revision labels, rather than being relabeled as fresh full-product runs.

The new exact-head hosted preview is verified separately before the final PR handoff. Production advanced independently through the separately merged PR166; this feature remains unmerged and nonproduction. No production deployment or broader merge permission is implied by bringing current main into the feature branch.

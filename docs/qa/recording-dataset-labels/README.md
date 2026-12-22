# Recording-hours direct labels: release evidence

Runtime and tests: `6af39c2cbde37f8bbf46657f11c1f3fa9add5d3e`. Local production build with the `/neuro-atlas` base path and a task-owned headed Chrome window. Production was not changed.

- The chart names seven datasets directly. The TUSZ label identifies its eight connected releases and opens the latest plotted release; all 14 observation marks remain individually inspectable, including overlapping releases. Neuralink and POYO-1 retain `>` and BrainGate T15 retains `≈` on the plot and PNG.
- Direct comparison against main `76de87c97fed6a4d14731757963e8ac96d201577` found identical compact-card markup, 14 mark coordinates/radii/paints at matched width, TUSZ line coordinates, selected-data/source JSON and every recording-coverage row. The label placements do not change the existing axes. No archive files or chart routes changed.
- Native downloads were exercised at 1440, 1024, 390 and 320 CSS pixels. The replay checked matching coordinates and the TUSZ line, readable label bounds and leader clearance, the stationary scope note, and 14 coverage rows in each full PNG. Desktop Copy chart returned only PNG, with decoded pixels equal to Download PNG. Clicking the TUSZ label opened the 1,074-hour, 692-patient, 2,608-session v1.5.2 source record. Phone dimensions were emulated.
- The `year-in-review-recording-hours.png` candidate uses the native desktop export’s existing crop boundary to keep the plot, scope and branding without its coverage appendix (as the article figure does today). The footer alone was set to the public chart URL; decoded pixels above the footer matched the native download. The published article was not edited. `full-mobile-download.png` is the complete native export with its local-origin footer.

Replay: with a loopback `next start` and an owned browser-harness window, set `ATLAS_NATIVE_ORIGIN` and `ATLAS_NATIVE_OUT`, then run `browser-harness < scripts/qa/recording-dataset-labels-browser.py`.

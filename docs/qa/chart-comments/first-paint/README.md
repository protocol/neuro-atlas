# Comments first-paint verification

Production-mode `/neuro-atlas` build, Chromium desktop and responsive emulation, with the comment endpoints held independently by a browser-only loopback fixture. Counts, initials and transient errors are synthetic; the chart data and interactive components are the actual application. No hosted data or LabOS writes.

- The served overview and Latency compression HTML already contain the Comments buttons. There is no viewer state or thread in that HTML.
- At 1440, 390 and 320 pixels, an unknown count displays a dash, not zero. Clicking the overview control opens the selected chart and comments rail before either request returns. The title does not overlap its Comments button, including when two initials and the count arrive. Escape returns focus to the initiating control.
- On the dedicated chart page, the owner can open the drawer while its single request is pending. The count fills without resizing the button; Chart/Data controls remain vertically aligned, and Escape returns focus. A simulated 503 leaves the drawer open and permits a retry.
- The component suite also exercises confirmed feature shutdown and the keyboard fallback when a pending control disappears. The feature-off build flag still suppresses all comments UI and requests.

## Captures

- `overview-badges-pending.png`: overview while the counts are pending.
- `overview-popout-loading.png`: chart and Comments panel before the thread response.
- `deep-drawer-loading-mobile.png`: dedicated chart’s drawer with the thread still pending at 390 pixels.

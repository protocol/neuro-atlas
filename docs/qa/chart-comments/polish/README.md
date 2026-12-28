# Field Velocity comments polish — browser QA

Runtime source: `0d65860cd30072e0f18257e8392148fed5f41e5e`. Production-mode build with `/neuro-atlas` on loopback only. Genuine PostgreSQL 17.10 using the checked-in migration and four synthetic local comments on Neurotech search terms. These tests did not use a real LabOS account or write to staging.

- The overview rendered 25 distinct chart comment badges. The Trends badge showed the local count and initials and opened the exact Trends chart; Escape restored focus to the originating badge. At 390 px the badge shows the count without initials.
- The opener mounted the chart and comments panel before the delayed thread request was released. The dialog, chart and panel client widths were unchanged before and after it resolved (1338, 963, and 359 px).
- On the Latency compression deep page, the button and Chart/Data tabs shared a vertical center at 1440, 390, and 320 px. Desktop share actions shared the same center; mobile share actions wrap underneath. Opening the drawer and closing with Escape restored focus at each width.
- The narrow Trends date labels stayed within the chart card after the title wrapped. Mobile captures use Chrome viewport emulation.

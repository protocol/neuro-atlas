# Chart comments

Readers signed in with LabOS can discuss a chart where they read it: beside the chart in a pop-out, and in a slide-out drawer on the chart's deep page. Off by default.

## What readers see

- **Overview** (`/field-velocity`): a comment count beside each chart's expand control. When people have commented, desktop shows up to three initials. Both controls open the same chart.
- **Pop-out** (`/field-velocity#<chart>`): the chart and Comments panel open together. The panel shows a loading status until its thread arrives and stacks below the chart on narrow screens.
- **Deep page** (`/field-velocity/<chart>`): a 💬 count button next to the Chart/Data tabs opens a drawer from the right, modelled on newspaper comment drawers. Esc, × or the scrim closes it.
- **Signed out**: a "Join the conversation" card with the Protocol Labs mark, the number of people in the thread, **Continue with LabOS** and **Create a free account** (both open LabOS sign-in, where new members can register). Below it, a blurred placeholder. The server sends signed-out readers only the count and commenter names, never comment text.
- **Signed in**:
  - Composer (Enter posts, Shift+Enter adds a line), "posting as <name>" and Sign out.
  - **Pins**: hovering the chart shows a ghost pin; a click (not a drag, which stays the chart's range comparison) pins the next comment to that spot. Pins are numbered on the chart and in the thread; hovering one highlights the other.
  - **Saved view**: each comment stores the chart's exploration state at the time (hidden series, fits, baselines, metric — the chart's own `standaloneChartParams` query). Comments written on a non-default view show "View <name>'s chart · <what changed>", which applies that view; a bar offers Reset view.
  - Sort by Latest (thread activity), Most reactions (reactions plus replies) or Oldest. Remembered per browser.
  - Reactions (👍 💬 ❤️, toggle), Reply (one level deep, enforced by API and schema), Edit and Delete for your own comments. Deleting a comment hides its replies.

## Configuration

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_ATLAS_COMMENTS` | `true` at build time. Without it no comment UI renders and no comment request is made. |
| `ATLAS_COMMENTS_ENABLED` | `true` on the server. |
| `ATLAS_COMMENTS_DATABASE_URL` | Private PostgreSQL URL. Apply `db/comments/001-comments.sql` once with a migration role; the app never migrates at request time. |
| LabOS sign-in | Required. See [labos-sign-in.md](labos-sign-in.md), including `NEXT_PUBLIC_LABOS_SIGN_IN=true`. |

If the server configuration is missing, the comment reads answer `{enabled:false}`. Overview and deep-page controls stay hidden, and a build-enabled pop-out shows an unavailable message without sign-in or write controls.

### Isolated staging

Use the `feat/field-velocity-chart-comments` Vercel Preview branch only. Scope all staging values to that branch. Set `ATLAS_COMMENTS_STAGING=true` with the normal comments and LabOS flags. Use `ATLAS_COMMENTS_STAGING_DATABASE_URL` for an empty test-only PostgreSQL database; the staging runtime never falls back to the production variable. Apply `db/comments/001-comments.sql` using the migration role, then give the runtime role schema `USAGE` and only the table privileges it needs: `SELECT`, `INSERT`, `UPDATE` on comments and `SELECT`, `INSERT`, `DELETE` on reactions. Use the stable branch URL for all testing; the unique deployment URL and other hosts are refused in staging mode. See [LabOS staging configuration](labos-sign-in.md#staging).

Acceptance: on the preview's Latency compression chart, sign in with a dev LabOS account, post one disposable comment, reload and see the same comment, then delete it. Check that the normal Feedback trigger still accepts anonymous input without submitting a test issue, and that production comments and sign-in were left off.

## API

All responses are `private, no-store`. Writes need the site `Origin`, `Content-Type: application/json`, and a LabOS session; the author is always taken from the session cookie, never the body. A best-effort per-process budget limits each member to about one write every six seconds after a burst of 20.

- `GET /api/comments?chart=<slug>` → `{enabled:false}` · `{enabled:true, signedIn:false, teaser:{count, people}}` · `{enabled:true, signedIn:true, viewer, comments}`. Member ids never reach the page; `mine` flags mark the viewer's own comments and reactions.
- `GET /api/comments/overview` → `{enabled:false}` or `{enabled:true, charts:{[slug]:{count, people}}}`. One cookie-free request for the catalog; the server returns only public teasers for supported charts with activity.
- `POST /api/comments` `{chart, body, parentId?, pin?: {x, y}, view?}` → `201 {id}`. `body` 1–2000 characters; `pin` fractions of the plot box (top-level only); `view` the chart's canonical query string.
- `PATCH /api/comments/<id>` `{body}` and `DELETE /api/comments/<id>`: author only (`404` otherwise).
- `POST /api/comments/<id>/reactions` `{reaction: "agree" | "question" | "love"}`: toggles.

## Not included

- Moderation tools beyond authors deleting their own comments. Rows are soft-deleted (`deleted_at`) so an operator can review them in the database.
- Notifications, mentions and permissions: any signed-in LabOS member can comment. The LabOS redeem response carries `permissions` (for example `neuro_atlas.comment`) if a later change wants to gate on it.
- Live updates: the thread reloads after your own actions and when the chart opens.

## Tests

```sh
node --import tsx --test tests/chart-comments.test.mjs tests/labos-sign-in.test.mjs
```

The comment tests run the real SQL migration in PGlite with a stand-in session reader; no network or real key.

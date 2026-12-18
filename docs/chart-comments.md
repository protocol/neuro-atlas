# Chart comments

Readers signed in with LabOS can discuss a chart where they read it: beside the chart in a pop-out, and in a slide-out drawer on the chart's deep page. Off by default.

## What readers see

- **Overview** (`/field-velocity`): a comment count beside each chart's expand control. When people have commented, desktop shows up to three initials. Both controls open the same chart.
- **Pop-out** (`/field-velocity#<chart>`): the chart and Comments panel open together. The panel shows a loading status until its thread arrives and stacks below the chart on narrow screens.
- **Deep page** (`/field-velocity/<chart>`): a 💬 count button next to the Chart/Data tabs opens a drawer from the right. Esc, × or the scrim closes it.
- The overview and deep-page controls render with the chart when the public build flag is enabled. A dash stands for an unknown count, never zero; the button can open the discussion while the count or thread is in flight. A temporary thread failure offers a retry in place.
- **Signed out**: the "Join the conversation" card explains LabOS, puts **Create a free account** first, and offers **Already have an account? Sign in** underneath. Below it, a blurred placeholder. The server sends signed-out readers only the count and commenter names, never comment text.
- **Signed in**:
  - Composer (Enter posts, Shift+Enter adds a line), "posting as <name>" and Sign out.
  - **Pins**: hovering the chart shows a ghost pin; a click (not a drag, which stays the chart's range comparison) pins the next comment to that spot. Pins are numbered on the chart and in the thread; hovering one highlights the other.
  - **Saved view**: each comment stores the chart's exploration state at the time (hidden series, fits, baselines, metric — the chart's own `standaloneChartParams` query). Comments written on a non-default view show "View <name>'s chart · <what changed>", which applies that view; a bar offers Reset view.
  - Sort by Latest (thread activity), Most reactions (reactions plus replies) or Oldest. Remembered per browser.
  - Reactions (👍 💬 ❤️, toggle), Reply (one level deep, enforced by API and schema), Edit and Delete for your own comments. Deleting a comment hides its replies. Explicitly assigned moderators can remove another member's comment, but cannot edit it.

## Configuration

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_ATLAS_COMMENTS` | `true` at build time. Without it no comment UI renders and no comment request is made. |
| `ATLAS_COMMENTS_ENABLED` | `true` on the server. |
| `ATLAS_COMMENTS_DATABASE_URL` | Private PostgreSQL URL. Apply `db/comments/001-comments.sql` once with a migration role; the app never migrates at request time. |
| `ATLAS_COMMENTS_MODERATOR_UIDS` | Optional, comma-separated exact LabOS member IDs. Unset means no moderators. Use `ATLAS_COMMENTS_STAGING_MODERATOR_UIDS` for the isolated dev identities only. |
| LabOS sign-in | Required. See [labos-sign-in.md](labos-sign-in.md), including `NEXT_PUBLIC_LABOS_SIGN_IN=true`. |

If the server configuration is missing, the comment reads answer `{enabled:false}`. The overview and deep-page controls are removed when that response arrives, and a build-enabled pop-out returns to the chart-only layout. If a drawer is already open, it explains that comments are off until dismissed. The initial HTML includes only the control, never a thread or viewer state.

### Isolated staging

Use the `feat/field-velocity-chart-comments` Vercel Preview branch only. Scope all staging values to that branch. Set `ATLAS_COMMENTS_STAGING=true` with the normal comments and LabOS flags. Use `ATLAS_COMMENTS_STAGING_DATABASE_URL` for an empty test-only PostgreSQL database; the staging runtime never falls back to the production variable. Apply `db/comments/001-comments.sql` using the migration role, then give the runtime role schema `USAGE` and only the table privileges it needs: `SELECT`, `INSERT`, `UPDATE` on comments and `SELECT`, `INSERT`, `DELETE` on reactions. Use the stable branch URL for all testing; the unique deployment URL and other hosts are refused in staging mode. See [LabOS staging configuration](labos-sign-in.md#staging).

Apply `db/comments/002-moderation.sql` before enabling moderator removal; confirm the runtime role can insert audit entries and cannot read, edit, or delete them. Keep the staging moderator list empty until specific dev LabOS accounts are approved.

Acceptance: on the preview's Latency compression chart, sign in with a dev LabOS account, post one disposable comment, reload and see the same comment, then delete it. Check that the normal Feedback trigger still accepts anonymous input without submitting a test issue, and that production comments and sign-in were left off.

## API

All responses are `private, no-store`. Writes need the site `Origin` and a LabOS session; JSON writes are capped at 8 KiB. The author always comes from the verified session. Posting is limited to five comments or replies per member across all charts in a rolling 60 seconds, including posts that were subsequently deleted. PostgreSQL enforces the limit across application instances; the response includes `429` and `Retry-After`. Editing and reactions retain a separate best-effort budget. The posting limit does not block removal.

- `GET /api/comments?chart=<slug>` → `{enabled:false}` · `{enabled:true, signedIn:false, teaser:{count, people}}` · `{enabled:true, signedIn:true, viewer, canModerate, comments}`. Member IDs never reach the page; `mine` flags mark the viewer's own comments and reactions.
- `GET /api/comments/overview` → `{enabled:false}` or `{enabled:true, charts:{[slug]:{count, people}}}`. One cookie-free request for the catalog; the server returns only public teasers for supported charts with activity.
- `POST /api/comments` `{chart, body, parentId?, pin?: {x, y}, view?}` → `201 {id}`. `body` 1–2000 characters; `pin` fractions of the plot box (top-level only); `view` the chart's canonical query string.
- `PATCH /api/comments/<id>` `{body}`: author only. `DELETE /api/comments/<id>`: author or configured moderator. An unsigned request is refused; an unauthorized signed-in request returns `404`.
- `POST /api/comments/<id>/reactions` `{reaction: "agree" | "question" | "love"}`: toggles.

## Moderation rollout

Apply `db/comments/002-moderation.sql` using the migration role. The index supports the per-member post lookup; the audit table records the comment ID, acting moderator, and time in the same transaction as removal. Do not grant audit-table read, update, or delete to the application role; it needs `INSERT` only. An audit write failure rolls back removal. Keep reviewer access separate and private. Add approved members' exact environment-specific IDs through server-only deployment configuration; never commit the list or infer permission from a display name, email domain, or unrelated LabOS role. Removing an ID and redeploying withdraws the grant on the current deployment; retire any accessible historical deployments with stale privileged configuration before relying on revocation. No member is granted a role by default.

## Not included

- A moderator dashboard, appeals, recovery UI or automatic content moderation. Rows are soft-deleted so an authorized operator can review them privately.
- Notifications and mentions. Any signed-in LabOS member can post within the limit.
- Live updates: the thread reloads after your own actions and when the chart opens.

## Tests

```sh
node --import tsx --test tests/chart-comments.test.mjs tests/labos-sign-in.test.mjs
```

The comment tests run the real SQL migration in PGlite with a stand-in session reader; no network or real key.

# Sign in with LabOS (for chart comments)

Off by default. Chart comments ([chart-comments.md](chart-comments.md)) use it to know who is writing. Feedback is unchanged and stays anonymous. The reader stays on the Atlas page: sign-in happens in a small window that closes itself.

## Flow

1. A signed-out reader sees **Create a free account** first and **Already have an account? Sign in** underneath.
2. Both actions open a small window through `/api/labos/start`. Atlas sets a short-lived state cookie. **Sign in** goes straight to LabOS `/sign-in/authorize`. **Create a free account** opens the LabOS partner page with that authorization URL as its backlink, omitting the hash that automatically opens the login dialog.
3. A new reader chooses **Create an account** on the LabOS partner page. LabOS owns that form and currently requires this extra click. Once the reader is signed in, LabOS returns to `/api/labos/callback?state=…&code=…`.
4. Atlas checks the state against the cookie and redeems the one-time code server to server: `POST {LABOS_API_ORIGIN}/v1/integrations/sign-in/redeem` with the integration key. LabOS answers with the member's profile; Atlas keeps only the member id and name.
5. Atlas sets its own signed session cookie, the window tells the page it is done and closes, and the thread and composer load.

No LabOS token reaches Atlas or the browser. The page only ever learns `{enabled, signedIn, name}`.

## Sign-in in the card

By default the comments card signs readers in itself, with no LabOS window:

- **Email:** the reader types an email and the code LabOS emails them. Atlas's server calls `POST {LABOS_API_ORIGIN}/v1/integrations/sign-in/email/send|verify|sign-up` with the integration key, through `/api/labos/email/*`. Only a new address is asked for a name, after the code is checked; then the account is created.
- **Google or GitHub:** `/api/labos/start?provider=google|github` sends a small window to `{LABOS_API_ORIGIN}/v1/partner-sign-in/{provider}/start`, which shows only the provider's page. LabOS returns to the same callback with a one-time code, redeemed as above. If the window opened as a tab, the callback page returns to the Atlas page the reader came from.
- **One path for everyone:** there is no separate sign-up. Continuing with Google, GitHub or email is the consent to the Terms and Privacy Policy, named under the buttons, and a new reader gets a pending LabOS account.

`NEXT_PUBLIC_LABOS_SIGN_IN_IN_CARD=false` at build time brings back the LabOS window.

## Configuration

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_LABOS_SIGN_IN` | `true` at build time. Without it the page makes no sign-in request. |
| `LABOS_SIGN_IN_ENABLED` | `true`. Comments require it. |
| `LABOS_SIGN_IN_ORIGIN` | The LabOS site, for example `https://os.pl.xyz`. |
| `LABOS_API_ORIGIN` | The LabOS API origin. |
| `LABOS_INTEGRATION_KEY` | Server-only secret from the LabOS team (`labos_ik_…`, scope `members:sign-in`). |
| `LABOS_SESSION_SECRET` | Server-only random string, 32 characters or more. Rotating it signs everyone out. |

Both origins must be https on `os.pl.xyz` or a host under it, with no path. The LabOS team has to register the callback; for production it is `https://www.plneuro.xyz/neuro-atlas/api/labos/callback`.

### Staging

For `feat/field-velocity-chart-comments`, opt in with `ATLAS_COMMENTS_STAGING=true` on that Vercel Preview branch only. The callback is `https://neuro-atlas-git-feat-field-velocity-chart-comments-protocol.vercel.app/neuro-atlas/api/labos/callback`. Use the dev origins `https://directoryv2.dev.os.pl.xyz` and `https://dev-directory.os.pl.xyz`, the usual public and server switches, and the separate Preview secrets `LABOS_STAGING_INTEGRATION_KEY` and `LABOS_STAGING_SESSION_SECRET`. Staging cannot fall back to the live key or secret and does not activate on a production deployment.

## What the session is used for

- Comment authorship: the name and member id come from the session cookie, never from a request body. The page only ever sees names; member ids stay on the server.
- Atlas does not store the reader's email.

## Cookies

- `__Secure-atlas-labos-state`: HttpOnly, SameSite=Lax, 10 minutes, path `/neuro-atlas/api/labos`. Binds the returned code to the browser that started.
- `__Secure-atlas-labos`: HttpOnly, SameSite=Lax, 7 days, path `/neuro-atlas`. Holds name, member id and expiry, signed with HMAC-SHA256. `POST /api/labos/sign-out` clears it.

Any signed-in LabOS member can post within the comment limit. Moderator rights are specific to Neuro Atlas and configured separately; see [chart comments](chart-comments.md#moderation-rollout).

## Not included

- No re-check of the member with LabOS during the 7 days. The comments panel has a Sign out control (`POST /api/labos/sign-out`).

## Tests

```sh
node --import tsx --test tests/labos-sign-in.test.mjs
```

Synthetic LabOS and Linear peers only; no real key or network call.

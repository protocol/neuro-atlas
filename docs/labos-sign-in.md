# Sign in with LabOS (optional, for feedback)

Off by default. With it on, a reader signs in with their LabOS account before sending feedback, and the Linear issue records who wrote it. The reader stays on the Atlas page: sign-in happens in a small window that closes itself.

## Flow

1. The reader opens the feedback composer. The note field asks them to sign in.
2. **Sign in with LabOS** opens `/api/labos/start` in a small window. Atlas sets a short-lived state cookie and sends the window to LabOS (`/sign-in/authorize?redirect_uri=…&state=…`).
3. LabOS signs the reader in (or lets them create an account) and returns to `/api/labos/callback?state=…&code=…`.
4. Atlas checks the state against the cookie and redeems the one-time code server to server: `POST {LABOS_API_ORIGIN}/v1/integrations/sign-in/redeem` with the integration key. LabOS answers with the member's profile; Atlas keeps only the member id and name.
5. Atlas sets its own signed session cookie, the window tells the page it is done and closes, and the note field unlocks. The draft target is untouched.

No LabOS token reaches Atlas or the browser. The page only ever learns `{enabled, signedIn, name}`.

## Configuration

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_LABOS_SIGN_IN` | `true` at build time. Without it the page makes no sign-in request. |
| `LABOS_SIGN_IN_ENABLED` | `true`. Feedback then requires a session. |
| `LABOS_SIGN_IN_ORIGIN` | The LabOS site, for example `https://os.pl.xyz`. |
| `LABOS_API_ORIGIN` | The LabOS API origin. |
| `LABOS_INTEGRATION_KEY` | Server-only secret from the LabOS team (`labos_ik_…`, scope `members:sign-in`). |
| `LABOS_SESSION_SECRET` | Server-only random string, 32 characters or more. Rotating it signs everyone out. |

Both origins must be https on `os.pl.xyz` or a host under it, with no path. If `LABOS_SIGN_IN_ENABLED` is `true` and anything else is missing or invalid, it fails closed: feedback asks for a sign-in that cannot succeed. The LabOS team has to allow the Atlas origin on their side; the callback is always `https://www.plneuro.xyz/neuro-atlas/api/labos/callback`.

## What changes for feedback

- `POST /api/feedback/public` answers `401 {error:"sign_in_required"}` without a session.
- The Linear description starts with an author block (name and LabOS member id) taken from the session, never from the request body. Everything else in `docs/feedback-public-linear.md` still holds, including exact readback.
- The composer says, before sign-in, that the name is saved with the feedback. The reader's email is not stored by Atlas or sent to Linear.

## Cookies

- `__Secure-atlas-labos-state`: HttpOnly, SameSite=Lax, 10 minutes, path `/neuro-atlas/api/labos`. Binds the returned code to the browser that started.
- `__Secure-atlas-labos`: HttpOnly, SameSite=Lax, 7 days, path `/neuro-atlas`. Holds name, member id and expiry, signed with HMAC-SHA256. `POST /api/labos/sign-out` clears it.

## Not included

- No permission check: any signed-in LabOS member can send feedback. The redeem response carries `permissions` (for example `neuro_atlas.comment`) if a later change wants one.
- No sign-out control in the UI, and no re-check of the member with LabOS during the 7 days.

## Tests

```sh
node --import tsx --test tests/labos-sign-in.test.mjs
```

Synthetic LabOS and Linear peers only; no real key or network call.

# Feast API guide

Use `http://localhost:3018` or the [Nest deployment](https://feast-api.ahmedjk4.hackclub.app). See [openapi.json](openapi.json) for request fields and responses.

## Sign in

Open `/api/auth/login` in a browser. Check your profile at `/api/auth/me`.

Send JSON on writes. A same-site frontend needs `FRONTEND_URL` and `credentials: 'include'`. Sign out with `POST /api/auth/logout` and `{}`.

## Projects

| Request | Action |
| --- | --- |
| `GET /api/projects` | List your projects |
| `POST /api/projects` | Submit a project |
| `GET /api/projects/{id}` | Read your project |
| `PUT /api/projects/{id}` | Edit and resubmit |

Send a UUID in `Idempotency-Key`. Reuse it on retries.

For edits, send all submission fields and the current `revision`. Approved and rejected projects are final. To submit more work on an approved project, use `previousProjectId` on a new submission.

## Reviews

| Request | Action |
| --- | --- |
| `GET /api/admin/projects?status=submitted` | List projects to review |
| `GET /api/admin/projects/{id}` | Read review details |
| `PATCH /api/admin/projects/{id}/review` | Submit a decision |

Include the current `revision`. For approval, include `approvedHours` and `hoursJustification`. Add `duplicateJustification` for updates or repeat source URLs. For a rejection or change request, include `feedback`.

Pass the returned `cursor` to load the next page.

## RSVPs

Send `{"email":"..."}` to `POST /api/rsvps` from the origin in `FRONTEND_URL`. Submissions stay closed until that origin is set. Each IP gets five attempts per 10 minutes. On `429`, wait for `Retry-After`.

`GET /api/rsvps/count` is public. Behind a reverse proxy, set `TRUSTED_PROXY_IPS` to its exact IP addresses.

In Airtable, create an `RSVPs` table with an `Email` field of type **Single line text**. Set `AIRTABLE_RSVPS_TABLE` if you use a different name or a table ID.

## Hackatime

Sign in to Feast, then open `/api/hackatime/connect`. After you approve access, `/api/auth/me` shows your `hackatimeId`. Feast saves that ID on your Airtable user row.

Create a confidential Hackatime app with the `profile` and `read` scopes. Register `/api/hackatime/callback` on the API origin. Set `HACKATIME_CLIENT_ID` and `HACKATIME_CLIENT_SECRET`. Reconnect accounts that were linked with only `profile`. [Hackatime OAuth apps](https://hackatime.hackclub.com/oauth/applications)

`GET /api/hackatime/projects` lists the signed-in user's projects and all-time totals. Send a project's exact `name` as `hackatimeProject` with a submission. Feast fetches its hours and saves them separately from claimed and approved hours. Include the field again on edits to refresh the total. Send `null` on an edit to clear the selection.

## Contact

Send `email` and `message` as JSON to `POST /api/contact` from `FRONTEND_URL`. Messages go to the private `Contact Messages` table. The form allows five attempts per IP every 10 minutes.

Run `npm run airtable:setup` to add the Hackatime field and contact table.

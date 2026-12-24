# Feast API

Feast is a Node.js 20+ and Express API for Hack Club sign-in, project submissions, and organizer review. Airtable stores users and projects. HTTP handlers live in `routes/`.

## Airtable and Hack Club Auth

1. Create a private Airtable base named **Feast** in a workspace where you have Creator access. Copy its `app...` ID from its URL and set `AIRTABLE_BASE_ID`.
2. Create a temporary setup PAT with `schema.bases:read` and `schema.bases:write`. Add only the Feast base as a resource. Run `npm run airtable:setup` with `AIRTABLE_SETUP_PAT` in the environment to create the linked `Users` and `Projects` tables or add missing fields. If you already created the two tables with Airtable's starter columns, use `npm run airtable:setup -- --adopt-template` to rename the default primary fields and retain the starter status as `Original Status`. The default table names in `.env.example` work with the generated schema.
3. Create a separate runtime PAT with `data.records:read` and `data.records:write`, limited to the same base, and set `AIRTABLE_PAT` in `.env`. You can revoke the setup token after setup. [Airtable token settings](https://airtable.com/create/tokens)
4. Create a confidential OAuth application named **Feast**. Set its redirect URI to `https://feast-api.ahmedjk4.hackclub.app/api/auth/callback` for Nest, or `http://localhost:3018/api/auth/callback` for local development. Enable `email name slack_id verification_status` and set `HCA_CLIENT_ID` and `HCA_CLIENT_SECRET`. [Hack Club Auth Developer Apps](https://auth.hackclub.com/developer/apps)
5. Sign in once through `/api/auth/login`. Copy the `user.id` from `/api/auth/me` into `FEAST_ADMIN_IDS` to grant organizer access. Separate multiple Hack Club identity IDs with commas. Restart the API after changing `.env`.

On Nest, `/root/feast-api/.env` is the private config file. Edit it over SSH with `nano /root/feast-api/.env`. Enter secrets there directly. To run schema setup without storing the setup token in the file, execute these commands from `/root/feast-api`:

```bash
read -rsp 'Airtable setup PAT: ' AIRTABLE_SETUP_PAT
printf '\n'
export AIRTABLE_SETUP_PAT
npm run airtable:setup
unset AIRTABLE_SETUP_PAT
pm2 restart feast-api
```

## Run the API

Use Node.js 20.19 or newer. Locally, run `npm ci`, copy `.env.example` to `.env`, and run `npm start`. Generate a local session secret with `node -p "require('node:crypto').randomBytes(48).toString('hex')"`.

On Nest, use `pm2 start ecosystem.config.cjs --only feast-api` for the initial start and `pm2 restart feast-api` after changes. The Nest reverse proxy needs a domain directed to port `3018`, with `HOST=0.0.0.0` and `PUBLIC_URL` set to the resulting HTTPS origin. In Nest Dashboard → Domains, add `feast-api.ahmedjk4.hackclub.app` on port `3018` if the domain is available for your account. [Nest Dashboard documentation](https://guides.hackclub.app/index.php/Dashboard)

`GET /api/health` checks the process. `GET /api/ready` checks whether required credentials are configured. Verify the provider connections by signing in once, submitting a test project, and checking that the linked rows appear in Airtable.

## Routes

| Method | Path | Access and behavior |
| --- | --- | --- |
| GET | `/api/health` | Public process status |
| GET | `/api/ready` | Public configuration status |
| GET | `/api/auth/login` | Redirects to Hack Club Auth |
| GET | `/api/auth/callback` | Exchanges the code, saves the user, and sets a Feast cookie |
| GET | `/api/auth/me` | Returns the signed-in profile |
| POST | `/api/auth/logout` | Clears the browser cookie. Send an empty JSON object |
| GET | `/api/projects` | Lists the signed-in user's submissions |
| POST | `/api/projects` | Creates a submission |
| GET | `/api/projects/:id` | Returns a submission to its owner |
| PUT | `/api/projects/:id` | Replaces editable fields and resubmits for review |
| GET | `/api/admin/projects` | Organizer queue. Optional `?status=submitted` |
| GET | `/api/admin/projects/:id` | Organizer view with submitter details and internal notes |
| PATCH | `/api/admin/projects/:id/review` | Requests changes, rejects, or approves |

Navigate to the login route in the browser. The callback returns to `/api/auth/me` or the configured `FRONTEND_URL`. Use the API origin or a same-site frontend origin with `credentials: 'include'`. Mutations expect `Content-Type: application/json`. Lists return 25 rows and a `cursor`, which you can pass back as `?cursor=...`.

Send a new UUID in the `Idempotency-Key` header for each new submission. Reuse that UUID when retrying the same submission. A replay returns the saved record with HTTP 200.

```json
{
  "title": "Recipe Tracker",
  "description": "A web app for tracking recipes and pantry ingredients.",
  "codeUrl": "https://github.com/example/recipe-tracker",
  "playableUrl": "https://recipe-tracker.example.com",
  "screenshotUrl": "https://recipe-tracker.example.com/screenshot.png",
  "claimedHours": 6.5,
  "timeEvidence": "Hackatime recipe-tracker, Dec 10–20"
}
```

For updates to work previously approved by Feast, submit a new project with `previousProjectId` and claim only the new hours. To edit an active submission with PUT, send the complete submission body plus the current `revision`. The response includes the next revision. Approved and rejected submissions are final.

Organizers send `status` and the current `revision` to the review endpoint. `changes_requested` and `rejected` require participant-facing `feedback`. `approved` requires `approvedHours` and an internal `hoursJustification` that explains the verified evidence. The API requires a currently stored verified, eligible Hack Club profile for approval. If someone just completed verification, ask them to sign in again to refresh it. Include `duplicateJustification` when approving an update or when the same source URL has already been approved in Feast.

## Sponsor handoff

Organizers verify that code, playable links, screenshots, and time evidence meet the guidelines. Feast records its own approvals in Airtable. The Unified YSWS Database handoff requires the sponsor's approved intake, including how they collect birthdays and shipping addresses. Hack Club Auth restricts those fields to HQ apps. Confirm any Feast-specific eligibility, age exception, and reward rules with the sponsor. [Submission guidelines](https://hackclub.gitbook.io/ysws-project-submission-guidelines/BLBRN8LIfoCZhFV6oMNR), [community YSWS guide](https://hippogriff101.github.io/ysws-guide/), [Hack Club Auth scopes](https://auth.hackclub.com/docs/api#available-scopes)

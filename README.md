# Feast API

Feast handles Hack Club sign-in, submissions, and reviews for the Feast YSWS. It runs on Express and stores data in Airtable.

## Run locally

Use Node.js 20.19 or newer.

```powershell
npm ci
Copy-Item .env.example .env
node -p "require('node:crypto').randomBytes(48).toString('hex')"
```

Save the generated value as `SESSION_SECRET`. Set up Airtable and OAuth, then run `npm start`. [Local sign-in](http://localhost:3018/api/auth/login)

## Airtable

Create a private base. Put its ID in `AIRTABLE_BASE_ID`. Scope both tokens to that base. [Airtable tokens](https://airtable.com/create/tokens)

| Token | Scopes |
| --- | --- |
| `AIRTABLE_PAT` | `data.records:read`, `data.records:write` |
| `AIRTABLE_SETUP_PAT` | `schema.bases:read`, `schema.bases:write` |

Run `npm run airtable:setup` to create or fill in the tables. For tables with starter fields, use `npm run airtable:setup -- --adopt-template`.

## Hack Club Auth

Create a confidential app. Enable `email name slack_id verification_status`. Set `HCA_CLIENT_ID` and `HCA_CLIENT_SECRET`. [Developer Apps](https://auth.hackclub.com/developer/apps)

| Environment | Redirect URI |
| --- | --- |
| Local | `http://localhost:3018/api/auth/callback` |
| Nest | `https://feast-api.ahmedjk4.hackclub.app/api/auth/callback` |

Add organizer IDs from `/api/auth/me` to `FEAST_ADMIN_IDS`. Use commas between IDs.

## Nest

Run from `/root/feast-api`. Point the Nest domain at port `3018`. Set `HOST=0.0.0.0` and `PUBLIC_URL` to the public HTTPS origin.

```bash
pm2 start ecosystem.config.cjs --only feast-api
```

After config changes, run `pm2 restart feast-api`.

[API guide](API.md) · [OpenAPI spec](openapi.json)

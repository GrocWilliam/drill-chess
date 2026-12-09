# Deploying drill-chess on Railway

This guide is for the owner who runs drill-chess on [Railway](https://railway.com). The app is built from the
repository's `Dockerfile`; every setting below is made in the Railway dashboard (there is no `railway.json` or
`railway.toml`).

## Overview

- **App service**: one container built from the `Dockerfile` at the repository root. It runs `node build`, listens on
  `$PORT` and serves the pages, the API, `GET /health` and the import job loop. It must run as **one replica**: the
  import worker runs inside this process.
- **Database**: a Railway PostgreSQL service (recommended). The app reads it through `DATABASE_URL`, and migrations run
  at startup.
- **Volume**: not needed with PostgreSQL. It is only needed for the PGlite alternative (see
  [Data and volume](#data-and-volume)).
- **Mail**: sign-in and notification mails go through an SMTP provider you choose (`SMTP_URL`).

## Create the service

1. In the Railway dashboard, click **New Project**.
2. Click **Deploy from GitHub repo** and select the drill-chess repository, branch `main`. Railway builds it with the
   repository's `Dockerfile`.
   - Alternative: from a checkout of the repository, install the Railway CLI, run `railway login`, then `railway init`
     (new project) and `railway up`. `railway up` uploads the checkout and builds the same `Dockerfile`.
3. Confirm the build uses the **Dockerfile** builder with the `Dockerfile` at the repository root. If Railway picked
   another builder, switch it in the service's build settings.
4. Add the database: in the project click **+ New → Database → Add PostgreSQL**. Keep its default service name
   `Postgres`: the reference `${{Postgres.DATABASE_URL}}` below uses that name.

## Settings

In the app service's **Settings**:

- **Healthcheck Path**: `/health`. The app answers `200` with `{"status":"ok"}` once the migrations have run (`503`
  before that). Railway marks a deployment healthy only after this check passes.
- **Networking → Public Networking**: click **Generate Domain**. Railway gives an `*.up.railway.app` address and
  provides it to the variables as `RAILWAY_PUBLIC_DOMAIN`.
- **Restart Policy**: **On Failure**.
- **Replicas**: keep **1**.

The app listens on `$PORT`, the port that Railway injects into the container, and Railway routes public traffic to it.
Never set a fixed port here: the `Dockerfile` default is only a fallback for when no port is injected.

## Variables

Set these in the app service's **Variables**. Every variable of the configuration table in `docs/architecture.md` is
listed; "leave unset" means do not create it.

| Variable | Value on Railway | Why |
|---|---|---|
| `PORT` | leave unset | Railway injects the port the app must listen on. Setting it would override Railway's value and break routing. |
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` | Points the app at the Railway PostgreSQL service. When set, PGlite is not used at all. |
| `PGLITE_DATA_DIR` | leave unset | Only read when `DATABASE_URL` is unset. With PostgreSQL it does nothing. (For the PGlite alternative, see [Data and volume](#data-and-volume).) |
| `CHESSCOM_URL` | leave unset | Defaults to the real chess.com API (`https://api.chess.com`). |
| `LICHESS_URL` | leave unset | Defaults to the real Lichess API (`https://lichess.org`). |
| `TABLEBASE_URL` | leave unset | Defaults to the real Lichess tablebase (`https://tablebase.lichess.ovh`). |
| `CONTACT_EMAIL` | a real address you read, e.g. `you@example.com` | Goes into the User-Agent sent to chess.com and Lichess, so they can contact you about the traffic. The default is a placeholder address. |
| `SMTP_URL` | your SMTP provider's URL, e.g. `smtps://user:password@smtp.example.com:465` | Without it, mails are written to files in `MAIL_OUTBOX` and nobody receives them, so sign-in and notification mails never arrive. Use any SMTP provider. |
| `MAIL_OUTBOX` | leave unset | Only used when `SMTP_URL` is unset (one JSON file per mail). With `SMTP_URL` set it is unused. |
| `PUBLIC_ENGINE_DEPTH` | leave unset | Defaults to 14, the engine depth of the board pages. |
| `ORIGIN` | `https://${{RAILWAY_PUBLIC_DOMAIN}}` | The public origin the app is served at. SvelteKit's CSRF origin check uses it on form posts, and links in mails are built from it. Wrong values cause `403` on form posts. |
| `NODE_ENV` | never set | The `Dockerfile` already sets `production`. |
| `PGLITE_DATA_DIR` in tests | never set | `memory://` is a test-only value; it must never be set on Railway. |

Set `SMTP_URL` and `CONTACT_EMAIL` before you open the site to users. After changing a variable, Railway redeploys the
service.

## Data and volume

- **With PostgreSQL (recommended)**: all data lives in the Railway PostgreSQL service, which keeps it across deploys.
  The app container has no data of its own, and no volume is needed.
- **With PGlite (alternative)**: PGlite stores the database as files in the directory given by `PGLITE_DATA_DIR`. The
  container filesystem is lost on every deploy, so:
  1. Leave `DATABASE_URL` unset.
  2. In the app service, add a volume and set its mount path to `/app/data`. The `Dockerfile` sets `WORKDIR /app`, and the app's data directory is `./data`,
     so `/app/data` is where the data is written.
  3. Set `PGLITE_DATA_DIR` to `/app/data/pglite`. Mail files (`MAIL_OUTBOX`, default `./data/outbox`) then also go to
     the volume.
  Keep one replica: a volume is attached to one instance only.

## Deploy an update

- A push to `main` redeploys the app service automatically. Migrations run at startup; a migration that fails stops the
  app before `/health` answers 200, so the deployment is not marked healthy.
- Read the logs with the Railway CLI: `railway logs` (add `--build` for the build output, or open the service's
  **Deployments** tab in the dashboard).
- To roll back: open the service's **Deployments**, click the menu on the last good deployment, and choose
  **Redeploy**. The database is not rolled back; migrations are not reversed.

## Troubleshooting

- **Deployment fails with a healthcheck timeout (service never becomes healthy)**: `/health` answers 503 until
  the migrations and the opening-name backfill have run. Read the logs with `railway logs`. A line starting with
  `Invalid env var` means a variable is malformed (fix it under **Variables**; the app exits with code 1). If
  `DATABASE_URL` is wrong or the database is still starting, migrations fail and the app exits; check the variable is
  `${{Postgres.DATABASE_URL}}` and that the Postgres service is running.
- **Data is lost after a redeploy**: the app is using PGlite without a volume. Use PostgreSQL with
  `DATABASE_URL=${{Postgres.DATABASE_URL}}`, or add the volume at `/app/data` and set `PGLITE_DATA_DIR=/app/data/pglite`
  as described in [Data and volume](#data-and-volume).
- **Sign-in or form posts fail with `403`**: `ORIGIN` does not match the address you open. Set
  `ORIGIN=https://${{RAILWAY_PUBLIC_DOMAIN}}` (no trailing slash), redeploy, and open the site through that same
  address. If you add a custom domain, change `ORIGIN` to it.
- **The site answers `502` or Railway cannot reach it (port mismatch)**: a fixed `PORT` variable was set on Railway, so
  the app listens on a different port from the one Railway routes to. Delete the `PORT` variable so Railway injects its
  own value, then redeploy.
- **Users never receive mails**: `SMTP_URL` is unset, so mails are written to `MAIL_OUTBOX` files. Set `SMTP_URL` to
  your SMTP provider's URL.

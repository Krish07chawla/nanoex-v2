# Deployment

The app is one container: the Python server also serves the built website. It needs one database and a few settings.

## Environment variables

| Name | Meaning |
|---|---|
| `DATABASE_URL` | Database address (PostgreSQL in production). `postgres://` and `postgresql://` both work |
| `JWT_SECRET` | Long random text that signs login tokens |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | The first admin account (created once, on the first start) |
| `MARKET_PROVIDER` | `yahoo` or `demo` |
| `TRADING_HOURS` | `always` (trade any time) or `market` (outside NSE hours orders wait as AMO) |
| `ALLOW_SELF_REGISTER` | `false` (default): only the admin creates student and trader accounts; the sign-up page is off |
| `REQUIRE_TRADER_APPROVAL` | Only when sign-up is on: new traders wait for the admin's approval |
| `SEED_DEMO` | `true`: create a demo trader and two demo students (password `Demo1234`) at start-up |
| `XAI_API_KEY`, `XAI_MODEL` | Grok key and model (optional) |
| `NSE_HOLIDAYS` | Extra holiday dates, comma separated (2026 is built in) |

Never put these in Git. Make a secret with:
`python -c "import secrets; print(secrets.token_urlsafe(48))"`

## Option A: Render (public link)

1. Put the project on GitHub (the `.env` file is ignored by `.gitignore`).
2. On render.com choose **New → Blueprint** and select the repository. Render reads `render.yaml`.
3. When asked, type `ADMIN_PASSWORD` and (optionally) `XAI_API_KEY`.
4. Wait for the build (5–10 minutes the first time). Open the link Render gives you and check `/api/health` shows `"status": "ok"`.

**Updating an existing deployment.** Push the new code to the same branch. Render rebuilds automatically
(or use **Manual Deploy → Deploy latest commit**). On start-up the app adds any new tables and columns to
the existing database. Nothing is deleted, so users, money and trades are kept.

**Things to know**
- A free web service sleeps when nobody uses it, so the first visit can take about a minute.
- Free Render databases are time-limited. Check the plan in the Render page before relying on the data.
- Yahoo may block requests from cloud servers. If the top bar says "Simulated feed", Yahoo was not reachable and prices are simulated.
- Keep one instance. The live price loop and the classroom WebSocket rooms live in the server's memory.

## Option B: Docker on your computer

Create a file named `.env` next to `docker-compose.yml`:

```
JWT_SECRET=paste-a-long-random-text
ADMIN_PASSWORD=choose-a-strong-password
XAI_API_KEY=
SEED_DEMO=true
```

Then:

```bash
docker compose up --build
```

Open http://localhost:8000. The first start takes a few minutes.

## Check list before the demo
- [ ] `/api/health` shows `"status": "ok"` and `"database": "ok"`
- [ ] Admin can log in
- [ ] Top bar shows the expected price source
- [ ] A student has received virtual money
- [ ] The admin has created the student and trader accounts
- [ ] The trader has created a class and started it, and a student in a second browser sees a note and a marked level
- [ ] Open the site a minute early (free plan wakes up slowly)

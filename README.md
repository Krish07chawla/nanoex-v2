# NanoEX

A web platform where an experienced **trader teaches students on live NSE stock prices**.
Students practise with **virtual money** sent by an **admin**, on a full trading terminal with
**candlestick charts and analysis tools**, and get feedback from an **AI coach (Grok)**.

> Virtual money only. Nothing here places real orders or gives financial advice.
> Prices come from Yahoo Finance (NSE) and are **about 15 minutes delayed**. If Yahoo is unreachable the app switches to a clearly labelled **simulated feed**.

## What is new in version 2

- **Trading terminal**: candlestick chart (1m, 5m, 15m, 1H, 1D) with volume, SMA, EMA, Bollinger Bands, VWAP, RSI and MACD; drawing tools (horizontal line, trend line, measure); market depth; day and 52-week ranges.
- **Smarter orders**: bracket orders (target + stop-loss), trailing stop-loss, after-market orders (AMO), and cash and shares **set aside** for waiting orders. Order prices appear as lines on the chart and can be **dragged** to change them.
- **Risk tools**: risk-reward ratio and "size by risk" (how many shares if you risk 1% of capital) before you buy.
- **Journal**: win rate, profit factor, expectancy, worst drawdown, equity curve, profit by stock, and an automatic **coach note on every closed trade**.
- **Live classroom**: the trader marks levels that appear on every student's chart, posts ideas stamped with the live price, runs **quizzes**, and each class has its own leaderboard. Replays rebuild the candles.
- **AI coach chat** that reads the student's real portfolio, plus a scorecard of how past ideas did.
- **Admin-only accounts**: students and traders cannot sign up. The admin creates accounts one by one or by pasting a whole list, with starting money and generated passwords (download as CSV).
- **Admin**: platform dashboard, reset passwords, disable accounts.
- **Security**: one-time WebSocket tickets (the login token never goes in a URL), login lockout stored in the database, security headers, AI rate limit.
- **New design**: dark terminal look with a light mode, works on phones.

## What each role can do

| Role | Main things |
|---|---|
| **Admin** | The only one who creates student and trader accounts (single or batch), dashboard, send or take back virtual money, disable accounts, reset passwords, audit log |
| **Trader** | Create and run classes, mark chart levels for students, post ideas, run quizzes, answer questions, study any chart |
| **Student** | Trade on the terminal (market, limit, stop-loss, trailing, bracket, AMO), watchlist, alerts, portfolio, journal, wallet, classes and replays, AI coach, leaderboard |

## Run it on your computer

You need Python 3.12+ and Node 20+.

```bash
# 1. Backend (terminal 1)
cd backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
cp .env.example .env               # then edit JWT_SECRET and ADMIN_PASSWORD
python -m app.seed_demo            # optional: demo trader + 2 students (password Demo1234)
uvicorn app.main:app --reload --port 8000

# 2. Website (terminal 2)
cd frontend
npm install
npm run dev
```

Open http://localhost:5173 and log in as the admin from your `.env`.
No database server is needed: SQLite is used by default.

## Deploy

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). In short: push to GitHub, then on Render choose **New → Blueprint**.
An existing version-1 database is upgraded automatically on start-up (new tables and columns are added; nothing is deleted).

## The AI coach (Grok)

1. Get a key from https://console.x.ai.
2. Put it in `backend/.env` (or the Render page): `XAI_API_KEY=your-key`.
3. If `XAI_MODEL` is not available to your account, change it to one listed in the xAI console.

Without a key, a built-in rule-based coach answers instead, and the screen says which one answered.

## Tests

```bash
cd backend
python -m pytest -q        # 75 tests, no internet needed
cd ../frontend
npm run build              # checks the website compiles
```

## Documents (software engineering)

| File | What it is |
|---|---|
| [docs/SRS.md](docs/SRS.md) | Requirements |
| [docs/DESIGN.md](docs/DESIGN.md) | Architecture and UML diagrams |
| [docs/AGILE_PLAN.md](docs/AGILE_PLAN.md) | Sprints and user stories |
| [docs/TEST_PLAN.md](docs/TEST_PLAN.md) | Test strategy and requirement-to-test table |
| [docs/RISK_AND_SECURITY.md](docs/RISK_AND_SECURITY.md) | Risks, security, known limits |
| [docs/USER_MANUAL.md](docs/USER_MANUAL.md) | How to use it, per role |
| [docs/CODE_GUIDE.md](docs/CODE_GUIDE.md) | Where everything is in the code |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Docker and Render |

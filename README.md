<div align="center">

# NanoEX

### Learn the stock market while it moves.

A full-stack trading classroom: an experienced trader teaches on **live NSE charts**, students practise with **virtual money** on a professional trading terminal, and an **AI coach** reviews every trade.

[![Live demo](https://img.shields.io/badge/Live%20demo-nanoex.onrender.com-F2A93B?style=for-the-badge)](https://nanoex.onrender.com)

![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-WebSockets-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white)
![Tests](https://img.shields.io/badge/tests-75%20passing-22B58A)
![CI](https://img.shields.io/badge/CI-GitHub%20Actions-2088FF?logo=githubactions&logoColor=white)

<br/>

<img src="docs/screenshots/trading-terminal.png" alt="NanoEX trading terminal with candlestick chart, indicators and a bracket order" width="100%"/>

</div>

---

## Why NanoEX?

Students usually learn trading from books and old charts, and beginners lose real money learning risk the hard way. Traders who want to teach have no simple way to show their live reasoning to a whole class.

**NanoEX puts students on the same live chart as their teacher.** They watch the trader mark levels and explain ideas in real time, place their own trades with virtual money, and get honest, data-driven feedback on every decision.

## Highlights

| | |
|---|---|
| **Professional trading terminal** | Candlestick charts (1m to 1D), volume, SMA, EMA, Bollinger Bands, VWAP, RSI and MACD, drawing tools, market depth and a live ticker tape |
| **Real order engine** | Market, limit, stop-loss, **trailing stop**, **bracket (OCO)** and **after-market orders**, with cash and shares set aside for waiting orders |
| **Risk-first order ticket** | Risk, reward and risk-reward ratio before you buy; "size by risk" works out the quantity; order prices are lines on the chart you can **drag** |
| **Live classroom** | The trader's levels appear on every student's chart instantly; ideas are stamped with the live price; live quizzes; class leaderboard; full replay |
| **AI coach** | An LLM agent with **tool calling** reads the student's real portfolio and indicators; every suggestion is validated by code; a rule-based tutor takes over if the AI is unavailable |
| **Trading journal** | Win rate, profit factor, expectancy, max drawdown, equity curve, P&L by stock, and an automatic coach note on every closed trade |
| **Admin control** | Only the admin creates accounts (one by one or a pasted batch with generated passwords), funds students, and everything is audited |

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/landing.png" alt="Landing page"/><br/><sub><b>Landing page.</b> A trader's note pinned to a support level on a live-style chart.</sub></td>
    <td width="50%"><img src="docs/screenshots/live-classroom.png" alt="Live classroom"/><br/><sub><b>Live classroom.</b> A quiz from the trader and a support level drawn on the student's chart in real time.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/journal.png" alt="Trading journal"/><br/><sub><b>Journal.</b> Performance metrics, equity curve and automatic trade reviews.</sub></td>
    <td><img src="docs/screenshots/ai-coach.png" alt="AI coach"/><br/><sub><b>AI coach.</b> Answers using the student's own holdings and live indicators.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/student-overview.png" alt="Student overview"/><br/><sub><b>Student overview.</b> Account value, today's P&amp;L, open orders and holdings at live prices.</sub></td>
    <td><img src="docs/screenshots/admin-accounts.png" alt="Admin batch account creation"/><br/><sub><b>Admin.</b> Create a whole class of students at once, funded and ready to log in.</sub></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/screenshots/light-mode.png" alt="Light mode"/><br/><sub><b>Light mode.</b> Every screen supports night and day themes.</sub></td>
  </tr>
</table>

## Features by role

<details open>
<summary><b>Student</b></summary>

- Trading terminal with watchlist, sector filter, quote header (day and 52-week range, trend and RSI signal) and simulated 5-level market depth
- Orders: market, limit, stop-loss, trailing stop, bracket (target + stop-loss), after-market orders; edit or cancel waiting orders
- Keyboard shortcuts (`B` buy, `S` sell, `/` search), price alerts, CSV export of trades
- Portfolio with live P&L and sector allocation; wallet ledger of every rupee in and out
- Journal with performance metrics and a coach note on every closed trade
- Join classes with a six-letter code, answer quizzes, ask questions, keep private notes, replay finished classes
- AI coach chat and validated trade ideas, with a scorecard of how past ideas performed
- Leaderboard ranked by return on capital
</details>

<details>
<summary><b>Trader (teacher)</b></summary>

- Create classes with up to six stocks and share a join code
- Mark support, resistance and target levels that appear on every student's chart
- Post notes and buy/sell ideas stamped with the live price
- Run multiple-choice quizzes and reveal the answer with the class results
- Answer student questions; each class gets its own leaderboard and a replay
</details>

<details>
<summary><b>Admin</b></summary>

- The only role that can create student and trader accounts: one at a time or by pasting a list; temporary passwords generated and downloadable as CSV
- Send or take back virtual money for one student, a selection, or everyone
- Platform dashboard: users, money issued, trades today, trades per day, live classes
- Disable accounts, reset passwords, and read an append-only audit log
</details>

## Architecture

```mermaid
flowchart LR
    subgraph Browser["React SPA (Vite)"]
        UI[Pages and terminal]
        Chart[Candlestick chart<br/>indicators in JS]
        WSClient[WebSocket client]
    end

    subgraph Server["FastAPI (one container)"]
        API[REST API<br/>role-checked routes]
        WS[WebSocket hub<br/>prices and class rooms]
        Loop[Price loop<br/>every few seconds]
        Engine[Order engine<br/>fills, brackets, trailing, AMO]
        Coach[AI coach agent<br/>tool calling + validation]
    end

    DB[(PostgreSQL)]
    Yahoo[Yahoo Finance<br/>NSE prices]
    LLM[LLM API<br/>Grok or Groq]

    UI -->|HTTPS + JWT| API
    WSClient <-->|one-time ticket| WS
    API --> Engine
    API --> Coach
    Coach -->|tools: portfolio, history, indicators| Engine
    Coach --> LLM
    Loop --> Yahoo
    Loop --> Engine
    Loop --> WS
    Engine --> DB
    API --> DB
```

**How a tick flows:** the price loop fetches quotes (falling back to a labelled simulator if the source is unreachable), fills waiting orders whose price is reached, fires price alerts, records prices for live classes and equity snapshots, then broadcasts to every browser over WebSockets. The chart updates the newest candle in place.

## Engineering decisions worth a look

- **No double spending.** Waiting buy orders set cash aside and waiting sell orders set shares aside; the two exits of a bracket share one reservation because only one can ever fill. Every new or edited order is checked against what is still available. See [`trading_service.py`](backend/app/services/trading_service.py).
- **One place where money changes.** All balance changes go through `wallet_service.change_balance`, which writes a ledger line every time.
- **AI with guardrails.** The coach is an agent loop: the model calls tools (trade history, portfolio, stock analysis) before answering. Every idea is then validated in code (known stock, affordable or owned quantity, sane stop-loss) and the screen always says which engine answered. Requests are rate-limited per student.
- **Secure real-time.** The browser exchanges its login token for a **one-time, 60-second WebSocket ticket**, so long-lived tokens never appear in URLs or server logs. Failed logins are stored in the database, so lockouts survive restarts.
- **Safe upgrades.** On start-up the app adds missing tables and columns and widens text columns, without ever dropping data. This was tested by upgrading a real version-1 PostgreSQL database.
- **Market reality.** NSE trading hours and the 2026 holiday calendar decide when after-market orders execute; extra holidays are configurable.
- **Honest data.** Delayed or simulated prices and simulated market depth are always labelled on screen.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, React Router, TradingView Lightweight Charts, Lucide icons, hand-built CSS design system (dark and light themes) |
| Backend | Python 3.12, FastAPI, Pydantic, SQLAlchemy 2, WebSockets, PyJWT, bcrypt, httpx |
| Data | PostgreSQL (production), SQLite (local), yfinance for NSE prices |
| AI | OpenAI-compatible chat completions with tool calling (xAI Grok or Groq) |
| Quality | pytest (75 tests, no network needed), headless-browser walkthroughs, GitHub Actions CI |
| DevOps | Docker multi-stage build (non-root), docker-compose, Render Blueprint |

## Getting started

**Prerequisites:** Python 3.12+ and Node 20+.

```bash
git clone https://github.com/Krish07chawla/nanoex-v2.git
cd nanoex-v2

# Backend
cd backend
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
cp .env.example .env                                  # set JWT_SECRET and ADMIN_PASSWORD
python -m app.seed_demo                               # optional demo trader and students
uvicorn app.main:app --reload --port 8000

# Frontend (new terminal)
cd frontend
npm install
npm run dev
```

Open http://localhost:5173 and log in with the admin account from your `.env`.

**Or run everything with Docker:**

```bash
docker compose up --build      # then open http://localhost:8000
```

## Configuration

| Variable | Purpose | Default |
|---|---|---|
| `DATABASE_URL` | PostgreSQL or SQLite connection string | `sqlite:///./nanoex.db` |
| `JWT_SECRET` | Signs login tokens | change in production |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | First admin account | `admin@nanoex.in` |
| `ALLOW_SELF_REGISTER` | `false`: only the admin creates accounts | `false` |
| `MARKET_PROVIDER` | `yahoo` (real, ~15 min delayed) or `demo` (simulated) | `yahoo` |
| `TRADING_HOURS` | `always`, or `market` to queue orders as AMO outside NSE hours | `always` |
| `XAI_API_KEY`, `XAI_BASE_URL`, `XAI_MODEL` | Any OpenAI-compatible LLM (Grok, Groq) for the AI coach | rule-based coach if empty |

## Testing

```bash
cd backend && python -m pytest -q     # 75 tests, runs fully offline
cd frontend && npm run build          # type and bundle check
```

Tests cover the order engine (reservations, brackets, trailing stops, AMO), journal maths, role checks, admin-only account creation, WebSocket tickets, quizzes, the AI agent loop (with a fake LLM) and the database upgrade path. The requirement-to-test mapping is in [docs/TEST_PLAN.md](docs/TEST_PLAN.md).

## Deployment

The repository includes a [Render Blueprint](render.yaml): **New → Blueprint**, pick the repo, set `ADMIN_PASSWORD`, deploy. Render provisions PostgreSQL, builds the Docker image and checks `/api/health`. Details in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Project documents

Written as a software-engineering project, with full documentation:

[Requirements (SRS)](docs/SRS.md) · [Design and UML](docs/DESIGN.md) · [Agile plan](docs/AGILE_PLAN.md) · [Test plan](docs/TEST_PLAN.md) · [Risk and security](docs/RISK_AND_SECURITY.md) · [User manual](docs/USER_MANUAL.md) · [Code guide](docs/CODE_GUIDE.md) · [Deployment](docs/DEPLOYMENT.md)

## Project structure

```
nanoex-v2/
├── backend/app/
│   ├── routes/        REST and WebSocket endpoints (thin)
│   ├── services/      business logic: orders, wallet, journal, classroom, AI coach
│   ├── market/        price providers, NSE calendar, feed and candles
│   ├── models/        SQLAlchemy tables
│   └── core/          security, constants, WebSocket hub
├── backend/tests/     75 offline tests
├── frontend/src/
│   ├── components/    CandleChart, OrderPanel, AppShell, market widgets
│   ├── pages/         student, trader and admin screens
│   └── lib/           indicators (SMA, EMA, Bollinger, VWAP, RSI, MACD)
├── docs/              SRS, design, test plan and more
├── Dockerfile · docker-compose.yml · render.yaml
└── .github/workflows/ci.yml
```

## Roadmap

- Real-time NSE quotes through a broker API (Angel One SmartAPI or Upstox)
- Options and futures paper trading with margin
- Strategy backtesting on historical candles
- Mobile app (PWA) with push notifications for fills and alerts

---

<div align="center">
<sub>NanoEX is an educational project. It uses virtual money only, places no real orders, and nothing in it is financial advice.</sub>
</div>

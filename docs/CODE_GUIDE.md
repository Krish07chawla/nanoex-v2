# Code guide: where everything is

**Rules the code follows**
- One file = one job. Plain functions with clear names. No clever tricks.
- A short comment at the top of every file says what it is for.
- Routes are thin. The real rules live in `services/`.

## Folder map

```
nanoex/
├── backend/                         Python (FastAPI)
│   ├── app/
│   │   ├── main.py                  Starts the app: schema upgrade, first admin, price loop, routes, security headers
│   │   ├── config.py                Settings from .env
│   │   ├── database.py              Connection + upgrade_schema() (adds new tables/columns, never deletes)
│   │   ├── seed_demo.py             Optional demo users
│   │   ├── core/
│   │   │   ├── security.py          Passwords, login tokens, one-time WebSocket tickets, role checks
│   │   │   ├── constants.py         Names like BUY, TRAILING_STOP, STUDENT
│   │   │   ├── ws_manager.py        WebSocket connections and rooms
│   │   │   └── clock.py             Current time (UTC)
│   │   ├── models/                  Database tables
│   │   │   ├── user.py              User, Wallet, WalletTransaction, AuditLog, LoginAttempt, PortfolioSnapshot
│   │   │   ├── trading.py           Order (AMO, bracket, trailing, review), Holding, Watchlist, PriceAlert, AiSuggestion
│   │   │   └── classroom.py         ClassSession, notes, questions, ticks, ClassQuiz, QuizAnswer, ClassDrawing
│   │   ├── schemas/                 Shapes of incoming data (validation)
│   │   ├── routes/                  Web endpoints (one file per area)
│   │   │   ├── auth.py              register, login, me, password, ws-ticket
│   │   │   ├── market.py            quotes, status, candles, depth, stats, watchlist, alerts
│   │   │   ├── trading.py           orders, portfolio, journal, wallet, CSV, leaderboard
│   │   │   ├── advisor.py           AI ideas, chat, scorecard
│   │   │   ├── classes.py           classes, notes, Q&A, quizzes, chart levels, class leaderboard
│   │   │   ├── admin.py             users, approve, create, reset password, money, stats, audit
│   │   │   └── ws.py                WebSocket endpoint
│   │   ├── services/                The real logic
│   │   │   ├── wallet_service.py    the only place balances change
│   │   │   ├── trading_service.py   place / fill / cancel / edit orders, set-aside rules, brackets, trailing stops, portfolio
│   │   │   ├── review_service.py    coach note for each closed trade
│   │   │   ├── journal_service.py   win rate, drawdown, equity curve, snapshots
│   │   │   ├── classroom_service.py classes, notes, questions, quizzes, levels, replay
│   │   │   ├── advisor_service.py   Grok agent + rule-based backup, chat, rate limit, scorecard
│   │   │   ├── indicators.py        moving average, RSI, trend
│   │   │   ├── admin_service.py     money, accounts, platform stats, leaderboard
│   │   │   ├── alert_service.py     price alerts
│   │   │   ├── audit_service.py     audit log
│   │   │   └── tick_service.py      the price loop
│   │   └── market/
│   │       ├── universe.py          The 20 NIFTY stocks and their sectors
│   │       ├── providers.py         Yahoo provider + demo provider (quotes and OHLCV candles)
│   │       ├── calendar.py          NSE hours and holidays
│   │       └── feed.py              Latest prices, candles (cached), depth, stats
│   └── tests/                       pytest tests (72)
├── frontend/src/                    React website
│   ├── main.jsx, App.jsx            Start and page list (pages load on demand)
│   ├── api.js                       One function for all backend calls
│   ├── auth.jsx, live.jsx, theme.jsx  Logged-in user, live prices + toasts, night/day theme
│   ├── format.js                    Money / time helpers (Indian formats)
│   ├── styles.css                   The design system (colours, type, layout, components)
│   ├── lib/indicators.js            SMA, EMA, Bollinger, VWAP, RSI, MACD in the browser
│   ├── components/
│   │   ├── AppShell.jsx             Sidebar, ticker tape, market status, toasts
│   │   ├── CandleChart.jsx          Candlestick chart, indicators, drawing tools, draggable order lines
│   │   ├── OrderPanel.jsx           Order ticket with risk-reward and size-by-risk
│   │   ├── MarketBits.jsx           Watchlist, market depth, quote header
│   │   ├── EquityChart.jsx          Account value chart
│   │   └── ui.jsx                   Panels, stats, tabs, drawers, useApi hook
│   └── pages/                       Landing, Login, Register, Trade, Classes, ClassRoom, Replay, Leaderboard, Settings
│       ├── student/                 Overview, Portfolio, Orders, Journal, Wallet, Coach
│       ├── trader/                  TraderHome
│       └── admin/                   AdminHome, Users, UserDetail, Audit
├── docs/                            Software engineering documents
├── Dockerfile, docker-compose.yml, render.yaml
└── .github/workflows/ci.yml         Automatic tests and Docker build
```

## How one request flows (a bracket buy)

1. `OrderPanel.jsx` sends `POST /api/orders` with `target_price` and `stop_price`.
2. `routes/trading.py` checks the user is a STUDENT; `schemas/trading.py` checks the data.
3. `trading_service.place_order` checks the prices make sense and that **available** cash (balance minus cash set aside for waiting buys) is enough.
4. A market order fills at once: `fill_order` moves money through `wallet_service.change_balance` and updates the `Holding`, then `place_bracket_exits` creates the target (limit sell) and stop (stop-loss sell) linked by `parent_id`.
5. Later, when the price reaches one exit, `process_pending_orders` fills it, `cancel_after_sell` cancels the other one, and `review_service` writes the coach note.

## How live data flows

1. `tick_service.run_feed_loop` runs every few seconds.
2. `market/feed.py` gets prices (Yahoo, or demo if Yahoo fails).
3. Waiting orders (including trailing stops and AMO) and alerts are checked; prices of live classes are saved; equity snapshots are saved every 15 minutes.
4. `ws_manager` sends prices to every browser. `live.jsx` receives them; `CandleChart` updates the newest candle.
5. The browser opens the WebSocket with a one-time ticket from `POST /api/auth/ws-ticket`.

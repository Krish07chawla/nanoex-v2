# Agile plan

**Method:** Scrum-style, one-week sprints, a working demo at the end of each sprint.

## Product backlog (user stories)

| ID | Story | Priority |
|---|---|---|
| US-1 | As a user I can register and log in so that my data is saved | High |
| US-2 | As an admin I can send virtual money to students so they can practise | High |
| US-3 | As a student I can see live prices and a chart | High |
| US-4 | As a student I can buy and sell with virtual money | High |
| US-5 | As a trader I can run a live class with notes on live prices | High |
| US-6 | As a student I can join a class, ask questions and replay it later | High |
| US-7 | As a student I can get AI trade ideas based on my history | Medium |
| US-8 | As a student I can use limit and stop-loss orders, watchlist and alerts | Medium |
| US-9 | As an admin I can see all accounts, disable users and read an audit log | Medium |
| US-10 | As a student I can see a leaderboard and download my trades | Low |

## Sprints

| Sprint | Goal | Stories | Done when |
|---|---|---|---|
| 1 | Foundation | US-1 | Register, login, roles, database, tests for login |
| 2 | Money and admin | US-2, US-9 | Admin sends money; ledger and audit log work |
| 3 | Live market | US-3 | Prices flow by WebSocket; Yahoo with demo fallback |
| 4 | Trading | US-4, US-8, US-10 | Market, limit, stop-loss orders; portfolio; CSV; leaderboard |
| 5 | Classroom | US-5, US-6 | Live notes, Q&A, saved prices, replay |
| 6 | AI and release | US-7 | Grok agent with fallback; Docker; documents; final test |

## Definition of done
- The feature works in the browser.
- It has automated tests that pass.
- Its role checks are tested (who may and may not use it).
- The code follows the code guide (small files, clear names, comments).
- The documents are updated.

## Retrospective notes (what we learned)
- Yahoo data may be blocked on some networks, so a clearly labelled fallback feed was added early.
- AI output cannot be trusted blindly, so every idea is checked by code before it is shown.
- Keeping each file small made testing much easier.

## Version 2 (release 2)

| ID | Story | Priority |
|---|---|---|
| US-11 | As a student I can read candlestick charts with indicators and draw my own levels | High |
| US-12 | As a student I can place bracket, trailing and after-market orders, and see my risk first | High |
| US-13 | As a student I can review my habits in a journal with a note on every closed trade | High |
| US-14 | As a trader I can mark levels on my students' charts and run quizzes | High |
| US-15 | As an admin I can approve traders, create accounts and see platform numbers | Medium |
| US-16 | As a student I can chat with an AI coach that knows my account | Medium |
| US-17 | As the team we want the WebSocket and login limits to be production-safe | Medium |

| Sprint | Goal | Stories | Done when |
|---|---|---|---|
| 7 | Market data | US-11 | Candles API with tests; candlestick chart, indicators, drawing tools |
| 8 | Orders and journal | US-12, US-13 | Set-aside rules, brackets, trailing, AMO, reviews, journal, all tested |
| 9 | Classroom and admin | US-14, US-15, US-16, US-17 | Quizzes, levels, approvals, chat, tickets; browser walk-through clean on PostgreSQL |

**Retrospective (version 2)**
- The browser walk-through found a CSS grid ordering bug and a theme-timing bug that unit tests could not see, so a scripted headless-browser run is now part of "done".
- Upgrading a real version-1 PostgreSQL database showed that a longer order type needed a wider column; the schema upgrade now widens text columns too.

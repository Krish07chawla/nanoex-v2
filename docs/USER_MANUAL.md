# User manual

NanoEX uses **virtual money only**. Prices are delayed (or simulated) and nothing is financial advice.
The top bar always shows whether NSE is open and where prices come from.

## Everyone

- **Theme**: the sun or moon button switches between the dark (night) and light (day) look.
- **Settings**: change your name and password.
- **Charts**: open **Trade** (students) or **Charts** (traders and admins).
  - Timeframes: 1m, 5m, 15m, 1H, 1D. Scroll to zoom, drag to move.
  - **Indicators**: SMA 20, SMA 50, EMA 9, Bollinger Bands and VWAP on the price; RSI and MACD in their own panels.
  - **Line**: click once to draw a horizontal support or resistance line.
  - **Trend**: click two points to draw a trend line.
  - **Measure**: click two points to see the % move and number of candles.
  - **Clear** removes your drawings for that stock. Drawings are saved in your browser. Press Esc to leave a tool.
- Keyboard: `/` jumps to stock search.

## Student

1. **Log in.** The admin creates your account and gives you an email and temporary password (change it in **Settings**). The admin also sends virtual money; it appears in **Wallet** and on **Overview**.
2. **Study the stock.** On **Trade**, pick a stock from the list (star it to add it to your watchlist). Read the trend and RSI pills, the day and 52-week ranges, and the market depth.
3. **Place an order** with the ticket on the right:
   - **Market** buys or sells now. **Limit** waits for your price.
   - **Stop-loss** (sell) fires if the price falls to your trigger. **Trailing** follows the highest price and sells if it drops by your %.
   - Tick **Add target and stop-loss** for a **bracket order**. The ticket shows how much you risk, what you could make, and the risk-reward ratio. **Size by risk** works out how many shares to buy if you want to risk, say, 1% of your capital.
   - Your limit, target and stop appear as dashed lines on the chart. **Drag a line** to change the price.
   - When NSE is closed you can tick **After-market order**: it fills when the market opens.
   - Shortcuts: `B` buy side, `S` sell side.
4. **Waiting orders** set money (buys) or shares (sells) aside, so the same rupee is never used twice. See and cancel them under the chart or on **Orders** (where you can also change quantity and price, and download a CSV).
5. **Journal** shows win rate, profit factor, worst drop from a peak, your account value over time and profit by stock. Every closed trade gets a short **coach note**; click a reviewed order on **Orders** to read it.
6. **Classes**: enter the six-letter code from your trader. You see the trader's levels on your chart, their notes and ideas, quizzes (answer once; the right answer is shown when the trader closes the quiz), Q&A, a class leaderboard and your private notes. Ended classes can be replayed with a play button and slider.
7. **AI coach**: chat about any stock or your portfolio, or ask for **Trade ideas**. Ideas are checked by the system and you always place the order yourself. The scorecard shows how past ideas moved.
8. **Price alerts** (on Trade): set a price and get a pop-up when it is crossed.

## Trader

1. Log in with the email and temporary password the admin gave you, and change the password in **Settings**.
2. **My classes → New class**: give it a title and up to six stocks. Share the join code.
3. **Start class** when ready. Then:
   - **Mark level for class** (chart toolbar): click the chart and choose Support, Resistance, Target or Level. Every student sees the line at once. Remove it from the "Levels on this chart" list.
   - **Teach** panel: post a Note, Buy idea or Sell idea. The live price is stamped on each post.
   - **Quiz**: write a question with 2–4 options and mark the correct one. Watch answers arrive, then **Close and show answer**.
   - Answer questions in the **Questions** tab.
4. **End class**. Students can replay it.

## Admin

- **Overview**: students, money issued, trades today, live classes, trades per day, and traders waiting for approval.
- **Accounts are created only by you.** Students and traders cannot sign up. On **Users → Create accounts** choose Student or Trader, then either fill in one person or **Paste a list** (one per line: `name, email` or `name, email, password`). Leave the password out and NanoEX makes one. Students can get starting money in the same step. The next screen shows every login once; **Download logins (CSV)** and share them privately.
- **Users**: filter and search; **Disable/Enable** accounts; tick students and **Send money** (or take it back) for the selected students or all.
- Click a name to see holdings, orders and the wallet ledger, and to **Reset password**.
- **Audit log**: every money move and account change, newest first.

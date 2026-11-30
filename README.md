# 📈 StockXpert — Indian Equity Terminal

<p align="center">
  <strong>A fast, installable (PWA) Indian stock market analytics terminal built for NSE &amp; BSE equities.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/FastAPI-005571?style=for-the-badge&logo=fastapi&logoColor=white" alt="FastAPI"/>
  <img src="https://img.shields.io/badge/Python-3.10+-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python"/>
  <img src="https://img.shields.io/badge/TradingView_Charts-131722?style=for-the-badge&logo=tradingview&logoColor=white" alt="Lightweight Charts"/>
  <img src="https://img.shields.io/badge/PWA-Installable-14532D?style=for-the-badge&logo=pwa&logoColor=white" alt="PWA"/>
</p>

---

## ✨ Key Capabilities

### 📊 Interactive Multi-Timeframe Charting
- **Intraday & Historical Candles**: `1D` (`5m` candles), `5D` (`15m`), `15D` (`1h`), `1M`–`MAX` (`1d`), plus smart custom date range switching.
- **Technical Overlays & Oscillators**: `SMA 20`, `SMA 50`, `Bollinger Bands (20, 2)`, `Volume`, `RSI (14)`, and `MACD (12, 26, 9)` computed in pure Python.
- **Editable Trader Drawing Suite**: Horizontal S/R lines, Vertical Date markers, Trendlines, Extended Rays, Fibonacci Retracements, and Price Target Ranges — with per-drawing color picker, edit, delete, undo, and `localStorage` persistence.
- **Compare Mode & Fullscreen Expand**: Overlay normalized `%` returns against `NIFTY 50` or any stock, and maximize any chart (`Price`, `RSI`, `MACD`) into an interactive modal.

### ⚡ Live Data, Indices & Screener
- **WebSocket Tick Stream & IST Clock**: Real-time `/ws/ticks/{symbol}` WebSocket stream updating the active price, alerts, and live chart candle, paired with an `HH:MM:SS IST` clock and `NSE Open / Closed` indicator.
- **Clickable Market Indices**: Live banner for **NIFTY 50**, **SENSEX**, **BANK NIFTY**, and **INDIA VIX**, each opening a dedicated constituent breakdown page (`/index-detail.html`).
- **NSE Market Screener**: Dedicated `/screener.html` page scanning NSE bellwethers for Top Gainers, Top Losers, and Sector filtering.

### 💼 Portfolio, Watchlist & Fundamental Insights
- **Portfolio & Watchlist**: Track holdings with Buy Price, live P&L (`₹` and `%`), allocation bar, JSON Export/Import, Watchlist starring, and `Above ≥` / `Below ≤` price alerts.
- **Fundamentals & Scorecard**: Market Cap, P/E, EPS, Div. Yield, P/B, ROE, 52W Range bar, Quarterly Revenue vs Net Profit chart, Shareholding Pattern (Promoters / Institutions / Public), Analyst Consensus & Target Price, and automated Pros/Cons Scorecard.

### 📱 Responsive PWA
- Installable on desktop and mobile via `manifest.json` + Service Worker (`sw.js`), with Warm **Cream** and **Charcoal** themes designed across Desktop, Laptop, Tablet, and Mobile viewports.

---

## 🏗️ Project Structure

```text
StockXpert/
├── api/
│   ├── index.py            # FastAPI app, pure-Python indicators, REST & WebSocket endpoints
│   └── nse_data.py         # Curated NSE symbols, sector peers & index constituents
├── public/
│   ├── index.html          # Main equity terminal
│   ├── index-detail.html   # Dedicated index & constituent stocks page
│   ├── screener.html       # NSE market screener
│   ├── style.css           # Cream & Charcoal responsive design system
│   ├── script.js           # Charts, drawing tools, WebSocket client, portfolio & alerts
│   ├── manifest.json       # PWA manifest
│   ├── sw.js               # Service worker
│   └── icon.svg            # App icon
├── tests/
│   └── test_api.py         # Pytest suite for REST, WebSocket, and PWA endpoints
├── requirements.txt
└── vercel.json             # Vercel serverless + static routing
```

---

## 🔌 API Endpoints

| Endpoint | Description |
| :--- | :--- |
| `GET /api/health` | Service health check |
| `GET /api/symbols` | Full NSE equity symbol directory with offline fallback |
| `GET /api/search?q=` | Universal live stock search |
| `GET /api/market-indices` | Live quotes for NIFTY 50, SENSEX, BANK NIFTY, INDIA VIX |
| `GET /api/stock-data/{symbol}` | Intraday/daily OHLCV, indicators, fundamentals, shareholding & analyst targets |
| `GET /api/financials/{symbol}` | Last 4 quarters Revenue, Net Profit & Margin |
| `GET /api/similar-stocks/{symbol}` | Sector peers & dynamic recommendations |
| `GET /api/news/{symbol}` | Latest stock news via Google News RSS |
| `GET /api/screener` | Concurrent NSE bellwether screener |
| `GET /api/index-detail/{symbol}` | Index history & constituent stock quotes |
| `WS /ws/ticks/{symbol}` | Real-time WebSocket tick stream |

---

## 🚀 Quickstart (Local)

```bash
# 1. Create and activate a virtual environment (recommended)
python -m venv venv
# Windows: .\venv\Scripts\activate
# macOS/Linux: source venv/bin/activate

# 2. Install dependencies
pip install -r requirements.txt

# 3. Start the server from project root
uvicorn api.index:app --reload --port 8000
```

Open **http://127.0.0.1:8000** in your browser.

---

## 🧪 Running Tests

```bash
python -m pytest tests/test_api.py -v
```

---

## ☁️ Deploying to Vercel

1. Push the repository to GitHub/GitLab/Bitbucket.
2. Import the project in [vercel.com](https://vercel.com) (Framework Preset: **Other**, Root Directory: `.`).
3. [`vercel.json`](vercel.json) automatically routes `/api/*` to [`api/index.py`](api/index.py) and serves [`public/`](public/) via Vercel's CDN. *(Note: Serverless platforms do not keep long-lived WebSockets open, so the frontend automatically falls back to HTTP polling on Vercel.)*

---

## ⚠️ Disclaimer

Market prices, fundamentals, and news are sourced from public third-party feeds (Yahoo Finance / NSE / Google News) and predefined sector mappings. Data may be delayed or cached. **StockXpert** is built for educational and analytical purposes only — not financial advice.

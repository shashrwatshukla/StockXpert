import asyncio
import csv
import datetime
import io
import math
import os
import statistics
import threading
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any, Optional

import requests
from fastapi import FastAPI, HTTPException, Query, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

try:
    from api.nse_data import INDEX_META, POPULAR_STOCKS, SYMBOL_LOOKUP, get_peers_for_symbol
except ImportError:
    from nse_data import INDEX_META, POPULAR_STOCKS, SYMBOL_LOOKUP, get_peers_for_symbol

app = FastAPI(
    title="StockXpert API",
    description="Indian Stock Market Analytics & Portfolio Platform",
    version="5.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

YF_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
}

_cache: dict[str, dict[str, Any]] = {}
CACHE_TTL_SECONDS = 900  # 15 minutes

_yf_lock = threading.Lock()
_yf_session: Optional[requests.Session] = None
_yf_crumb: Optional[str] = None
_yf_crumb_expires: float = 0.0


def set_cache(key: str, data: Any, ttl: int = CACHE_TTL_SECONDS) -> None:
    _cache[key] = {
        "expires": datetime.datetime.now().timestamp() + ttl,
        "data": data,
    }


def get_cache(key: str) -> Optional[Any]:
    entry = _cache.get(key)
    if entry and datetime.datetime.now().timestamp() < entry["expires"]:
        return entry["data"]
    return None


def _get_yf_session_and_crumb(force_refresh: bool = False) -> tuple[requests.Session, Optional[str]]:
    """Maintain a reusable requests.Session + Yahoo Finance crumb for quoteSummary."""
    global _yf_session, _yf_crumb, _yf_crumb_expires
    now = datetime.datetime.now().timestamp()
    with _yf_lock:
        if not force_refresh and _yf_session is not None and _yf_crumb and now < _yf_crumb_expires:
            return _yf_session, _yf_crumb

        sess = requests.Session()
        sess.headers.update(YF_HEADERS)
        try:
            sess.get("https://fc.yahoo.com", timeout=5)
            crumb_resp = sess.get("https://query1.finance.yahoo.com/v1/test/getcrumb", timeout=5)
            if crumb_resp.status_code == 200 and crumb_resp.text and "Unauthorized" not in crumb_resp.text:
                _yf_session = sess
                _yf_crumb = crumb_resp.text.strip()
                _yf_crumb_expires = now + 3600
                return _yf_session, _yf_crumb
        except Exception as exc:
            print(f"Yahoo crumb refresh failed: {exc}")

        _yf_session = sess
        _yf_crumb = None
        return sess, None


def _raw_val(obj: Any) -> Any:
    """Extract .raw from Yahoo quoteSummary field dicts or return plain value."""
    if isinstance(obj, dict):
        return obj.get("raw")
    return obj


# -----------------------------------------------------------------------------
# Pure-Python Technical Indicators
# -----------------------------------------------------------------------------
def _ema_series(values: list[float], span: int) -> list[float]:
    if not values:
        return []
    alpha = 2.0 / (span + 1.0)
    ema = [values[0]]
    for val in values[1:]:
        ema.append(alpha * val + (1.0 - alpha) * ema[-1])
    return ema


def _compute_indicators(records: list[dict[str, Any]]) -> list[dict[str, Any]]:
    n = len(records)
    if n == 0:
        return records

    closes = [float(r["Close"]) for r in records]
    highs = [float(r["High"]) for r in records]
    lows = [float(r["Low"]) for r in records]

    ema12 = _ema_series(closes, 12)
    ema26 = _ema_series(closes, 26)
    ema20 = _ema_series(closes, 20)
    macd_line = [a - b for a, b in zip(ema12, ema26)]
    signal_line = _ema_series(macd_line, 9)

    trs: list[float] = []
    for i in range(n):
        if i == 0:
            trs.append(highs[i] - lows[i])
        else:
            trs.append(
                max(
                    highs[i] - lows[i],
                    abs(highs[i] - closes[i - 1]),
                    abs(lows[i] - closes[i - 1]),
                )
            )

    rsi_vals: list[Optional[float]] = [None] * n
    if n > 14:
        gains = [max(closes[i] - closes[i - 1], 0.0) for i in range(1, n)]
        losses = [max(closes[i - 1] - closes[i], 0.0) for i in range(1, n)]
        avg_gain = sum(gains[:14]) / 14.0
        avg_loss = sum(losses[:14]) / 14.0
        for i in range(14, n):
            if i > 14:
                avg_gain = (avg_gain * 13.0 + gains[i - 1]) / 14.0
                avg_loss = (avg_loss * 13.0 + losses[i - 1]) / 14.0
            if avg_loss == 0:
                rsi_vals[i] = 100.0
            else:
                rs = avg_gain / avg_loss
                rsi_vals[i] = round(100.0 - (100.0 / (1.0 + rs)), 2)

    for i, rec in enumerate(records):
        if i >= 19:
            win20 = closes[i - 19 : i + 1]
            sma20 = sum(win20) / 20.0
            std20 = statistics.pstdev(win20) if len(win20) > 1 else 0.0
            rec["SMA_20"] = round(sma20, 2)
            rec["BB_Mid"] = round(sma20, 2)
            rec["BB_Upper"] = round(sma20 + 2.0 * std20, 2)
            rec["BB_Lower"] = round(sma20 - 2.0 * std20, 2)
        else:
            rec["SMA_20"] = None
            rec["BB_Mid"] = None
            rec["BB_Upper"] = None
            rec["BB_Lower"] = None

        rec["SMA_50"] = round(sum(closes[i - 49 : i + 1]) / 50.0, 2) if i >= 49 else None
        rec["ATR"] = round(sum(trs[i - 13 : i + 1]) / 14.0, 2) if i >= 13 else None
        rec["EMA_20"] = round(ema20[i], 2)
        rec["MACD"] = round(macd_line[i], 3)
        rec["Signal"] = round(signal_line[i], 3)
        rec["Histogram"] = round(macd_line[i] - signal_line[i], 3)
        rec["RSI"] = rsi_vals[i]

    return records


# -----------------------------------------------------------------------------
# Yahoo Finance Clients (Chart + QuoteSummary Fundamentals)
# -----------------------------------------------------------------------------
def _format_yf_ticker(symbol: str) -> str:
    s = symbol.strip().upper()
    if s.startswith("^") or "." in s:
        return s
    return f"{s}.NS"


def _fetch_yf_chart_sync(
    ticker_symbol: str,
    period1: Optional[int] = None,
    period2: Optional[int] = None,
    range_str: str = "5d",
    interval: str = "1d",
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{ticker_symbol}"
    params: dict[str, Any] = {"interval": interval, "includePrePost": "false"}
    if period1 is not None and period2 is not None:
        params["period1"] = period1
        params["period2"] = period2
    else:
        params["range"] = range_str

    resp = requests.get(url, params=params, headers=YF_HEADERS, timeout=8)
    resp.raise_for_status()
    payload = resp.json()

    results = payload.get("chart", {}).get("result")
    if not results:
        return {}, []

    result = results[0]
    meta = result.get("meta", {})
    timestamps = result.get("timestamp") or []
    quote = (result.get("indicators", {}).get("quote") or [{}])[0]

    opens = quote.get("open") or []
    highs = quote.get("high") or []
    lows = quote.get("low") or []
    closes = quote.get("close") or []
    volumes = quote.get("volume") or []

    is_intraday = interval != "1d"
    ist_tz = datetime.timezone(datetime.timedelta(hours=5, minutes=30))
    seen_times: set[Any] = set()
    records: list[dict[str, Any]] = []

    for i, ts in enumerate(timestamps):
        o = opens[i] if i < len(opens) else None
        h = highs[i] if i < len(highs) else None
        l = lows[i] if i < len(lows) else None
        c = closes[i] if i < len(closes) else None
        v = volumes[i] if i < len(volumes) else 0
        if c is None or o is None or h is None or l is None:
            continue
        if any(math.isnan(x) for x in (o, h, l, c)):
            continue

        dt_ist = datetime.datetime.fromtimestamp(ts, tz=ist_tz)
        if is_intraday:
            time_key: Any = int(ts) + 19800  # Shift to IST for Lightweight Charts axis display
            dt_str = dt_ist.strftime("%Y-%m-%d %H:%M")
        else:
            dt_str = dt_ist.strftime("%Y-%m-%d")
            time_key = dt_str

        if time_key in seen_times:
            continue
        seen_times.add(time_key)

        records.append(
            {
                "Time": time_key,
                "Date": dt_str,
                "Open": round(float(o), 2),
                "High": round(float(h), 2),
                "Low": round(float(l), 2),
                "Close": round(float(c), 2),
                "Volume": int(v) if v is not None else 0,
            }
        )

    return meta, records


def _fetch_quote_summary_sync(ticker_symbol: str) -> dict[str, Any]:
    """Fetch full company profile & valuation ratios via Yahoo Finance v10 + crumb."""
    for attempt in range(2):
        sess, crumb = _get_yf_session_and_crumb(force_refresh=(attempt == 1))
        if not crumb:
            continue
        try:
            url = f"https://query1.finance.yahoo.com/v10/finance/quoteSummary/{ticker_symbol}"
            params = {
                "modules": "assetProfile,summaryDetail,defaultKeyStatistics,financialData,price,majorHoldersBreakdown",
                "crumb": crumb,
            }
            resp = sess.get(url, params=params, timeout=6)
            if resp.status_code == 401:
                continue
            if resp.status_code != 200:
                return {}
            res = (resp.json().get("quoteSummary", {}).get("result") or [{}])[0]
            return res
        except Exception as exc:
            print(f"quoteSummary error for {ticker_symbol}: {exc}")
    return {}


def _fetch_quote_sync(ticker_symbol: str) -> dict[str, Any]:
    try:
        meta, records = _fetch_yf_chart_sync(ticker_symbol, range_str="5d")
        if not records and not meta:
            return {"price": None, "change": None, "changePct": None}

        latest_close = meta.get("regularMarketPrice") or (records[-1]["Close"] if records else None)
        if len(records) >= 2:
            prev_close = records[-2]["Close"]
        else:
            prev_close = meta.get("chartPreviousClose") or latest_close

        if latest_close is None:
            return {"price": None, "change": None, "changePct": None}

        change = float(latest_close) - float(prev_close)
        change_pct = (change / float(prev_close) * 100.0) if prev_close else 0.0
        return {
            "price": round(float(latest_close), 2),
            "change": round(change, 2),
            "changePct": round(change_pct, 2),
        }
    except Exception:
        return {"price": None, "change": None, "changePct": None}


# -----------------------------------------------------------------------------
# API Endpoints
# -----------------------------------------------------------------------------
@app.get("/api/health")
async def health_check():
    return {"status": "ok", "service": "StockXpert API", "version": "5.1.0"}


@app.get("/api/symbols")
async def get_nse_symbols():
    cache_key = "nse_symbols_v2"
    if cached := get_cache(cache_key):
        return cached

    def _load_symbols():
        symbols_map: dict[str, dict[str, str]] = {
            item["symbol"]: dict(item) for item in POPULAR_STOCKS
        }
        try:
            url = "https://archives.nseindia.com/content/equities/EQUITY_L.csv"
            resp = requests.get(url, headers=YF_HEADERS, timeout=4)
            resp.raise_for_status()
            reader = csv.DictReader(io.StringIO(resp.text))
            for row in reader:
                sym = (row.get("SYMBOL") or "").strip()
                if not sym or len(sym) >= 16:
                    continue
                if sym not in symbols_map:
                    comp_name = (row.get("NAME OF COMPANY") or sym).strip()
                    symbols_map[sym] = {
                        "symbol": sym,
                        "name": comp_name,
                        "sector": "NSE Equity",
                    }
        except Exception as exc:
            print(f"NSE CSV fallback active ({exc})")

        popular_set = {s["symbol"] for s in POPULAR_STOCKS}
        popular_list = [symbols_map[s["symbol"]] for s in POPULAR_STOCKS]
        other_list = sorted(
            [v for k, v in symbols_map.items() if k not in popular_set],
            key=lambda x: x["symbol"],
        )
        return {"symbols": popular_list + other_list}

    data = await asyncio.to_thread(_load_symbols)
    set_cache(cache_key, data, ttl=86400)
    return data


@app.get("/api/search")
async def search_stocks(q: str = Query(..., min_length=1)):
    """Universal live search via Yahoo Finance India for any NSE/BSE/Global stock."""
    query = q.strip()
    cache_key = f"search_{query.lower()}"
    if cached := get_cache(cache_key):
        return cached

    def _search():
        try:
            url = "https://query1.finance.yahoo.com/v1/finance/search"
            params = {"q": query, "quotesCount": 10, "newsCount": 0, "region": "IN"}
            resp = requests.get(url, params=params, headers=YF_HEADERS, timeout=5)
            resp.raise_for_status()
            quotes = resp.json().get("quotes") or []
            results = []
            for item in quotes:
                sym = item.get("symbol", "")
                if not sym:
                    continue
                # Prefer NSE/BSE or clean equity symbols
                if item.get("quoteType") not in ("EQUITY", "INDEX", "ETF"):
                    continue
                display_sym = sym[:-3] if sym.endswith(".NS") else sym
                results.append(
                    {
                        "symbol": display_sym,
                        "rawSymbol": sym,
                        "name": item.get("longname") or item.get("shortname") or display_sym,
                        "sector": item.get("sector") or item.get("exchDisp") or "Market",
                    }
                )
            return {"results": results}
        except Exception as exc:
            print(f"Search error for {query}: {exc}")
            return {"results": []}

    data = await asyncio.to_thread(_search)
    set_cache(cache_key, data, ttl=1800)
    return data


@app.get("/api/market-indices")
async def get_market_indices():
    cache_key = "market_indices"
    if cached := get_cache(cache_key):
        return cached

    indices = [
        {"symbol": "^NSEI", "label": "NIFTY 50"},
        {"symbol": "^BSESN", "label": "SENSEX"},
        {"symbol": "^NSEBANK", "label": "BANK NIFTY"},
        {"symbol": "^INDIAVIX", "label": "INDIA VIX"},
    ]

    quotes = await asyncio.gather(
        *[asyncio.to_thread(_fetch_quote_sync, idx["symbol"]) for idx in indices]
    )

    result = [
        {
            "symbol": idx["symbol"],
            "label": idx["label"],
            "price": q["price"],
            "change": q["change"],
            "changePct": q["changePct"],
        }
        for idx, q in zip(indices, quotes)
    ]

    payload = {"indices": result}
    set_cache(cache_key, payload, ttl=15)
    return payload


@app.get("/api/stock-data/{symbol}")
async def get_stock_data(
    symbol: str,
    start_date: str,
    end_date: str,
    range_str: Optional[str] = Query(default=None),
):
    clean_symbol = symbol.strip().upper()
    yf_symbol = _format_yf_ticker(clean_symbol)
    cache_key = f"stock_v5_{yf_symbol}_{start_date}_{end_date}_{range_str or 'auto'}"
    if cached := get_cache(cache_key):
        return cached

    def _fetch_stock():
        today = datetime.datetime.now(datetime.timezone.utc).date()
        start_dt = datetime.datetime.strptime(start_date, "%Y-%m-%d").replace(tzinfo=datetime.timezone.utc)
        end_dt = datetime.datetime.strptime(end_date, "%Y-%m-%d").replace(tzinfo=datetime.timezone.utc)

        if start_dt.date() > today:
            start_dt = datetime.datetime.combine(today, datetime.time.min, tzinfo=datetime.timezone.utc)
        if end_dt.date() > today:
            end_dt = datetime.datetime.combine(today, datetime.time.min, tzinfo=datetime.timezone.utc)
        if start_dt > end_dt:
            start_dt, end_dt = end_dt, start_dt

        days_span = (end_dt.date() - start_dt.date()).days

        # Choose optimal candle interval based on timeframe
        if range_str == "1d" or days_span <= 1:
            interval = "5m"
            meta, records = _fetch_yf_chart_sync(yf_symbol, range_str="5d", interval=interval)
            if records:
                records = _compute_indicators(records)
                last_day = records[-1]["Date"][:10]
                sliced = [r for r in records if r["Date"].startswith(last_day)]
            else:
                sliced = []
        elif range_str == "5d" or days_span <= 5:
            interval = "15m"
            meta, records = _fetch_yf_chart_sync(yf_symbol, range_str="1mo", interval=interval)
            if records:
                records = _compute_indicators(records)
                req_start_str = start_dt.strftime("%Y-%m-%d")
                sliced = [r for r in records if r["Date"][:10] >= req_start_str]
                if len(sliced) < 10:
                    sliced = records[-125:]
            else:
                sliced = []
        elif range_str == "15d" or days_span <= 30:
            interval = "60m"
            fetch_start = start_dt - datetime.timedelta(days=15)
            p1 = int(fetch_start.timestamp())
            p2 = int((end_dt + datetime.timedelta(days=1)).timestamp())
            meta, records = _fetch_yf_chart_sync(yf_symbol, period1=p1, period2=p2, interval=interval)
            if not records:
                meta, records = _fetch_yf_chart_sync(yf_symbol, range_str="1mo", interval=interval)
            if records:
                records = _compute_indicators(records)
                req_start_str = start_dt.strftime("%Y-%m-%d")
                sliced = [r for r in records if r["Date"][:10] >= req_start_str]
                if len(sliced) < 10:
                    sliced = records[-80:]
            else:
                sliced = []
        else:
            interval = "1d"
            fetch_start = start_dt - datetime.timedelta(days=90)
            p1 = int(fetch_start.timestamp())
            p2 = int((end_dt + datetime.timedelta(days=1)).timestamp())

            meta, records = _fetch_yf_chart_sync(yf_symbol, period1=p1, period2=p2, interval="1d")
            if not records and not clean_symbol.endswith(".BO") and "." not in clean_symbol:
                meta_bo, records_bo = _fetch_yf_chart_sync(f"{clean_symbol}.BO", period1=p1, period2=p2, interval="1d")
                if records_bo:
                    meta, records = meta_bo, records_bo

            if not records:
                meta, records = _fetch_yf_chart_sync(yf_symbol, range_str="1y", interval="1d")

            if records:
                records = _compute_indicators(records)
                req_start_str = start_dt.strftime("%Y-%m-%d")
                sliced = [r for r in records if r["Date"] >= req_start_str]
                if len(sliced) < 2:
                    sliced = records[-30:]
            else:
                sliced = []

        if not sliced:
            raise HTTPException(status_code=404, detail=f"No market data found for {clean_symbol}")

        # Live fundamentals via quoteSummary
        qs = _fetch_quote_summary_sync(meta.get("symbol") or yf_symbol)
        asset_profile = qs.get("assetProfile") or {}
        summary_detail = qs.get("summaryDetail") or {}
        key_stats = qs.get("defaultKeyStatistics") or {}
        fin_data = qs.get("financialData") or {}
        price_mod = qs.get("price") or {}
        holders = qs.get("majorHoldersBreakdown") or {}

        meta_lookup = SYMBOL_LOOKUP.get(clean_symbol, {})

        insiders_raw = _raw_val(holders.get("insidersPercentHeld"))
        inst_raw = _raw_val(holders.get("institutionsPercentHeld"))
        promoters_pct = round(float(insiders_raw) * 100.0, 2) if insiders_raw is not None else None
        institutions_pct = round(float(inst_raw) * 100.0, 2) if inst_raw is not None else None
        public_pct = (
            round(max(0.0, 100.0 - (promoters_pct or 0.0) - (institutions_pct or 0.0)), 2)
            if (promoters_pct is not None or institutions_pct is not None)
            else None
        )

        debt_to_eq = _raw_val(fin_data.get("debtToEquity"))
        profit_margins_raw = _raw_val(fin_data.get("profitMargins"))

        div_yield_raw = _raw_val(summary_detail.get("dividendYield"))
        if div_yield_raw is not None:
            div_yield_pct = round(float(div_yield_raw) * 100.0, 2) if div_yield_raw < 0.25 else round(float(div_yield_raw), 2)
        else:
            div_yield_pct = None

        roe_raw = _raw_val(fin_data.get("returnOnEquity"))
        roe_pct = round(float(roe_raw) * 100.0, 2) if roe_raw is not None else None

        volumes = [r["Volume"] for r in sliced if r["Volume"] > 0]
        fallback_avg_vol = int(sum(volumes) / len(volumes)) if volumes else None

        current_price = _raw_val(fin_data.get("currentPrice")) or _raw_val(price_mod.get("regularMarketPrice")) or meta.get("regularMarketPrice") or sliced[-1]["Close"]
        prev_close = _raw_val(summary_detail.get("previousClose")) or _raw_val(price_mod.get("regularMarketPreviousClose")) or (sliced[-2]["Close"] if len(sliced) >= 2 else sliced[-1]["Close"])

        safe_info = {
            "symbol": clean_symbol,
            "shortName": _raw_val(price_mod.get("longName")) or _raw_val(price_mod.get("shortName")) or meta.get("longName") or meta.get("shortName") or meta_lookup.get("name", clean_symbol),
            "sector": asset_profile.get("sector") or meta_lookup.get("sector") or "NSE Equity",
            "industry": asset_profile.get("industry") or meta.get("instrumentType") or "--",
            "website": asset_profile.get("website") or "",
            "longBusinessSummary": asset_profile.get("longBusinessSummary") or f"{meta_lookup.get('name', clean_symbol)} trades on the Indian stock market under ticker {clean_symbol}.",
            "marketCap": _raw_val(summary_detail.get("marketCap")) or _raw_val(price_mod.get("marketCap")),
            "trailingPE": _raw_val(summary_detail.get("trailingPE")),
            "trailingEps": _raw_val(key_stats.get("trailingEps")),
            "dividendYield": div_yield_pct,
            "fiftyTwoWeekHigh": _raw_val(summary_detail.get("fiftyTwoWeekHigh")) or meta.get("fiftyTwoWeekHigh"),
            "fiftyTwoWeekLow": _raw_val(summary_detail.get("fiftyTwoWeekLow")) or meta.get("fiftyTwoWeekLow"),
            "averageVolume": _raw_val(summary_detail.get("averageVolume")) or fallback_avg_vol,
            "beta": _raw_val(key_stats.get("beta")) or _raw_val(summary_detail.get("beta")),
            "priceToBook": _raw_val(key_stats.get("priceToBook")),
            "returnOnEquity": roe_pct,
            "currentPrice": current_price,
            "previousClose": prev_close,
            "debtToEquity": round(float(debt_to_eq), 2) if debt_to_eq is not None else None,
            "profitMargins": round(float(profit_margins_raw) * 100.0, 2) if profit_margins_raw is not None else None,
            "shareholding": {
                "promotersPct": promoters_pct,
                "institutionsPct": institutions_pct,
                "publicPct": public_pct,
                "institutionsCount": _raw_val(holders.get("institutionsCount")),
            },
            "analyst": {
                "targetMean": _raw_val(fin_data.get("targetMeanPrice")),
                "targetLow": _raw_val(fin_data.get("targetLowPrice")),
                "targetHigh": _raw_val(fin_data.get("targetHighPrice")),
                "recommendation": fin_data.get("recommendationKey"),
                "analystCount": _raw_val(fin_data.get("numberOfAnalystOpinions")),
            },
        }

        return {"history": sliced, "info": safe_info}

    data = await asyncio.to_thread(_fetch_stock)
    set_cache(cache_key, data)
    return data


@app.get("/api/batch-prices")
async def get_batch_prices(symbols: str = Query(...)):
    symbol_list = [s.strip().upper() for s in symbols.split(",") if s.strip()]
    if not symbol_list:
        return {}

    quotes = await asyncio.gather(
        *[asyncio.to_thread(_fetch_quote_sync, _format_yf_ticker(sym)) for sym in symbol_list]
    )
    return {sym: q for sym, q in zip(symbol_list, quotes)}


@app.get("/api/similar-stocks/{symbol}")
async def get_similar_stocks(symbol: str):
    clean_symbol = symbol.strip().upper()
    yf_symbol = _format_yf_ticker(clean_symbol)
    cache_key = f"similar_v3_{clean_symbol}"
    if cached := get_cache(cache_key):
        return cached

    def _discover_peers():
        # 1. Try Yahoo Finance recommendationsbysymbol for dynamic per-stock peers
        rec_peers: list[str] = []
        try:
            url = f"https://query1.finance.yahoo.com/v6/finance/recommendationsbysymbol/{yf_symbol}"
            resp = requests.get(url, headers=YF_HEADERS, timeout=5)
            if resp.status_code == 200:
                recs = (resp.json().get("finance", {}).get("result") or [{}])[0].get("recommendedSymbols") or []
                for r in recs:
                    rsym = (r.get("symbol") or "").upper()
                    short_sym = rsym[:-3] if rsym.endswith(".NS") else rsym
                    if short_sym and short_sym != clean_symbol:
                        rec_peers.append(short_sym)
        except Exception:
            pass

        # 2. Get real sector from SYMBOL_LOOKUP or quoteSummary
        sector = SYMBOL_LOOKUP.get(clean_symbol, {}).get("sector", "")
        if not sector:
            qs = _fetch_quote_summary_sync(yf_symbol)
            sector = (qs.get("assetProfile") or {}).get("sector", "")

        sector_name, curated_peers = get_peers_for_symbol(clean_symbol, sector)

        # Combine dynamic recommendations with curated sector peers (deduped)
        combined: list[str] = []
        for s in (curated_peers if clean_symbol in SYMBOL_LOOKUP else rec_peers + curated_peers):
            if s not in combined and s != clean_symbol:
                combined.append(s)
        for s in rec_peers:
            if s not in combined and s != clean_symbol:
                combined.append(s)

        return sector_name, combined[:6]

    sector_name, peer_symbols = await asyncio.to_thread(_discover_peers)

    quotes = await asyncio.gather(
        *[asyncio.to_thread(_fetch_quote_sync, _format_yf_ticker(sym)) for sym in peer_symbols]
    )

    similar_data = []
    for sym, q in zip(peer_symbols, quotes):
        meta = SYMBOL_LOOKUP.get(sym, {})
        similar_data.append(
            {
                "symbol": sym,
                "name": meta.get("name", sym),
                "price": q["price"],
                "changePct": q["changePct"],
            }
        )

    result = {"sector": sector_name, "similar": similar_data}
    set_cache(cache_key, result, ttl=600)
    return result


@app.get("/api/news/{symbol}")
async def get_stock_news(symbol: str):
    clean_symbol = symbol.strip().upper()
    cache_key = f"news_v2_{clean_symbol}"
    if cached := get_cache(cache_key):
        return cached

    def _fetch_news():
        news_items = []
        try:
            rss_url = f"https://news.google.com/rss/search?q={clean_symbol}+NSE+stock&hl=en-IN&gl=IN&ceid=IN:en"
            resp = requests.get(rss_url, headers=YF_HEADERS, timeout=6)
            resp.raise_for_status()
            root = ET.fromstring(resp.content)
            for item in root.findall("./channel/item")[:6]:
                title = (item.findtext("title") or "").strip()
                link = (item.findtext("link") or "#").strip()
                pub_date = (item.findtext("pubDate") or "")[:16]
                source = item.findtext("source") or "Google News"
                if title:
                    news_items.append({"title": title, "link": link, "publisher": source, "date": pub_date})
        except Exception as exc:
            print(f"Google News RSS error: {exc}")

        return {"news": news_items}

    result = await asyncio.to_thread(_fetch_news)
    set_cache(cache_key, result, ttl=900)
    return result


@app.get("/api/financials/{symbol}")
async def get_quarterly_financials(symbol: str):
    clean_symbol = symbol.strip().upper()
    yf_symbol = _format_yf_ticker(clean_symbol)
    cache_key = f"financials_v1_{yf_symbol}"
    if cached := get_cache(cache_key):
        return cached

    def _fetch_fin():
        for attempt in range(2):
            sess, crumb = _get_yf_session_and_crumb(force_refresh=(attempt == 1))
            if not crumb:
                continue
            try:
                url = f"https://query1.finance.yahoo.com/v10/finance/quoteSummary/{yf_symbol}"
                params = {"modules": "earnings", "crumb": crumb}
                resp = sess.get(url, params=params, timeout=6)
                if resp.status_code == 401:
                    continue
                if resp.status_code != 200:
                    return {"quarterly": []}
                res = (resp.json().get("quoteSummary", {}).get("result") or [{}])[0]
                raw_q = res.get("earnings", {}).get("financialsChart", {}).get("quarterly") or []
                quarterly = []
                for q in raw_q:
                    rev = _raw_val(q.get("revenue"))
                    earn = _raw_val(q.get("earnings"))
                    margin = _raw_val(q.get("profitMargin"))
                    quarterly.append(
                        {
                            "date": q.get("date") or q.get("fiscalQuarter") or "--",
                            "revenue": rev,
                            "earnings": earn,
                            "profitMargin": round(float(margin) * 100.0, 2) if margin is not None else None,
                        }
                    )
                return {"quarterly": quarterly}
            except Exception as exc:
                print(f"Financials error for {yf_symbol}: {exc}")
        return {"quarterly": []}

    result = await asyncio.to_thread(_fetch_fin)
    set_cache(cache_key, result, ttl=3600)
    return result


@app.get("/api/live-quote/{symbol}")
async def get_live_quote(symbol: str):
    """Low-TTL live quote endpoint for real-time polling."""
    clean_symbol = symbol.strip().upper()
    yf_symbol = _format_yf_ticker(clean_symbol)
    cache_key = f"live_quote_{yf_symbol}"
    if cached := get_cache(cache_key):
        return cached

    q = await asyncio.to_thread(_fetch_quote_sync, yf_symbol)
    payload = {"symbol": clean_symbol, **q, "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat()}
    set_cache(cache_key, payload, ttl=5)
    return payload


@app.get("/api/index-detail/{symbol}")
async def get_index_detail(symbol: str):
    """Return index chart history, metadata, and constituent stocks with live prices."""
    idx_sym = symbol.strip().upper()
    if idx_sym not in INDEX_META:
        raise HTTPException(status_code=404, detail=f"Unknown index: {idx_sym}")

    meta_info = INDEX_META[idx_sym]
    cache_key = f"index_detail_{idx_sym}"
    if cached := get_cache(cache_key):
        return cached

    def _fetch_idx_chart():
        meta, records = _fetch_yf_chart_sync(idx_sym, range_str="1y")
        return meta, _compute_indicators(records)

    (chart_meta, history), quote, *constituent_quotes = await asyncio.gather(
        asyncio.to_thread(_fetch_idx_chart),
        asyncio.to_thread(_fetch_quote_sync, idx_sym),
        *[asyncio.to_thread(_fetch_quote_sync, _format_yf_ticker(c)) for c in meta_info["constituents"]],
    )

    constituents = []
    for sym, q in zip(meta_info["constituents"], constituent_quotes):
        lookup = SYMBOL_LOOKUP.get(sym, {})
        constituents.append(
            {
                "symbol": sym,
                "name": lookup.get("name", sym),
                "sector": lookup.get("sector", "NSE Equity"),
                "price": q["price"],
                "change": q["change"],
                "changePct": q["changePct"],
            }
        )

    payload = {
        "symbol": idx_sym,
        "name": meta_info["name"],
        "exchange": meta_info["exchange"],
        "description": meta_info["description"],
        "quote": quote,
        "fiftyTwoWeekHigh": chart_meta.get("fiftyTwoWeekHigh"),
        "fiftyTwoWeekLow": chart_meta.get("fiftyTwoWeekLow"),
        "history": history,
        "constituents": constituents,
    }
    set_cache(cache_key, payload, ttl=60)
    return payload


@app.get("/api/screener")
async def get_market_screener():
    """Concurrent screener across top 25 NSE bellwethers for Gainers, Losers & Sector filtering."""
    cache_key = "market_screener_v1"
    if cached := get_cache(cache_key):
        return cached

    stocks = POPULAR_STOCKS[:25]
    quotes = await asyncio.gather(
        *[asyncio.to_thread(_fetch_quote_sync, f"{s['symbol']}.NS") for s in stocks]
    )

    items = []
    for s, q in zip(stocks, quotes):
        items.append(
            {
                "symbol": s["symbol"],
                "name": s["name"],
                "sector": s["sector"],
                "price": q["price"],
                "change": q["change"],
                "changePct": q["changePct"],
            }
        )

    payload = {"stocks": items}
    set_cache(cache_key, payload, ttl=120)
    return payload


@app.websocket("/ws/ticks/{symbol}")
async def websocket_ticks(websocket: WebSocket, symbol: str):
    """Real-time tick-by-tick WebSocket stream for the active symbol."""
    await websocket.accept()
    clean_symbol = symbol.strip().upper()
    yf_symbol = _format_yf_ticker(clean_symbol)
    try:
        while True:
            q = await asyncio.to_thread(_fetch_quote_sync, yf_symbol)
            if q.get("price") is not None:
                await websocket.send_json(
                    {
                        "symbol": clean_symbol,
                        "price": q["price"],
                        "change": q["change"],
                        "changePct": q["changePct"],
                        "ts": datetime.datetime.now(datetime.timezone.utc).isoformat(),
                    }
                )
            await asyncio.sleep(2.5)
    except WebSocketDisconnect:
        pass
    except Exception:
        try:
            await websocket.close()
        except Exception:
            pass


# Serve static frontend locally when not running on Vercel Serverless
if not os.environ.get("VERCEL"):
    BASE_DIR = Path(__file__).resolve().parent.parent
    PUBLIC_DIR = BASE_DIR / "public"
    if PUBLIC_DIR.exists():
        app.mount("/", StaticFiles(directory=str(PUBLIC_DIR), html=True), name="static")

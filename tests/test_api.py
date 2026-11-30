import datetime

from fastapi.testclient import TestClient

from api.index import app

client = TestClient(app)


def test_static_pages_and_pwa():
    for path in ("/", "/screener.html", "/index-detail.html", "/manifest.json", "/sw.js", "/icon.svg"):
        resp = client.get(path)
        assert resp.status_code == 200, f"Failed on {path}"


def test_health():
    resp = client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"


def test_symbols():
    resp = client.get("/api/symbols")
    assert resp.status_code == 200
    symbols = resp.json()["symbols"]
    assert len(symbols) >= 50
    assert any(s["symbol"] == "RELIANCE" for s in symbols)


def test_market_indices():
    resp = client.get("/api/market-indices")
    assert resp.status_code == 200
    indices = resp.json()["indices"]
    labels = {i["label"] for i in indices}
    assert {"NIFTY 50", "SENSEX", "BANK NIFTY", "INDIA VIX"}.issubset(labels)


def test_stock_data_daily_and_intraday():
    today = datetime.date.today()
    start_1y = (today - datetime.timedelta(days=365)).strftime("%Y-%m-%d")
    today_str = today.strftime("%Y-%m-%d")

    r_daily = client.get(f"/api/stock-data/RELIANCE?start_date={start_1y}&end_date={today_str}")
    assert r_daily.status_code == 200
    payload = r_daily.json()
    assert len(payload["history"]) > 100
    assert payload["info"]["symbol"] == "RELIANCE"
    assert "shareholding" in payload["info"]
    assert "analyst" in payload["info"]

    r_intra = client.get(f"/api/stock-data/RELIANCE?start_date={today_str}&end_date={today_str}&range_str=1d")
    assert r_intra.status_code == 200
    assert len(r_intra.json()["history"]) > 10


def test_similar_stocks_and_financials():
    r_sim = client.get("/api/similar-stocks/TCS")
    assert r_sim.status_code == 200
    assert len(r_sim.json()["similar"]) > 0

    r_fin = client.get("/api/financials/RELIANCE")
    assert r_fin.status_code == 200
    assert "quarterly" in r_fin.json()


def test_screener_and_index_detail():
    r_scr = client.get("/api/screener")
    assert r_scr.status_code == 200
    assert len(r_scr.json()["stocks"]) >= 20

    r_idx = client.get("/api/index-detail/%5ENSEBANK")
    assert r_idx.status_code == 200
    assert r_idx.json()["name"] == "NIFTY BANK"
    assert len(r_idx.json()["constituents"]) > 0


def test_batch_prices_and_websocket():
    r_bat = client.get("/api/batch-prices?symbols=RELIANCE,TCS")
    assert r_bat.status_code == 200
    data = r_bat.json()
    assert "RELIANCE" in data and "TCS" in data

    with client.websocket_connect("/ws/ticks/RELIANCE") as ws:
        tick = ws.receive_json()
        assert tick["symbol"] == "RELIANCE"
        assert "price" in tick

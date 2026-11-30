"""Curated NSE stock metadata and sector peer mappings for reliable offline fallback and peer comparison."""

SECTOR_PEERS = {
    "Information Technology": ["TCS", "INFY", "WIPRO", "HCLTECH", "TECHM", "LTIM", "PERSISTENT", "COFORGE"],
    "Financial Services": ["HDFCBANK", "ICICIBANK", "SBIN", "KOTAKBANK", "AXISBANK", "BAJFINANCE", "BAJAJFINSV", "INDUSINDBK"],
    "Energy": ["RELIANCE", "ONGC", "BPCL", "IOC", "NTPC", "POWERGRID", "TATAPOWER", "ADANIGREEN"],
    "Automobile and Auto Components": ["TATAMOTORS", "MARUTI", "M&M", "BAJAJ-AUTO", "EICHERMOT", "HEROMOTOCO", "TVSMOTOR"],
    "Fast Moving Consumer Goods": ["HINDUNILVR", "ITC", "NESTLEIND", "BRITANNIA", "TATACONSUM", "DABUR", "MARICO", "GODREJCP"],
    "Healthcare": ["SUNPHARMA", "DRREDDY", "CIPLA", "DIVISLAB", "APOLLOHOSP", "LUPIN", "AUROPHARMA", "BIOCON"],
    "Metals & Mining": ["TATASTEEL", "JSWSTEEL", "HINDALCO", "VEDL", "COALINDIA", "NMDC", "SAIL", "JINDALSTEL"],
    "Telecommunication": ["BHARTIARTL", "IDEA", "TATACOMM", "INDUSTOWER"],
    "Capital Goods": ["LT", "SIEMENS", "ABB", "HAL", "BEL", "BHEL", "CUMMINSIND"],
    "Construction Materials": ["ULTRACEMCO", "AMBUJACEM", "SHREECEM", "ACC", "DALBHARAT"],
    "Consumer Services": ["ZOMATO", "TRENT", "TITAN", "DMART", "INDIGO", "IRCTC", "NYKAA"],
}

# Mapping common yfinance sector names to our curated NSE sectors
YF_SECTOR_ALIAS = {
    "Technology": "Information Technology",
    "Financial Services": "Financial Services",
    "Energy": "Energy",
    "Utilities": "Energy",
    "Consumer Cyclical": "Automobile and Auto Components",
    "Consumer Defensive": "Fast Moving Consumer Goods",
    "Healthcare": "Healthcare",
    "Basic Materials": "Metals & Mining",
    "Communication Services": "Telecommunication",
    "Industrials": "Capital Goods",
}

POPULAR_STOCKS = [
    {"symbol": "RELIANCE", "name": "Reliance Industries Ltd.", "sector": "Energy"},
    {"symbol": "TCS", "name": "Tata Consultancy Services Ltd.", "sector": "Information Technology"},
    {"symbol": "HDFCBANK", "name": "HDFC Bank Ltd.", "sector": "Financial Services"},
    {"symbol": "INFY", "name": "Infosys Ltd.", "sector": "Information Technology"},
    {"symbol": "ICICIBANK", "name": "ICICI Bank Ltd.", "sector": "Financial Services"},
    {"symbol": "HINDUNILVR", "name": "Hindustan Unilever Ltd.", "sector": "Fast Moving Consumer Goods"},
    {"symbol": "SBIN", "name": "State Bank of India", "sector": "Financial Services"},
    {"symbol": "BHARTIARTL", "name": "Bharti Airtel Ltd.", "sector": "Telecommunication"},
    {"symbol": "ITC", "name": "ITC Ltd.", "sector": "Fast Moving Consumer Goods"},
    {"symbol": "KOTAKBANK", "name": "Kotak Mahindra Bank Ltd.", "sector": "Financial Services"},
    {"symbol": "LT", "name": "Larsen & Toubro Ltd.", "sector": "Capital Goods"},
    {"symbol": "AXISBANK", "name": "Axis Bank Ltd.", "sector": "Financial Services"},
    {"symbol": "BAJFINANCE", "name": "Bajaj Finance Ltd.", "sector": "Financial Services"},
    {"symbol": "MARUTI", "name": "Maruti Suzuki India Ltd.", "sector": "Automobile and Auto Components"},
    {"symbol": "TATAMOTORS", "name": "Tata Motors Ltd.", "sector": "Automobile and Auto Components"},
    {"symbol": "SUNPHARMA", "name": "Sun Pharmaceutical Industries Ltd.", "sector": "Healthcare"},
    {"symbol": "TITAN", "name": "Titan Company Ltd.", "sector": "Consumer Services"},
    {"symbol": "ASIANPAINT", "name": "Asian Paints Ltd.", "sector": "Consumer Services"},
    {"symbol": "HCLTECH", "name": "HCL Technologies Ltd.", "sector": "Information Technology"},
    {"symbol": "WIPRO", "name": "Wipro Ltd.", "sector": "Information Technology"},
    {"symbol": "ULTRACEMCO", "name": "UltraTech Cement Ltd.", "sector": "Construction Materials"},
    {"symbol": "NTPC", "name": "NTPC Ltd.", "sector": "Energy"},
    {"symbol": "POWERGRID", "name": "Power Grid Corporation of India Ltd.", "sector": "Energy"},
    {"symbol": "TATASTEEL", "name": "Tata Steel Ltd.", "sector": "Metals & Mining"},
    {"symbol": "JSWSTEEL", "name": "JSW Steel Ltd.", "sector": "Metals & Mining"},
    {"symbol": "M&M", "name": "Mahindra & Mahindra Ltd.", "sector": "Automobile and Auto Components"},
    {"symbol": "NESTLEIND", "name": "Nestle India Ltd.", "sector": "Fast Moving Consumer Goods"},
    {"symbol": "TECHM", "name": "Tech Mahindra Ltd.", "sector": "Information Technology"},
    {"symbol": "ONGC", "name": "Oil and Natural Gas Corporation Ltd.", "sector": "Energy"},
    {"symbol": "COALINDIA", "name": "Coal India Ltd.", "sector": "Metals & Mining"},
    {"symbol": "HINDALCO", "name": "Hindalco Industries Ltd.", "sector": "Metals & Mining"},
    {"symbol": "BAJAJFINSV", "name": "Bajaj Finserv Ltd.", "sector": "Financial Services"},
    {"symbol": "DRREDDY", "name": "Dr. Reddy's Laboratories Ltd.", "sector": "Healthcare"},
    {"symbol": "CIPLA", "name": "Cipla Ltd.", "sector": "Healthcare"},
    {"symbol": "ADANIENT", "name": "Adani Enterprises Ltd.", "sector": "Metals & Mining"},
    {"symbol": "ADANIPORTS", "name": "Adani Ports and Special Economic Zone Ltd.", "sector": "Capital Goods"},
    {"symbol": "DIVISLAB", "name": "Divi's Laboratories Ltd.", "sector": "Healthcare"},
    {"symbol": "APOLLOHOSP", "name": "Apollo Hospitals Enterprise Ltd.", "sector": "Healthcare"},
    {"symbol": "EICHERMOT", "name": "Eicher Motors Ltd.", "sector": "Automobile and Auto Components"},
    {"symbol": "HEROMOTOCO", "name": "Hero MotoCorp Ltd.", "sector": "Automobile and Auto Components"},
    {"symbol": "BRITANNIA", "name": "Britannia Industries Ltd.", "sector": "Fast Moving Consumer Goods"},
    {"symbol": "TATACONSUM", "name": "Tata Consumer Products Ltd.", "sector": "Fast Moving Consumer Goods"},
    {"symbol": "TRENT", "name": "Trent Ltd.", "sector": "Consumer Services"},
    {"symbol": "ZOMATO", "name": "Zomato Ltd.", "sector": "Consumer Services"},
    {"symbol": "DMART", "name": "Avenue Supermarts Ltd.", "sector": "Consumer Services"},
    {"symbol": "INDIGO", "name": "InterGlobe Aviation Ltd.", "sector": "Consumer Services"},
    {"symbol": "HAL", "name": "Hindustan Aeronautics Ltd.", "sector": "Capital Goods"},
    {"symbol": "BEL", "name": "Bharat Electronics Ltd.", "sector": "Capital Goods"},
    {"symbol": "SIEMENS", "name": "Siemens Ltd.", "sector": "Capital Goods"},
    {"symbol": "IRCTC", "name": "Indian Railway Catering & Tourism Corp Ltd.", "sector": "Consumer Services"},
]

SYMBOL_LOOKUP = {item["symbol"]: item for item in POPULAR_STOCKS}


def get_peers_for_symbol(symbol: str, yf_sector: str = "") -> tuple[str, list[str]]:
    """Return (sector_name, peer_symbols) for a given NSE symbol."""
    sym = symbol.upper()
    if sym in SYMBOL_LOOKUP:
        sector = SYMBOL_LOOKUP[sym]["sector"]
        peers = [s for s in SECTOR_PEERS.get(sector, []) if s != sym]
        return sector, peers[:6]

    mapped_sector = YF_SECTOR_ALIAS.get(yf_sector, yf_sector)
    if mapped_sector in SECTOR_PEERS:
        peers = [s for s in SECTOR_PEERS[mapped_sector] if s != sym]
        return mapped_sector, peers[:6]

    # Default to Nifty bellwethers if sector unknown
    default_peers = [s for s in ["RELIANCE", "TCS", "HDFCBANK", "INFY", "ICICIBANK", "ITC"] if s != sym]
    return yf_sector or "Nifty 50", default_peers[:5]


INDEX_META = {
    "^NSEI": {
        "name": "NIFTY 50",
        "exchange": "NSE",
        "description": "Benchmark Indian equity index representing the weighted average of 50 of the largest Indian companies listed on the National Stock Exchange.",
        "constituents": [
            "RELIANCE", "HDFCBANK", "TCS", "BHARTIARTL", "ICICIBANK",
            "INFY", "SBIN", "ITC", "LT", "HINDUNILVR",
            "AXISBANK", "KOTAKBANK", "MARUTI", "SUNPHARMA", "TITAN",
            "TATAMOTORS", "NTPC", "BAJFINANCE", "ULTRACEMCO", "WIPRO",
        ],
    },
    "^BSESN": {
        "name": "BSE SENSEX",
        "exchange": "BSE",
        "description": "Free-float market-weighted stock market index of 30 well-established and financially sound companies listed on the Bombay Stock Exchange.",
        "constituents": [
            "RELIANCE", "HDFCBANK", "TCS", "ICICIBANK", "BHARTIARTL",
            "INFY", "SBIN", "ITC", "LT", "HINDUNILVR",
            "AXISBANK", "KOTAKBANK", "BAJFINANCE", "MARUTI", "SUNPHARMA",
            "TITAN", "TATAMOTORS", "NTPC", "POWERGRID", "TATASTEEL",
        ],
    },
    "^NSEBANK": {
        "name": "NIFTY BANK",
        "exchange": "NSE",
        "description": "Index comprising the most liquid and large-capitalized Indian banking stocks traded on the National Stock Exchange.",
        "constituents": [
            "HDFCBANK", "ICICIBANK", "SBIN", "KOTAKBANK", "AXISBANK",
            "INDUSINDBK", "BANKBARODA", "PNB", "FEDERALBNK", "IDFCFIRSTB",
        ],
    },
    "^INDIAVIX": {
        "name": "INDIA VIX",
        "exchange": "NSE",
        "description": "Volatility index based on NIFTY 50 Index Option prices, measuring expected market volatility over the next 30 calendar days.",
        "constituents": [
            "RELIANCE", "HDFCBANK", "ICICIBANK", "INFY", "TCS", "SBIN",
        ],
    },
}

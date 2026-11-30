document.addEventListener('DOMContentLoaded', () => {
    const API_BASE = window.location.origin;
    const PORTFOLIO_KEY = 'stockxpert_portfolio_v2';
    const WATCHLIST_KEY = 'stockxpert_watchlist_v2';
    const ALERTS_KEY = 'stockxpert_alerts_v1';
    const DRAWINGS_KEY = 'stockxpert_drawings_v1';
    const THEME_KEY = 'stockxpert_theme';

    const state = {
        currentTicker: 'RELIANCE',
        activeRange: '1y',
        compareTicker: null,
        compareHistory: [],
        startDate: '',
        endDate: '',
        chartType: 'Candlestick',
        symbols: [],
        history: [],
        info: {},
        portfolio: {}, // { SYMBOL: { qty, buyPrice } }
        watchlist: [], // [ SYMBOL ]
        alerts: [],    // [ { id, symbol, cond, target, triggered } ]
        drawings: JSON.parse(localStorage.getItem(DRAWINGS_KEY) || '{}'), // { SYMBOL: { hlines: [], trendlines: [] } }
        drawTool: 'pointer',
        trendStart: null,
        livePolling: true,
        theme: localStorage.getItem(THEME_KEY) || 'cream',
        highlightedIndex: -1,
        expandedChartType: null,
    };

    const charts = {
        main: null,
        mainSeries: null,
        rsi: null,
        macd: null,
        expanded: null,
    };

    let tickSocket = null;

    const el = {
        indicesRow: document.getElementById('indices-row'),
        searchInput: document.getElementById('stock-search-input'),
        searchDropdown: document.getElementById('search-dropdown'),
        themeToggleBtn: document.getElementById('theme-toggle-btn'),
        themeIcon: document.getElementById('theme-icon'),
        themeLabel: document.getElementById('theme-label'),
        marketStatusBadge: document.getElementById('market-status-badge'),
        clockDate: document.getElementById('clock-date'),
        clockTime: document.getElementById('clock-time'),
        drawDropdownWrap: document.getElementById('draw-dropdown-wrap'),
        drawDropdownBtn: document.getElementById('draw-dropdown-btn'),
        drawMenu: document.getElementById('draw-menu'),
        activeDrawLabel: document.getElementById('active-draw-label'),
        activeDrawingsBar: document.getElementById('active-drawings-bar'),
        heroSymbol: document.getElementById('hero-symbol'),
        heroSector: document.getElementById('hero-sector'),
        heroCompanyName: document.getElementById('hero-company-name'),
        heroPrice: document.getElementById('hero-price'),
        heroChange: document.getElementById('hero-change'),
        starStockBtn: document.getElementById('star-stock-btn'),
        quickAlertBtn: document.getElementById('quick-alert-btn'),
        quickBuyBtn: document.getElementById('quick-buy-btn'),
        compareNiftyBtn: document.getElementById('compare-nifty-btn'),
        compareForm: document.getElementById('compare-form'),
        compareInput: document.getElementById('compare-input'),
        compareClearBtn: document.getElementById('compare-clear-btn'),
        compareActiveLabel: document.getElementById('compare-active-label'),
        quarterlyChartDiv: document.getElementById('quarterly-chart'),
        alertsCount: document.getElementById('alerts-count'),
        addAlertForm: document.getElementById('add-alert-form'),
        alertSymbolInput: document.getElementById('alert-symbol-input'),
        alertCondSelect: document.getElementById('alert-cond-select'),
        alertPriceInput: document.getElementById('alert-price-input'),
        alertsList: document.getElementById('alerts-list'),
        chartExpandModal: document.getElementById('chart-expand-modal'),
        expandModalTitle: document.getElementById('expand-modal-title'),
        expandedChartContainer: document.getElementById('expanded-chart-container'),
        closeExpandModalBtn: document.getElementById('close-expand-modal-btn'),
        rangeButtons: document.getElementById('range-buttons'),
        startDateInput: document.getElementById('start-date'),
        endDateInput: document.getElementById('end-date'),
        chartTypeSelect: document.getElementById('chart-type'),
        toggleSma20: document.getElementById('toggle-sma20'),
        toggleSma50: document.getElementById('toggle-sma50'),
        toggleBb: document.getElementById('toggle-bb'),
        ohlcO: document.getElementById('ohlc-o'),
        ohlcH: document.getElementById('ohlc-h'),
        ohlcL: document.getElementById('ohlc-l'),
        ohlcC: document.getElementById('ohlc-c'),
        ohlcV: document.getElementById('ohlc-v'),
        loadingIndicator: document.getElementById('loading-indicator'),
        loadingTickerSymbol: document.getElementById('loading-ticker-symbol'),
        messageBox: document.getElementById('message-box'),
        mainChartDiv: document.getElementById('main-chart'),
        rsiChartDiv: document.getElementById('rsi-chart'),
        macdChartDiv: document.getElementById('macd-chart'),
        portfolioList: document.getElementById('portfolio-list'),
        portfolioTotalValue: document.getElementById('portfolio-total-value'),
        portfolioInvestedValue: document.getElementById('portfolio-invested-value'),
        portfolioTotalPnl: document.getElementById('portfolio-total-pnl'),
        allocationBar: document.getElementById('allocation-bar'),
        openAddHoldingBtn: document.getElementById('open-add-holding-btn'),
        exportPortfolioBtn: document.getElementById('export-portfolio-btn'),
        importPortfolioInput: document.getElementById('import-portfolio-input'),
        watchlistItems: document.getElementById('watchlist-items'),
        watchlistCount: document.getElementById('watchlist-count'),
        similarStocksTitle: document.getElementById('similar-stocks-title'),
        similarStocksList: document.getElementById('similar-stocks-list'),
        newsContainer: document.getElementById('news-container'),
        holdingModal: document.getElementById('holding-modal'),
        closeModalBtn: document.getElementById('close-modal-btn'),
        cancelModalBtn: document.getElementById('cancel-modal-btn'),
        addHoldingForm: document.getElementById('add-holding-form'),
        holdingSymbolInput: document.getElementById('holding-symbol'),
        holdingQtyInput: document.getElementById('holding-qty'),
        holdingBuyPriceInput: document.getElementById('holding-buy-price'),
    };

    // -------------------------------------------------------------------------
    // Helpers & Formatting
    // -------------------------------------------------------------------------
    const formatDate = (date) => {
        const d = new Date(date);
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${d.getFullYear()}-${m}-${day}`;
    };

    const formatINR = (num) => {
        if (num === null || num === undefined || Number.isNaN(num)) return '--';
        return `₹${Number(num).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    };

    const formatCompactCurrency = (num) => {
        if (num === null || num === undefined) return '--';
        if (num >= 1e12) return `₹${(num / 1e12).toFixed(2)}T`;
        if (num >= 1e9) return `₹${(num / 1e9).toFixed(2)}B`;
        if (num >= 1e7) return `₹${(num / 1e7).toFixed(2)} Cr`;
        if (num >= 1e5) return `₹${(num / 1e5).toFixed(2)} L`;
        return formatINR(num);
    };

    const formatVolume = (num) => {
        if (num === null || num === undefined) return '--';
        if (num >= 1e7) return `${(num / 1e7).toFixed(2)} Cr`;
        if (num >= 1e5) return `${(num / 1e5).toFixed(2)} L`;
        if (num >= 1e3) return `${(num / 1e3).toFixed(1)}K`;
        return Number(num).toLocaleString('en-IN');
    };

    const showMessage = (msg, type = 'error') => {
        el.messageBox.textContent = msg;
        el.messageBox.className = `alert-banner ${type}`;
        el.messageBox.hidden = false;
        setTimeout(() => { el.messageBox.hidden = true; }, 4500);
    };

    // -------------------------------------------------------------------------
    // Theme Management (Warm Cream vs Non-Blue Charcoal)
    // -------------------------------------------------------------------------
    const applyTheme = (theme) => {
        state.theme = theme;
        document.documentElement.setAttribute('data-theme', theme);
        localStorage.setItem(THEME_KEY, theme);
        if (theme === 'charcoal') {
            el.themeIcon.textContent = '☀';
            el.themeLabel.textContent = 'Cream';
        } else {
            el.themeIcon.textContent = '☾';
            el.themeLabel.textContent = 'Charcoal';
        }
        if (state.history.length > 0) {
            renderAllCharts();
        }
    };

    const getChartPalette = () => {
        const isDark = state.theme === 'charcoal';
        return {
            bg: isDark ? '#1b1b19' : '#ffffff',
            text: isDark ? '#a8a298' : '#5c564e',
            grid: isDark ? '#2a2925' : '#efeae0',
            border: isDark ? '#3a3832' : '#e2ddd2',
            upColor: isDark ? '#4ade80' : '#15803d',
            downColor: isDark ? '#f87171' : '#b91c1c',
            lineColor: isDark ? '#22c55e' : '#14532d',
            areaTop: isDark ? 'rgba(34, 197, 94, 0.28)' : 'rgba(20, 83, 45, 0.22)',
            areaBottom: isDark ? 'rgba(34, 197, 94, 0.0)' : 'rgba(20, 83, 45, 0.0)',
        };
    };

    // -------------------------------------------------------------------------
    // Market Indices Bar
    // -------------------------------------------------------------------------
    const loadMarketIndices = async () => {
        try {
            const resp = await fetch(`${API_BASE}/api/market-indices`);
            if (!resp.ok) return;
            const data = await resp.json();
            el.indicesRow.innerHTML = '';
            (data.indices || []).forEach((idx) => {
                const isUp = (idx.changePct ?? 0) >= 0;
                const sign = isUp ? '+' : '';
                const pill = document.createElement('a');
                pill.className = 'index-pill';
                pill.href = `/index-detail.html?symbol=${encodeURIComponent(idx.symbol)}`;
                pill.target = '_blank';
                pill.rel = 'noopener noreferrer';
                pill.title = `Open ${idx.label} & Constituent Stocks`;
                pill.innerHTML = `
                    <span class="index-name">${idx.label}</span>
                    <span class="index-val mono">${idx.price !== null ? idx.price.toLocaleString('en-IN', { minimumFractionDigits: 2 }) : '--'}</span>
                    <span class="index-chg mono ${isUp ? 'up' : 'down'}">${idx.changePct !== null ? `${sign}${idx.changePct.toFixed(2)}%` : '--'}</span>
                `;
                el.indicesRow.appendChild(pill);
            });
        } catch (err) {
            console.error('Indices load error:', err);
        }
    };

    // -------------------------------------------------------------------------
    // Searchable Stock Combobox
    // -------------------------------------------------------------------------
    const loadSymbols = async () => {
        try {
            const resp = await fetch(`${API_BASE}/api/symbols`);
            if (!resp.ok) throw new Error('Could not load symbols');
            const data = await resp.json();
            state.symbols = data.symbols || [];
        } catch (err) {
            console.error(err);
            state.symbols = [
                { symbol: 'RELIANCE', name: 'Reliance Industries Ltd.', sector: 'Energy' },
                { symbol: 'TCS', name: 'Tata Consultancy Services Ltd.', sector: 'Information Technology' },
                { symbol: 'HDFCBANK', name: 'HDFC Bank Ltd.', sector: 'Financial Services' },
                { symbol: 'INFY', name: 'Infosys Ltd.', sector: 'Information Technology' },
            ];
        }
        el.searchInput.value = state.currentTicker;
    };

    let searchDebounceTimer = null;

    const renderSearchOptions = (matches) => {
        state.highlightedIndex = -1;
        if (matches.length === 0) {
            el.searchDropdown.innerHTML = '<div class="empty-state">No matching stocks — press Enter to load ticker directly</div>';
            el.searchDropdown.hidden = false;
            return;
        }
        el.searchDropdown.innerHTML = matches
            .map(
                (item, i) => `
                <div class="search-option" data-symbol="${item.symbol}" data-index="${i}">
                    <div class="search-opt-left">
                        <span class="search-opt-symbol mono">${item.symbol}</span>
                        <span class="search-opt-name">${item.name || item.symbol}</span>
                    </div>
                    <span class="search-opt-sector">${item.sector || 'NSE'}</span>
                </div>`
            )
            .join('');
        el.searchDropdown.hidden = false;
    };

    const renderSearchDropdown = (query) => {
        const q = query.trim().toLowerCase();
        const localMatches = q
            ? state.symbols.filter(
                (s) =>
                    s.symbol.toLowerCase().includes(q) ||
                    (s.name && s.name.toLowerCase().includes(q))
            ).slice(0, 14)
            : state.symbols.slice(0, 14);

        renderSearchOptions(localMatches);

        // If query >= 2 chars and local matches are sparse, also search Yahoo Finance India live
        clearTimeout(searchDebounceTimer);
        if (q.length >= 2 && localMatches.length < 5) {
            searchDebounceTimer = setTimeout(async () => {
                try {
                    const resp = await fetch(`${API_BASE}/api/search?q=${encodeURIComponent(q)}`);
                    if (!resp.ok) return;
                    const data = await resp.json();
                    const seen = new Set(localMatches.map((m) => m.symbol));
                    const merged = [...localMatches];
                    (data.results || []).forEach((r) => {
                        if (!seen.has(r.symbol)) {
                            seen.add(r.symbol);
                            merged.push(r);
                        }
                    });
                    if (el.searchInput.value.trim().toLowerCase() === q) {
                        renderSearchOptions(merged.slice(0, 14));
                    }
                } catch {
                    // ignore live search errors
                }
            }, 220);
        }
    };

    const selectTicker = (symbol) => {
        const clean = symbol.trim().toUpperCase();
        if (!clean) return;
        state.currentTicker = clean;
        el.searchInput.value = clean;
        el.searchDropdown.hidden = true;
        updateStarButton();
        updateQuickBuyButton();
        fetchStockBundle();
        connectTickStream(clean);
    };

    // -------------------------------------------------------------------------
    // Stock Data Fetching & Rendering
    // -------------------------------------------------------------------------
    const setActiveRange = (range, btnEl = null) => {
        state.activeRange = range;
        document.querySelectorAll('#range-buttons .pill-btn').forEach((b) => b.classList.remove('active'));
        const targetBtn = btnEl || document.querySelector(`#range-buttons .pill-btn[data-range="${range}"]`);
        if (targetBtn) targetBtn.classList.add('active');

        const end = new Date();
        const start = new Date();
        switch (range) {
            case '1d': start.setDate(end.getDate()); break;
            case '5d': start.setDate(end.getDate() - 5); break;
            case '15d': start.setDate(end.getDate() - 15); break;
            case '1m': start.setMonth(end.getMonth() - 1); break;
            case '3m': start.setMonth(end.getMonth() - 3); break;
            case '6m': start.setMonth(end.getMonth() - 6); break;
            case '1y': start.setFullYear(end.getFullYear() - 1); break;
            case '3y': start.setFullYear(end.getFullYear() - 3); break;
            case '5y': start.setFullYear(end.getFullYear() - 5); break;
            case 'max': start.setFullYear(2005, 0, 1); break;
            default: start.setFullYear(end.getFullYear() - 1);
        }

        state.startDate = formatDate(start);
        state.endDate = formatDate(end);
        el.startDateInput.value = state.startDate;
        el.endDateInput.value = state.endDate;
    };

    const fetchStockBundle = async () => {
        if (!state.startDate) setActiveRange('1y');

        el.loadingTickerSymbol.textContent = state.currentTicker;
        el.loadingIndicator.hidden = false;

        try {
            const rParam = state.activeRange && state.activeRange !== 'custom' ? `&range_str=${encodeURIComponent(state.activeRange)}` : '';
            const url = `${API_BASE}/api/stock-data/${state.currentTicker}?start_date=${state.startDate}&end_date=${state.endDate}${rParam}`;
            const resp = await fetch(url);
            if (!resp.ok) {
                const err = await resp.json().catch(() => ({}));
                throw new Error(err.detail || `Failed to load ${state.currentTicker}`);
            }

            const data = await resp.json();
            state.history = data.history || [];
            state.info = data.info || {};

            if (state.compareTicker) {
                await fetchCompareData(state.compareTicker, false);
            }

            renderHeroHeader();
            renderAllCharts();
            renderCompanyFundamentals();
            checkPriceAlerts(state.currentTicker, state.info.currentPrice ?? state.history[state.history.length - 1]?.Close);

            // Parallel non-blocking secondary fetches
            fetchSimilarStocks();
            fetchNews();
            fetchQuarterlyFinancials();
        } catch (err) {
            showMessage(err.message, 'error');
        } finally {
            el.loadingIndicator.hidden = true;
        }
    };

    const renderHeroHeader = () => {
        const info = state.info;
        const hist = state.history;
        const lastBar = hist[hist.length - 1] || {};
        const prevBar = hist[hist.length - 2] || lastBar;

        const price = info.currentPrice ?? lastBar.Close;
        const prevClose = info.previousClose ?? prevBar.Close ?? price;
        const diff = price != null && prevClose != null ? price - prevClose : 0;
        const diffPct = prevClose ? (diff / prevClose) * 100 : 0;
        const isUp = diff >= 0;

        el.heroSymbol.textContent = info.symbol || state.currentTicker;
        el.heroSector.textContent = info.sector || 'NSE Equity';
        el.heroCompanyName.textContent = info.shortName || state.currentTicker;
        el.heroPrice.textContent = formatINR(price);
        el.heroChange.textContent = `${isUp ? '+' : ''}${diff.toFixed(2)} (${isUp ? '+' : ''}${diffPct.toFixed(2)}%)`;
        el.heroChange.className = `hero-change mono ${isUp ? 'up' : 'down'}`;

        if (lastBar.Open != null) {
            updateOhlcvReadout(lastBar);
        }
    };

    const updateOhlcvReadout = (bar) => {
        el.ohlcO.textContent = bar.Open != null ? Number(bar.Open).toFixed(2) : '--';
        el.ohlcH.textContent = bar.High != null ? Number(bar.High).toFixed(2) : '--';
        el.ohlcL.textContent = bar.Low != null ? Number(bar.Low).toFixed(2) : '--';
        el.ohlcC.textContent = bar.Close != null ? Number(bar.Close).toFixed(2) : '--';
        el.ohlcV.textContent = bar.Volume != null ? formatVolume(bar.Volume) : '--';
    };

    // -------------------------------------------------------------------------
    // TradingView Lightweight Charts Rendering
    // -------------------------------------------------------------------------
    const destroyCharts = () => {
        Object.keys(charts).forEach((key) => {
            if (charts[key]) {
                charts[key].remove();
                charts[key] = null;
            }
        });
    };

    const createChartOptions = (container, height, allowWheel = false) => {
        const pal = getChartPalette();
        return {
            width: container.clientWidth,
            height,
            layout: {
                background: { type: 'solid', color: pal.bg },
                textColor: pal.text,
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 11,
            },
            grid: {
                vertLines: { color: pal.grid },
                horzLines: { color: pal.grid },
            },
            rightPriceScale: {
                borderColor: pal.border,
            },
            timeScale: {
                borderColor: pal.border,
                timeVisible: true,
            },
            crosshair: {
                mode: LightweightCharts.CrosshairMode.Normal,
            },
            handleScroll: {
                mouseWheel: allowWheel,
                pressedMouseMove: true,
                horzTouchDrag: true,
                vertTouchDrag: false,
            },
            handleScale: {
                mouseWheel: allowWheel,
                pinch: true,
                axisPressedMouseMove: true,
            },
        };
    };

    const buildMainChart = (container, height, allowWheel = false) => {
        const pal = getChartPalette();
        const hist = state.history;
        const t = (d) => d.Time ?? d.Date;
        const byDate = new Map(hist.map((d) => [t(d), d]));
        const chart = LightweightCharts.createChart(container, createChartOptions(container, height, allowWheel));

        // If Compare Mode is active, plot normalized % return curves
        if (state.compareTicker && state.compareHistory.length > 0) {
            const baseMain = hist.find((d) => d.Close != null)?.Close || 1;
            const mainPctSeries = chart.addLineSeries({
                color: pal.lineColor,
                lineWidth: 2.5,
                title: state.currentTicker,
                priceFormat: { type: 'custom', formatter: (v) => `${v >= 0 ? '+' : ''}${v.toFixed(2)}%` },
            });
            mainPctSeries.setData(
                hist.filter((d) => d.Close != null).map((d) => ({
                    time: t(d),
                    value: ((d.Close - baseMain) / baseMain) * 100,
                }))
            );

            const baseCmp = state.compareHistory.find((d) => d.Close != null)?.Close || 1;
            const cmpLabel = state.compareTicker === '^NSEI' ? 'NIFTY 50' : state.compareTicker;
            const cmpSeries = chart.addLineSeries({
                color: '#d97706',
                lineWidth: 2,
                title: cmpLabel,
                priceFormat: { type: 'custom', formatter: (v) => `${v >= 0 ? '+' : ''}${v.toFixed(2)}%` },
            });
            cmpSeries.setData(
                state.compareHistory.filter((d) => d.Close != null).map((d) => ({
                    time: t(d),
                    value: ((d.Close - baseCmp) / baseCmp) * 100,
                }))
            );
            chart.timeScale().fitContent();
            return chart;
        }

        let primarySeries;
        if (state.chartType === 'Candlestick') {
            primarySeries = chart.addCandlestickSeries({
                upColor: pal.upColor,
                downColor: pal.downColor,
                borderVisible: false,
                wickUpColor: pal.upColor,
                wickDownColor: pal.downColor,
            });
            primarySeries.setData(
                hist.filter((d) => d.Open != null && d.Close != null).map((d) => ({
                    time: t(d), open: d.Open, high: d.High, low: d.Low, close: d.Close,
                }))
            );
        } else if (state.chartType === 'Line') {
            primarySeries = chart.addLineSeries({ color: pal.lineColor, lineWidth: 2 });
            primarySeries.setData(hist.filter((d) => d.Close != null).map((d) => ({ time: t(d), value: d.Close })));
        } else {
            primarySeries = chart.addAreaSeries({
                lineColor: pal.lineColor, topColor: pal.areaTop, bottomColor: pal.areaBottom, lineWidth: 2,
            });
            primarySeries.setData(hist.filter((d) => d.Close != null).map((d) => ({ time: t(d), value: d.Close })));
        }

        if (!allowWheel) {
            charts.mainSeries = primarySeries;
        }

        // Render all saved professional drawings for current symbol
        const getSymDrawings = () => {
            const raw = state.drawings[state.currentTicker];
            if (Array.isArray(raw)) return raw;
            // Migrate old { hlines, trendlines } format if present
            if (raw && typeof raw === 'object') {
                const migrated = [];
                (raw.hlines || []).forEach((p, idx) =>
                    migrated.push({ id: `h_${idx}`, type: 'hline', price: p, color: '#b45309', label: 'S/R' })
                );
                (raw.trendlines || []).forEach((tl, idx) => {
                    if (tl.length === 2) {
                        migrated.push({ id: `t_${idx}`, type: 'trendline', p1: tl[0], p2: tl[1], color: '#0f766e', label: 'Trend' });
                    }
                });
                state.drawings[state.currentTicker] = migrated;
                localStorage.setItem(DRAWINGS_KEY, JSON.stringify(state.drawings));
                return migrated;
            }
            return [];
        };

        const symDrawings = getSymDrawings();
        const vlineMarkers = [];

        symDrawings.forEach((d) => {
            const col = d.color || '#b45309';
            if (d.type === 'hline') {
                primarySeries.createPriceLine({
                    price: d.price,
                    color: col,
                    lineWidth: 1.5,
                    lineStyle: 0,
                    axisLabelVisible: true,
                    title: d.label || 'S/R',
                });
            } else if (d.type === 'vline') {
                vlineMarkers.push({
                    time: d.time,
                    position: 'aboveBar',
                    color: col,
                    shape: 'arrowDown',
                    text: d.label || 'Marker',
                });
            } else if (d.type === 'trendline' && d.p1 && d.p2) {
                const sorted = [d.p1, d.p2].sort((a, b) => (a.time > b.time ? 1 : -1));
                if (sorted[0].time !== sorted[1].time) {
                    const s = chart.addLineSeries({ color: col, lineWidth: 2, lastValueVisible: false, priceLineVisible: false });
                    s.setData(sorted);
                }
            } else if (d.type === 'ray' && d.p1 && d.p2) {
                const sorted = [d.p1, d.p2].sort((a, b) => (a.time > b.time ? 1 : -1));
                const idx1 = hist.findIndex((b) => t(b) >= sorted[0].time);
                const idx2 = hist.findIndex((b) => t(b) >= sorted[1].time);
                if (idx1 >= 0 && idx2 > idx1) {
                    const slope = (sorted[1].value - sorted[0].value) / (idx2 - idx1);
                    const lastIdx = hist.length - 1;
                    const endVal = sorted[0].value + slope * (lastIdx - idx1);
                    const s = chart.addLineSeries({ color: col, lineWidth: 2, lineStyle: 2, lastValueVisible: false, priceLineVisible: false });
                    s.setData([sorted[0], { time: t(hist[lastIdx]), value: Math.round(endVal * 100) / 100 }]);
                }
            } else if (d.type === 'fib' && d.p1 && d.p2) {
                const high = Math.max(d.p1.value, d.p2.value);
                const low = Math.min(d.p1.value, d.p2.value);
                const diff = high - low;
                [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1].forEach((lvl) => {
                    const priceLvl = Math.round((high - diff * lvl) * 100) / 100;
                    primarySeries.createPriceLine({
                        price: priceLvl,
                        color: col,
                        lineWidth: lvl === 0.5 || lvl === 0.618 ? 1.5 : 1,
                        lineStyle: 2,
                        axisLabelVisible: true,
                        title: `Fib ${(lvl * 100).toFixed(1)}%`,
                    });
                });
            } else if (d.type === 'range' && d.p1 && d.p2) {
                const pct = d.p1.value ? ((d.p2.value - d.p1.value) / d.p1.value) * 100 : 0;
                const sign = pct >= 0 ? '+' : '';
                primarySeries.createPriceLine({
                    price: d.p1.value,
                    color: col,
                    lineWidth: 1.5,
                    lineStyle: 1,
                    axisLabelVisible: true,
                    title: 'Entry',
                });
                primarySeries.createPriceLine({
                    price: d.p2.value,
                    color: col,
                    lineWidth: 1.5,
                    lineStyle: 1,
                    axisLabelVisible: true,
                    title: `Target (${sign}${pct.toFixed(2)}%)`,
                });
            }
        });

        if (vlineMarkers.length > 0 && typeof primarySeries.setMarkers === 'function') {
            vlineMarkers.sort((a, b) => (a.time > b.time ? 1 : -1));
            primarySeries.setMarkers(vlineMarkers);
        }

        // Helper: Snap click coordinates reliably even on gaps/whitespace
        const getSnappedPoint = (param) => {
            if (!param.point) return null;
            const clickedPrice = primarySeries.coordinateToPrice(param.point.y);
            if (clickedPrice == null || Number.isNaN(clickedPrice)) return null;

            let snappedTime = param.time;
            if (!snappedTime && hist.length > 0) {
                const logical = chart.timeScale().coordinateToLogical(param.point.x);
                if (logical != null) {
                    const idx = Math.max(0, Math.min(hist.length - 1, Math.round(logical)));
                    snappedTime = t(hist[idx]);
                }
            }
            if (!snappedTime && hist.length > 0) snappedTime = t(hist[hist.length - 1]);
            return { time: snappedTime, value: Math.round(clickedPrice * 100) / 100 };
        };

        // Interactive Trader Drawing Click Handler
        chart.subscribeClick((param) => {
            if (state.drawTool === 'pointer') return;
            const pt = getSnappedPoint(param);
            if (!pt) return;

            const list = getSymDrawings();
            const id = `d_${Date.now()}`;

            if (state.drawTool === 'hline') {
                list.push({ id, type: 'hline', price: pt.value, color: '#b45309', label: 'S/R' });
                state.drawings[state.currentTicker] = list;
                localStorage.setItem(DRAWINGS_KEY, JSON.stringify(state.drawings));
                setTimeout(() => renderAllCharts(), 0);
                showMessage(`Marked Horizontal S/R at ${formatINR(pt.value)}`, 'success');
            } else if (state.drawTool === 'vline') {
                const barObj = byDate.get(pt.time);
                const lbl = barObj ? String(barObj.Date).slice(5) : String(pt.time).slice(0, 10);
                list.push({ id, type: 'vline', time: pt.time, color: '#6366f1', label: lbl });
                state.drawings[state.currentTicker] = list;
                localStorage.setItem(DRAWINGS_KEY, JSON.stringify(state.drawings));
                setTimeout(() => renderAllCharts(), 0);
                showMessage(`Marked Vertical Date (${lbl})`, 'success');
            } else if (['trendline', 'ray', 'fib', 'range'].includes(state.drawTool)) {
                if (!state.trendStart) {
                    state.trendStart = pt;
                    showMessage(`Point 1 set (₹${pt.value}) — click Point 2 on chart.`, 'success');
                } else {
                    const p1 = state.trendStart;
                    const p2 = pt;
                    state.trendStart = null;
                    const defaultColors = { trendline: '#0f766e', ray: '#0284c7', fib: '#7c3aed', range: '#15803d' };
                    const defaultLabels = { trendline: 'Trend', ray: 'Ray', fib: 'Fib', range: 'Target' };
                    list.push({
                        id,
                        type: state.drawTool,
                        p1,
                        p2,
                        color: defaultColors[state.drawTool],
                        label: defaultLabels[state.drawTool],
                    });
                    state.drawings[state.currentTicker] = list;
                    localStorage.setItem(DRAWINGS_KEY, JSON.stringify(state.drawings));
                    setTimeout(() => renderAllCharts(), 0);
                    showMessage(`${defaultLabels[state.drawTool]} added.`, 'success');
                }
            }
        });

        const volSeries = chart.addHistogramSeries({ priceFormat: { type: 'volume' }, priceScaleId: '' });
        volSeries.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
        volSeries.setData(
            hist.map((d) => ({
                time: t(d),
                value: d.Volume || 0,
                color: (d.Close ?? 0) >= (d.Open ?? 0) ? 'rgba(21, 128, 61, 0.25)' : 'rgba(185, 28, 28, 0.25)',
            }))
        );

        if (el.toggleSma20.checked) {
            const s20 = chart.addLineSeries({ color: '#d97706', lineWidth: 1.5, title: 'SMA20' });
            s20.setData(hist.filter((d) => d.SMA_20 != null).map((d) => ({ time: t(d), value: d.SMA_20 })));
        }
        if (el.toggleSma50.checked) {
            const s50 = chart.addLineSeries({ color: '#7c3aed', lineWidth: 1.5, title: 'SMA50' });
            s50.setData(hist.filter((d) => d.SMA_50 != null).map((d) => ({ time: t(d), value: d.SMA_50 })));
        }
        if (el.toggleBb.checked) {
            const bbUp = chart.addLineSeries({ color: '#9ca3af', lineWidth: 1, lineStyle: 2 });
            const bbLow = chart.addLineSeries({ color: '#9ca3af', lineWidth: 1, lineStyle: 2 });
            bbUp.setData(hist.filter((d) => d.BB_Upper != null).map((d) => ({ time: t(d), value: d.BB_Upper })));
            bbLow.setData(hist.filter((d) => d.BB_Lower != null).map((d) => ({ time: t(d), value: d.BB_Lower })));
        }

        chart.subscribeCrosshairMove((param) => {
            if (param.time && byDate.has(param.time)) updateOhlcvReadout(byDate.get(param.time));
        });
        chart.timeScale().fitContent();
        return chart;
    };

    const buildRsiChart = (container, height, allowWheel = false) => {
        const pal = getChartPalette();
        const hist = state.history;
        const t = (d) => d.Time ?? d.Date;
        const chart = LightweightCharts.createChart(container, createChartOptions(container, height, allowWheel));
        const rsiSeries = chart.addLineSeries({ color: '#b45309', lineWidth: 2 });
        rsiSeries.setData(hist.filter((d) => d.RSI != null).map((d) => ({ time: t(d), value: d.RSI })));
        rsiSeries.createPriceLine({ price: 70, color: pal.downColor, lineWidth: 1, lineStyle: 2, axisLabelVisible: true });
        rsiSeries.createPriceLine({ price: 30, color: pal.upColor, lineWidth: 1, lineStyle: 2, axisLabelVisible: true });
        chart.timeScale().fitContent();
        return chart;
    };

    const buildMacdChart = (container, height, allowWheel = false) => {
        const pal = getChartPalette();
        const hist = state.history;
        const t = (d) => d.Time ?? d.Date;
        const chart = LightweightCharts.createChart(container, createChartOptions(container, height, allowWheel));
        const histSeries = chart.addHistogramSeries({});
        histSeries.setData(
            hist.filter((d) => d.Histogram != null).map((d) => ({
                time: t(d),
                value: d.Histogram,
                color: d.Histogram >= 0 ? 'rgba(21, 128, 61, 0.55)' : 'rgba(185, 28, 28, 0.55)',
            }))
        );
        const macdLine = chart.addLineSeries({ color: pal.lineColor, lineWidth: 1.5 });
        macdLine.setData(hist.filter((d) => d.MACD != null).map((d) => ({ time: t(d), value: d.MACD })));
        const sigLine = chart.addLineSeries({ color: '#d97706', lineWidth: 1.5 });
        sigLine.setData(hist.filter((d) => d.Signal != null).map((d) => ({ time: t(d), value: d.Signal })));
        chart.timeScale().fitContent();
        return chart;
    };

    const renderDrawingsBar = () => {
        const list = Array.isArray(state.drawings[state.currentTicker]) ? state.drawings[state.currentTicker] : [];
        if (!list.length) {
            el.activeDrawingsBar.hidden = true;
            el.activeDrawingsBar.innerHTML = '';
            return;
        }
        el.activeDrawingsBar.hidden = false;
        el.activeDrawingsBar.innerHTML =
            '<span class="subbar-label">Drawings:</span>' +
            list
                .map((d) => {
                    let desc = d.label || d.type;
                    if (d.type === 'hline') desc = `${d.label || 'S/R'} ₹${d.price}`;
                    else if (d.type === 'vline') desc = `${d.label || 'Date'} (${d.time})`;
                    else if (d.type === 'range' && d.p1 && d.p2) {
                        const pct = d.p1.value ? ((d.p2.value - d.p1.value) / d.p1.value) * 100 : 0;
                        desc = `${d.label || 'Target'} (${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%)`;
                    }
                    return `
                    <div class="drawing-chip">
                        <input type="color" class="drawing-color-input" data-draw-color="${d.id}" value="${d.color || '#b45309'}" title="Change Color">
                        <span class="mono">${desc}</span>
                        <button type="button" class="drawing-chip-btn" data-draw-edit="${d.id}" title="Edit">✎</button>
                        <button type="button" class="drawing-chip-btn" data-draw-del="${d.id}" title="Delete">✕</button>
                    </div>`;
                })
                .join('');
    };

    const renderAllCharts = () => {
        destroyCharts();
        renderDrawingsBar();
        if (!state.history.length || typeof LightweightCharts === 'undefined') return;
        charts.main = buildMainChart(el.mainChartDiv, el.mainChartDiv.clientHeight || 410, false);
        charts.rsi = buildRsiChart(el.rsiChartDiv, 190, false);
        charts.macd = buildMacdChart(el.macdChartDiv, 190, false);
        if (state.expandedChartType && !el.chartExpandModal.hidden) {
            renderExpandedChart(state.expandedChartType);
        }
    };

    const renderExpandedChart = (type) => {
        if (charts.expanded) {
            charts.expanded.remove();
            charts.expanded = null;
        }
        const h = el.expandedChartContainer.clientHeight || 460;
        if (type === 'main') {
            el.expandModalTitle.textContent = `${state.currentTicker} — Price Analysis`;
            charts.expanded = buildMainChart(el.expandedChartContainer, h, true);
        } else if (type === 'rsi') {
            el.expandModalTitle.textContent = `${state.currentTicker} — RSI (14)`;
            charts.expanded = buildRsiChart(el.expandedChartContainer, h, true);
        } else if (type === 'macd') {
            el.expandModalTitle.textContent = `${state.currentTicker} — MACD (12, 26, 9)`;
            charts.expanded = buildMacdChart(el.expandedChartContainer, h, true);
        }
    };

    const zoomChart = (chartObj, factor) => {
        if (!chartObj) return;
        const ts = chartObj.timeScale();
        const range = ts.getVisibleLogicalRange();
        if (!range) return;
        const span = range.to - range.from;
        const center = (range.from + range.to) / 2;
        const newHalf = Math.max(5, (span * factor) / 2);
        ts.setVisibleLogicalRange({ from: center - newHalf, to: center + newHalf });
    };

    // -------------------------------------------------------------------------
    // Fundamentals, Peers & News
    // -------------------------------------------------------------------------
    const renderCompanyFundamentals = () => {
        const info = state.info;
        document.getElementById('metric-marketCap').textContent = formatCompactCurrency(info.marketCap);
        document.getElementById('metric-peRatio').textContent = info.trailingPE != null ? info.trailingPE.toFixed(2) : '--';
        document.getElementById('metric-eps').textContent = info.trailingEps != null ? formatINR(info.trailingEps) : '--';
        document.getElementById('metric-divYield').textContent = info.dividendYield != null ? `${info.dividendYield.toFixed(2)}%` : '--';
        document.getElementById('metric-pb').textContent = info.priceToBook != null ? info.priceToBook.toFixed(2) : '--';
        document.getElementById('metric-roe').textContent = info.returnOnEquity != null ? `${info.returnOnEquity.toFixed(2)}%` : '--';
        document.getElementById('metric-avgVolume').textContent = formatVolume(info.averageVolume);
        document.getElementById('metric-beta').textContent = info.beta != null ? info.beta.toFixed(2) : '--';

        // 52W Range Bar
        const low52 = info.fiftyTwoWeekLow;
        const high52 = info.fiftyTwoWeekHigh;
        const lastBar = state.history[state.history.length - 1] || {};
        const lastClose = info.currentPrice ?? lastBar.Close;
        document.getElementById('range-52w-low').textContent = formatINR(low52);
        document.getElementById('range-52w-high').textContent = formatINR(high52);
        if (low52 != null && high52 != null && lastClose != null && high52 > low52) {
            const pct = Math.max(0, Math.min(100, ((lastClose - low52) / (high52 - low52)) * 100));
            document.getElementById('range-52w-fill').style.width = `${pct}%`;
            document.getElementById('range-52w-marker').style.left = `${pct}%`;
        }

        // Stock Summary & Technical Signals
        const sigTrend = document.getElementById('sig-trend');
        const sigRsi = document.getElementById('sig-rsi');
        const sigMacd = document.getElementById('sig-macd');
        const sig52w = document.getElementById('sig-52w');

        if (lastClose != null && lastBar.SMA_20 != null) {
            const above20 = lastClose >= lastBar.SMA_20;
            sigTrend.textContent = `Trend: ${above20 ? 'Above' : 'Below'} 20-DMA`;
            sigTrend.className = `signal-pill ${above20 ? 'bull' : 'bear'}`;
        } else {
            sigTrend.textContent = 'Trend: --';
            sigTrend.className = 'signal-pill';
        }

        if (lastBar.RSI != null) {
            const rsi = lastBar.RSI;
            const zone = rsi >= 70 ? 'Overbought' : rsi <= 30 ? 'Oversold' : 'Neutral';
            sigRsi.textContent = `RSI (14): ${rsi.toFixed(1)} · ${zone}`;
            sigRsi.className = `signal-pill ${rsi >= 70 ? 'bear' : rsi <= 30 ? 'bull' : ''}`;
        } else {
            sigRsi.textContent = 'RSI: --';
            sigRsi.className = 'signal-pill';
        }

        if (lastBar.MACD != null && lastBar.Signal != null) {
            const macdBull = lastBar.MACD >= lastBar.Signal;
            sigMacd.textContent = `MACD: ${macdBull ? 'Bullish' : 'Bearish'}`;
            sigMacd.className = `signal-pill ${macdBull ? 'bull' : 'bear'}`;
        } else {
            sigMacd.textContent = 'MACD: --';
            sigMacd.className = 'signal-pill';
        }

        if (high52 != null && lastClose != null && high52 > 0) {
            const distPct = ((lastClose - high52) / high52) * 100;
            sig52w.textContent = `52W High: ${distPct.toFixed(1)}%`;
            sig52w.className = `signal-pill ${distPct >= -5 ? 'bull' : ''}`;
        } else {
            sig52w.textContent = '52W High: --';
            sig52w.className = 'signal-pill';
        }

        // Analyst Consensus & Target Price
        const analyst = info.analyst || {};
        const aBadge = document.getElementById('analyst-badge');
        const aTargets = document.getElementById('analyst-targets');
        const rec = (analyst.recommendation || '').replace('_', ' ').toUpperCase();
        aBadge.textContent = rec ? `${rec}${analyst.analystCount ? ` (${analyst.analystCount})` : ''}` : 'N/A';
        aBadge.className = `consensus-badge ${rec.includes('BUY') ? 'buy' : rec.includes('SELL') ? 'sell' : ''}`;
        const upside = analyst.targetMean && lastClose ? (((analyst.targetMean - lastClose) / lastClose) * 100) : null;
        aTargets.innerHTML = `
            <span>Low: <strong>${formatINR(analyst.targetLow)}</strong></span>
            <span>Mean: <strong>${formatINR(analyst.targetMean)}</strong>${upside != null ? ` <em class="${upside >= 0 ? 'bull' : 'bear'}">(${upside >= 0 ? '+' : ''}${upside.toFixed(1)}%)</em>` : ''}</span>
            <span>High: <strong>${formatINR(analyst.targetHigh)}</strong></span>
        `;

        // Shareholding Pattern
        const sh = info.shareholding || {};
        document.getElementById('inst-count').textContent = sh.institutionsCount ? `${sh.institutionsCount} Institutions` : '--';
        const shareBar = document.getElementById('share-bar');
        const shareLeg = document.getElementById('share-legend');
        if (sh.promotersPct != null || sh.institutionsPct != null) {
            const p = sh.promotersPct || 0;
            const inst = sh.institutionsPct || 0;
            const pub = sh.publicPct || 0;
            shareBar.innerHTML = `
                <div class="share-seg-prom" style="width:${p}%" title="Promoters: ${p}%"></div>
                <div class="share-seg-inst" style="width:${inst}%" title="Institutions: ${inst}%"></div>
                <div class="share-seg-pub" style="width:${pub}%" title="Public: ${pub}%"></div>
            `;
            shareLeg.innerHTML = `
                <span>Promoters: <strong>${p.toFixed(1)}%</strong></span>
                <span>Institutions: <strong>${inst.toFixed(1)}%</strong></span>
                <span>Public: <strong>${pub.toFixed(1)}%</strong></span>
            `;
        } else {
            shareBar.innerHTML = '';
            shareLeg.innerHTML = '<span>Shareholding breakdown unavailable</span>';
        }

        // Stock Scorecard & Automated Pros / Cons
        const pros = [];
        const cons = [];
        const scorePills = [];

        if (info.returnOnEquity != null) {
            if (info.returnOnEquity >= 15) {
                pros.push(`Strong Return on Equity (ROE) of ${info.returnOnEquity.toFixed(1)}%.`);
                scorePills.push({ label: 'Profitability: Strong', cls: 'good' });
            } else if (info.returnOnEquity < 8) {
                cons.push(`Subdued Return on Equity (ROE) of ${info.returnOnEquity.toFixed(1)}%.`);
                scorePills.push({ label: 'Profitability: Weak', cls: 'warn' });
            } else {
                scorePills.push({ label: 'Profitability: Moderate', cls: '' });
            }
        }

        if (info.trailingPE != null) {
            if (info.trailingPE > 0 && info.trailingPE <= 25) {
                pros.push(`Reasonable valuation with P/E ratio at ${info.trailingPE.toFixed(1)}x.`);
                scorePills.push({ label: 'Valuation: Attractive', cls: 'good' });
            } else if (info.trailingPE > 45) {
                cons.push(`Elevated valuation multiple (P/E ${info.trailingPE.toFixed(1)}x).`);
                scorePills.push({ label: 'Valuation: Expensive', cls: 'warn' });
            } else {
                scorePills.push({ label: 'Valuation: Fair', cls: '' });
            }
        }

        if (info.debtToEquity != null) {
            if (info.debtToEquity < 50) pros.push(`Conservative leverage (Debt/Equity ${info.debtToEquity.toFixed(1)}%).`);
            else if (info.debtToEquity > 120) cons.push(`High debt load (Debt/Equity ${info.debtToEquity.toFixed(1)}%).`);
        }

        if (info.dividendYield != null && info.dividendYield >= 1.5) {
            pros.push(`Healthy dividend yield of ${info.dividendYield.toFixed(2)}%.`);
        }

        if (lastClose != null && lastBar.SMA_20 != null) {
            if (lastClose >= lastBar.SMA_20) {
                pros.push('Short-term momentum is positive (trading above 20-DMA).');
                scorePills.push({ label: 'Momentum: Bullish', cls: 'good' });
            } else {
                cons.push('Trading below its 20-day moving average.');
                scorePills.push({ label: 'Momentum: Weak', cls: 'warn' });
            }
        }

        if (lastBar.RSI != null) {
            if (lastBar.RSI >= 70) cons.push(`RSI (${lastBar.RSI.toFixed(1)}) indicates overbought territory.`);
            else if (lastBar.RSI <= 30) pros.push(`RSI (${lastBar.RSI.toFixed(1)}) indicates potential oversold bounce zone.`);
        }

        if (upside != null && upside >= 10) {
            pros.push(`Analysts project +${upside.toFixed(1)}% upside to mean target (${formatINR(analyst.targetMean)}).`);
        } else if (upside != null && upside < -5) {
            cons.push(`Trading ${Math.abs(upside).toFixed(1)}% above analyst mean target.`);
        }

        if (!pros.length) pros.push('Steady market presence with active institutional coverage.');
        if (!cons.length) cons.push('Monitor broader market volatility and quarterly earnings.');

        document.getElementById('scorecard-pills').innerHTML = scorePills
            .map((p) => `<span class="score-pill ${p.cls}">${p.label}</span>`)
            .join('');
        document.getElementById('pros-list').innerHTML = pros.map((t) => `<li>${t}</li>`).join('');
        document.getElementById('cons-list').innerHTML = cons.map((t) => `<li>${t}</li>`).join('');

        // Profile
        document.getElementById('company-name').textContent = `About ${info.shortName || state.currentTicker}`;
        document.getElementById('info-industry').textContent = info.industry || '--';
        document.getElementById('info-summary').textContent = info.longBusinessSummary || 'Company description unavailable.';
        const webEl = document.getElementById('info-website');
        if (info.website) {
            try {
                webEl.textContent = new URL(info.website).hostname.replace('www.', '');
                webEl.href = info.website;
            } catch {
                webEl.textContent = '--';
                webEl.href = '#';
            }
        } else {
            webEl.textContent = '--';
            webEl.href = '#';
        }
    };

    const fetchSimilarStocks = async () => {
        el.similarStocksList.innerHTML = '<div class="empty-state">Loading peers...</div>';
        try {
            const resp = await fetch(`${API_BASE}/api/similar-stocks/${state.currentTicker}`);
            if (!resp.ok) return;
            const data = await resp.json();
            el.similarStocksTitle.textContent = `Sector Peers (${data.sector || 'NSE'})`;

            const peers = data.similar || [];
            if (!peers.length) {
                el.similarStocksList.innerHTML = '<div class="empty-state">No sector peers found.</div>';
                return;
            }

            el.similarStocksList.innerHTML = peers
                .map((p) => {
                    const isUp = (p.changePct ?? 0) >= 0;
                    const sign = isUp ? '+' : '';
                    return `
                    <div class="peer-item" data-symbol="${p.symbol}">
                        <div class="peer-left">
                            <span class="peer-sym mono">${p.symbol}</span>
                            <span class="peer-name">${p.name || p.symbol}</span>
                        </div>
                        <div class="peer-right">
                            <span class="peer-price mono">${formatINR(p.price)}</span>
                            <span class="peer-chg mono ${isUp ? 'bull' : 'bear'}">
                                ${p.changePct !== null ? `${sign}${p.changePct.toFixed(2)}%` : '--'}
                            </span>
                        </div>
                    </div>`;
                })
                .join('');
        } catch (err) {
            console.error('Peers fetch error:', err);
        }
    };

    const fetchNews = async () => {
        el.newsContainer.innerHTML = '<div class="empty-state">Loading market news...</div>';
        try {
            const resp = await fetch(`${API_BASE}/api/news/${state.currentTicker}`);
            if (!resp.ok) return;
            const data = await resp.json();
            const items = data.news || [];
            if (!items.length) {
                el.newsContainer.innerHTML = '<div class="empty-state">No recent headlines found.</div>';
                return;
            }
            el.newsContainer.innerHTML = items
                .map(
                    (n) => `
                <article class="news-item">
                    <h3><a href="${n.link}" target="_blank" rel="noopener noreferrer">${n.title}</a></h3>
                    <div class="news-meta">
                        <span>${n.publisher || 'Market News'}</span>
                        <span>&middot;</span>
                        <span>${n.date || ''}</span>
                    </div>
                </article>`
                )
                .join('');
        } catch (err) {
            console.error('News fetch error:', err);
        }
    };

    // -------------------------------------------------------------------------
    // Compare Mode & Quarterly Financials
    // -------------------------------------------------------------------------
    const fetchCompareData = async (symbol, shouldRedraw = true) => {
        const clean = symbol.trim().toUpperCase();
        if (!clean || clean === state.currentTicker) return;
        try {
            const rParam = state.activeRange && state.activeRange !== 'custom' ? `&range_str=${encodeURIComponent(state.activeRange)}` : '';
            const url = `${API_BASE}/api/stock-data/${encodeURIComponent(clean)}?start_date=${state.startDate}&end_date=${state.endDate}${rParam}`;
            const resp = await fetch(url);
            if (!resp.ok) throw new Error(`Could not load ${clean} for comparison`);
            const data = await resp.json();
            state.compareTicker = clean;
            state.compareHistory = data.history || [];
            el.compareClearBtn.hidden = false;
            el.compareActiveLabel.textContent = clean === '^NSEI' ? 'NIFTY 50' : clean;
            el.compareNiftyBtn.classList.toggle('active', clean === '^NSEI');
            if (shouldRedraw) renderAllCharts();
        } catch (err) {
            showMessage(err.message, 'error');
        }
    };

    const clearCompareMode = () => {
        state.compareTicker = null;
        state.compareHistory = [];
        el.compareClearBtn.hidden = true;
        el.compareNiftyBtn.classList.remove('active');
        el.compareInput.value = '';
        renderAllCharts();
    };

    const fetchQuarterlyFinancials = async () => {
        el.quarterlyChartDiv.innerHTML = '<div class="empty-state">Loading quarterly financials...</div>';
        try {
            const resp = await fetch(`${API_BASE}/api/financials/${state.currentTicker}`);
            if (!resp.ok) throw new Error('Unavailable');
            const data = await resp.json();
            const quarters = data.quarterly || [];
            if (!quarters.length) {
                el.quarterlyChartDiv.innerHTML = '<div class="empty-state">Quarterly revenue &amp; profit data unavailable for this symbol.</div>';
                return;
            }
            const maxVal = Math.max(
                1,
                ...quarters.map((q) => Math.max(Math.abs(q.revenue || 0), Math.abs(q.earnings || 0)))
            );
            el.quarterlyChartDiv.innerHTML = quarters
                .map((q) => {
                    const revH = Math.max(4, Math.round(((q.revenue || 0) / maxVal) * 100));
                    const profH = Math.max(4, Math.round((Math.max(0, q.earnings || 0) / maxVal) * 100));
                    return `
                    <div class="q-col">
                        <div class="q-bars">
                            <div class="q-bar-group">
                                <span class="q-bar-val mono">${formatCompactCurrency(q.revenue)}</span>
                                <div class="q-bar rev" style="height:${revH}%"></div>
                            </div>
                            <div class="q-bar-group">
                                <span class="q-bar-val mono">${formatCompactCurrency(q.earnings)}</span>
                                <div class="q-bar prof" style="height:${profH}%"></div>
                            </div>
                        </div>
                        <div class="q-meta">
                            <span class="q-date mono">${q.date}</span>
                            <span class="q-margin mono">${q.profitMargin != null ? `NPM ${q.profitMargin}%` : ''}</span>
                        </div>
                    </div>`;
                })
                .join('');
        } catch {
            el.quarterlyChartDiv.innerHTML = '<div class="empty-state">Quarterly financials unavailable.</div>';
        }
    };

    // -------------------------------------------------------------------------
    // Price Alerts
    // -------------------------------------------------------------------------
    const loadAlerts = () => {
        const saved = localStorage.getItem(ALERTS_KEY);
        if (saved) state.alerts = JSON.parse(saved);
        renderAlerts();
    };

    const saveAlerts = () => {
        localStorage.setItem(ALERTS_KEY, JSON.stringify(state.alerts));
        el.alertsCount.textContent = state.alerts.length;
    };

    const renderAlerts = () => {
        el.alertsCount.textContent = state.alerts.length;
        if (!state.alerts.length) {
            el.alertsList.innerHTML = '<div class="empty-state">No active price alerts.</div>';
            return;
        }
        el.alertsList.innerHTML = state.alerts
            .map(
                (a) => `
            <div class="holding-item" data-symbol="${a.symbol}">
                <div class="holding-top">
                    <span class="holding-sym mono">${a.symbol}</span>
                    ${a.triggered ? '<span class="alert-badge-triggered">TRIGGERED</span>' : `<span class="mono">${a.cond === 'above' ? '≥' : '≤'} ${formatINR(a.target)}</span>`}
                </div>
                <div class="holding-bottom">
                    <span>Target ${a.cond === 'above' ? 'Above' : 'Below'} ${formatINR(a.target)}</span>
                    <button class="holding-remove" data-remove-alert="${a.id}" title="Delete Alert">✕</button>
                </div>
            </div>`
            )
            .join('');
    };

    const checkPriceAlerts = (symbol, price) => {
        if (price == null || !state.alerts.length) return;
        let changed = false;
        state.alerts.forEach((a) => {
            if (a.symbol === symbol && !a.triggered) {
                const hit = (a.cond === 'above' && price >= a.target) || (a.cond === 'below' && price <= a.target);
                if (hit) {
                    a.triggered = true;
                    changed = true;
                    showMessage(`🔔 Price Alert Triggered: ${symbol} is ${formatINR(price)} (${a.cond} ${formatINR(a.target)})`, 'success');
                }
            }
        });
        if (changed) {
            saveAlerts();
            renderAlerts();
        }
    };

    // -------------------------------------------------------------------------
    // Portfolio & Watchlist (With Legacy Migration)
    // -------------------------------------------------------------------------
    const loadPortfolioAndWatchlist = () => {
        const saved = localStorage.getItem(PORTFOLIO_KEY);
        if (saved) {
            state.portfolio = JSON.parse(saved);
        } else {
            // Migrate legacy lowercase/uppercase keys if present
            const legacy = localStorage.getItem('StockXpertPortfolio') || localStorage.getItem('stockxpertPortfolio');
            if (legacy) {
                const parsed = JSON.parse(legacy);
                Object.entries(parsed).forEach(([sym, qty]) => {
                    if (typeof qty === 'number') {
                        state.portfolio[sym] = { qty, buyPrice: 0 };
                    }
                });
                savePortfolio();
            }
        }

        const savedWatch = localStorage.getItem(WATCHLIST_KEY);
        if (savedWatch) {
            state.watchlist = JSON.parse(savedWatch);
        }
        renderWatchlist();
        updateStarButton();
        updateQuickBuyButton();
        refreshPortfolioUI();
    };

    const savePortfolio = () => {
        localStorage.setItem(PORTFOLIO_KEY, JSON.stringify(state.portfolio));
    };

    const saveWatchlist = () => {
        localStorage.setItem(WATCHLIST_KEY, JSON.stringify(state.watchlist));
        el.watchlistCount.textContent = state.watchlist.length;
    };

    const updateStarButton = () => {
        const starred = state.watchlist.includes(state.currentTicker);
        el.starStockBtn.textContent = starred ? '★ Watchlisted' : '☆ Watchlist';
        el.starStockBtn.classList.toggle('active', starred);
    };

    const updateQuickBuyButton = () => {
        const owned = state.portfolio[state.currentTicker];
        el.quickBuyBtn.textContent = owned ? `✎ In Portfolio (${owned.qty} sh)` : '+ Add to Portfolio';
    };

    const toggleWatchlist = () => {
        const sym = state.currentTicker;
        const idx = state.watchlist.indexOf(sym);
        if (idx >= 0) {
            state.watchlist.splice(idx, 1);
        } else {
            state.watchlist.push(sym);
        }
        saveWatchlist();
        updateStarButton();
        renderWatchlist();
    };

    const renderWatchlist = async () => {
        el.watchlistCount.textContent = state.watchlist.length;
        if (state.watchlist.length === 0) {
            el.watchlistItems.innerHTML = '<div class="empty-state">No starred stocks yet.</div>';
            return;
        }
        el.watchlistItems.innerHTML = state.watchlist
            .map(
                (sym) => `
            <div class="holding-item" data-symbol="${sym}">
                <div class="holding-top">
                    <span class="holding-sym mono">${sym}</span>
                    <span class="holding-val mono" id="w-price-${sym}">...</span>
                </div>
                <div class="holding-bottom">
                    <span class="mono" id="w-chg-${sym}">Loading...</span>
                    <button class="holding-remove" data-remove-watch="${sym}" title="Remove">✕</button>
                </div>
            </div>`
            )
            .join('');

        try {
            const resp = await fetch(`${API_BASE}/api/batch-prices?symbols=${state.watchlist.join(',')}`);
            if (!resp.ok) return;
            const prices = await resp.json();
            state.watchlist.forEach((sym) => {
                const q = prices[sym] || {};
                const pEl = document.getElementById(`w-price-${sym}`);
                const cEl = document.getElementById(`w-chg-${sym}`);
                if (pEl) pEl.textContent = q.price != null ? formatINR(q.price) : 'N/A';
                if (cEl && q.changePct != null) {
                    const isUp = q.changePct >= 0;
                    cEl.textContent = `${isUp ? '+' : ''}${q.changePct.toFixed(2)}% today`;
                    cEl.className = `mono ${isUp ? 'bull' : 'bear'}`;
                } else if (cEl) {
                    cEl.textContent = 'Click to open';
                }
            });
        } catch (err) {
            console.error('Watchlist price fetch error:', err);
        }
    };

    const refreshPortfolioUI = async () => {
        const symbols = Object.keys(state.portfolio);
        if (symbols.length === 0) {
            el.portfolioList.innerHTML = '<div class="empty-state">Your portfolio is empty. Click "+ Add Holding" to start tracking.</div>';
            el.portfolioTotalValue.textContent = '₹0.00';
            el.portfolioInvestedValue.textContent = '₹0.00';
            el.portfolioTotalPnl.textContent = '₹0.00 (0.00%)';
            el.portfolioTotalPnl.className = 'summary-sub-val mono';
            el.allocationBar.innerHTML = '';
            return;
        }

        el.portfolioList.innerHTML = symbols
            .map((sym) => {
                const { qty, buyPrice } = state.portfolio[sym];
                return `
                <div class="holding-item" data-symbol="${sym}">
                    <div class="holding-top">
                        <span class="holding-sym mono">${sym}</span>
                        <span class="holding-val mono" id="p-val-${sym}">...</span>
                    </div>
                    <div class="holding-bottom">
                        <span>${qty} sh @ ₹${Number(buyPrice || 0).toFixed(2)}</span>
                        <span class="mono" id="p-pnl-${sym}">--</span>
                        <span class="holding-actions">
                            <button class="holding-edit" data-edit-holding="${sym}" title="Edit">✎</button>
                            <button class="holding-remove" data-remove-holding="${sym}" title="Remove">✕</button>
                        </span>
                    </div>
                </div>`;
            })
            .join('');

        try {
            const resp = await fetch(`${API_BASE}/api/batch-prices?symbols=${symbols.join(',')}`);
            if (!resp.ok) return;
            const prices = await resp.json();

            let totalCurrent = 0;
            let totalInvested = 0;
            const allocItems = [];

            symbols.forEach((sym) => {
                const { qty, buyPrice } = state.portfolio[sym];
                const quote = prices[sym] || {};
                const ltp = quote.price;
                const valEl = document.getElementById(`p-val-${sym}`);
                const pnlEl = document.getElementById(`p-pnl-${sym}`);

                if (ltp != null) {
                    const currVal = ltp * qty;
                    const invVal = (buyPrice > 0 ? buyPrice : ltp) * qty;
                    const pnl = currVal - invVal;
                    const pnlPct = invVal > 0 ? (pnl / invVal) * 100 : 0;

                    totalCurrent += currVal;
                    totalInvested += invVal;
                    allocItems.push({ sym, val: currVal });

                    if (valEl) valEl.textContent = formatINR(currVal);
                    if (pnlEl) {
                        const sign = pnl >= 0 ? '+' : '';
                        pnlEl.textContent = `${sign}${pnlPct.toFixed(1)}%`;
                        pnlEl.className = `mono ${pnl >= 0 ? 'bull' : 'bear'}`;
                    }
                } else if (valEl) {
                    valEl.textContent = 'N/A';
                }
            });

            const totalPnl = totalCurrent - totalInvested;
            const totalPnlPct = totalInvested > 0 ? (totalPnl / totalInvested) * 100 : 0;
            const sign = totalPnl >= 0 ? '+' : '';

            el.portfolioTotalValue.textContent = formatINR(totalCurrent);
            el.portfolioInvestedValue.textContent = formatINR(totalInvested);
            el.portfolioTotalPnl.textContent = `${sign}${formatINR(totalPnl)} (${sign}${totalPnlPct.toFixed(2)}%)`;
            el.portfolioTotalPnl.className = `summary-sub-val mono ${totalPnl >= 0 ? 'bull' : 'bear'}`;

            // Render allocation bar
            const colors = ['#14532d', '#b45309', '#0f766e', '#7c2d12', '#4d7c0f', '#3f3f46'];
            el.allocationBar.innerHTML = allocItems
                .map((item, idx) => {
                    const width = totalCurrent > 0 ? (item.val / totalCurrent) * 100 : 0;
                    return `<div class="alloc-segment" style="width:${width.toFixed(1)}%;background:${colors[idx % colors.length]}" title="${item.sym}: ${width.toFixed(1)}%"></div>`;
                })
                .join('');
        } catch (err) {
            console.error('Portfolio refresh error:', err);
        }
    };

    const openHoldingModal = (prefillSymbol = '') => {
        const sym = prefillSymbol || state.currentTicker;
        el.holdingSymbolInput.value = sym;
        const existing = state.portfolio[sym];
        if (existing) {
            el.holdingQtyInput.value = String(existing.qty);
            el.holdingBuyPriceInput.value = Number(existing.buyPrice).toFixed(2);
        } else {
            const lastClose = state.history[state.history.length - 1]?.Close;
            el.holdingBuyPriceInput.value = lastClose ? Number(lastClose).toFixed(2) : '';
            el.holdingQtyInput.value = '10';
        }
        el.holdingModal.hidden = false;
        el.holdingQtyInput.focus();
    };

    // -------------------------------------------------------------------------
    // Event Listeners
    // -------------------------------------------------------------------------
    const setupListeners = () => {
        el.themeToggleBtn.addEventListener('click', () => {
            applyTheme(state.theme === 'cream' ? 'charcoal' : 'cream');
        });

        // Search Combobox
        el.searchInput.addEventListener('focus', () => renderSearchDropdown(el.searchInput.value));
        el.searchInput.addEventListener('input', () => renderSearchDropdown(el.searchInput.value));
        el.searchDropdown.addEventListener('click', (e) => {
            const opt = e.target.closest('.search-option');
            if (opt) selectTicker(opt.dataset.symbol);
        });
        document.addEventListener('click', (e) => {
            if (!e.target.closest('#search-combobox')) el.searchDropdown.hidden = true;
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === '/' && document.activeElement.tagName !== 'INPUT') {
                e.preventDefault();
                el.searchInput.focus();
                el.searchInput.select();
            }
        });
        el.searchInput.addEventListener('keydown', (e) => {
            const options = el.searchDropdown.querySelectorAll('.search-option');
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                state.highlightedIndex = Math.min(state.highlightedIndex + 1, options.length - 1);
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                state.highlightedIndex = Math.max(state.highlightedIndex - 1, 0);
            } else if (e.key === 'Enter') {
                e.preventDefault();
                const chosen = options[state.highlightedIndex]?.dataset.symbol || el.searchInput.value;
                selectTicker(chosen);
                return;
            } else if (e.key === 'Escape') {
                el.searchDropdown.hidden = true;
                return;
            }
            options.forEach((o, i) => o.classList.toggle('highlighted', i === state.highlightedIndex));
        });

        // Chart Controls
        el.rangeButtons.addEventListener('click', (e) => {
            const btn = e.target.closest('.pill-btn');
            if (!btn) return;
            setActiveRange(btn.dataset.range, btn);
            fetchStockBundle();
        });
        el.chartTypeSelect.addEventListener('change', () => {
            state.chartType = el.chartTypeSelect.value;
            renderAllCharts();
        });
        [el.toggleSma20, el.toggleSma50, el.toggleBb].forEach((chk) =>
            chk.addEventListener('change', renderAllCharts)
        );
        const onDateChange = () => {
            state.activeRange = 'custom';
            state.startDate = el.startDateInput.value;
            state.endDate = el.endDateInput.value;
            document.querySelectorAll('#range-buttons .pill-btn').forEach((b) => b.classList.remove('active'));
            fetchStockBundle();
        };
        el.startDateInput.addEventListener('change', onDateChange);
        el.endDateInput.addEventListener('change', onDateChange);

        // Sidebar Tabs (Portfolio, Watchlist, Alerts)
        document.querySelectorAll('.sidebar-tab').forEach((tab) => {
            tab.addEventListener('click', () => {
                document.querySelectorAll('.sidebar-tab').forEach((t) => t.classList.remove('active'));
                tab.classList.add('active');
                const target = tab.dataset.tab;
                document.getElementById('panel-portfolio').hidden = target !== 'portfolio';
                document.getElementById('panel-watchlist').hidden = target !== 'watchlist';
                document.getElementById('panel-alerts').hidden = target !== 'alerts';
            });
        });

        // Compare Mode
        el.compareNiftyBtn.addEventListener('click', () => {
            if (state.compareTicker === '^NSEI') {
                clearCompareMode();
            } else {
                fetchCompareData('^NSEI');
            }
        });
        el.compareForm.addEventListener('submit', (e) => {
            e.preventDefault();
            if (el.compareInput.value.trim()) fetchCompareData(el.compareInput.value);
        });
        el.compareClearBtn.addEventListener('click', clearCompareMode);

        // Individual Chart Actions (Zoom In, Zoom Out, Reset, Maximize/Expand)
        document.querySelectorAll('.chart-actions').forEach((group) => {
            group.addEventListener('click', (e) => {
                const btn = e.target.closest('.chart-act-btn');
                if (!btn) return;
                const target = group.dataset.chartTarget;
                const act = btn.dataset.act;
                const chartObj = charts[target];

                if (act === 'zoom-in') zoomChart(chartObj, 0.7);
                else if (act === 'zoom-out') zoomChart(chartObj, 1.4);
                else if (act === 'reset' && chartObj) chartObj.timeScale().fitContent();
                else if (act === 'expand') {
                    state.expandedChartType = target;
                    el.chartExpandModal.hidden = false;
                    renderExpandedChart(target);
                }
            });
        });

        el.closeExpandModalBtn.addEventListener('click', () => {
            el.chartExpandModal.hidden = true;
            state.expandedChartType = null;
        });
        el.chartExpandModal.addEventListener('click', (e) => {
            if (e.target === el.chartExpandModal) {
                el.chartExpandModal.hidden = true;
                state.expandedChartType = null;
            }
        });

        // Price Alerts Interactions
        el.quickAlertBtn.addEventListener('click', () => {
            document.querySelector('.sidebar-tab[data-tab="alerts"]').click();
            el.alertSymbolInput.value = state.currentTicker;
            const lastClose = state.info.currentPrice ?? state.history[state.history.length - 1]?.Close;
            el.alertPriceInput.value = lastClose ? Number(lastClose).toFixed(2) : '';
            el.alertPriceInput.focus();
        });

        el.addAlertForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const sym = el.alertSymbolInput.value.trim().toUpperCase();
            const cond = el.alertCondSelect.value;
            const target = parseFloat(el.alertPriceInput.value);
            if (!sym || Number.isNaN(target) || target <= 0) return;

            state.alerts.unshift({ id: Date.now().toString(), symbol: sym, cond, target, triggered: false });
            saveAlerts();
            renderAlerts();
            el.alertPriceInput.value = '';
            showMessage(`Alert set: ${sym} ${cond === 'above' ? '≥' : '≤'} ${formatINR(target)}`, 'success');
        });

        el.alertsList.addEventListener('click', (e) => {
            const rem = e.target.closest('[data-remove-alert]');
            if (rem) {
                e.stopPropagation();
                state.alerts = state.alerts.filter((a) => a.id !== rem.dataset.removeAlert);
                saveAlerts();
                renderAlerts();
                return;
            }
            const item = e.target.closest('.holding-item');
            if (item) selectTicker(item.dataset.symbol);
        });

        // Watchlist & Portfolio Interactions
        el.starStockBtn.addEventListener('click', toggleWatchlist);
        el.quickBuyBtn.addEventListener('click', () => openHoldingModal(state.currentTicker));
        el.openAddHoldingBtn.addEventListener('click', () => openHoldingModal(''));
        el.closeModalBtn.addEventListener('click', () => { el.holdingModal.hidden = true; });
        el.cancelModalBtn.addEventListener('click', () => { el.holdingModal.hidden = true; });
        el.holdingModal.addEventListener('click', (e) => {
            if (e.target === el.holdingModal) el.holdingModal.hidden = true;
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                if (!el.holdingModal.hidden) el.holdingModal.hidden = true;
                if (!el.chartExpandModal.hidden) {
                    el.chartExpandModal.hidden = true;
                    state.expandedChartType = null;
                }
            }
        });

        el.addHoldingForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const sym = el.holdingSymbolInput.value.trim().toUpperCase();
            const qty = parseInt(el.holdingQtyInput.value, 10);
            const buyPrice = parseFloat(el.holdingBuyPriceInput.value);
            if (!sym || Number.isNaN(qty) || qty <= 0 || Number.isNaN(buyPrice)) return;

            state.portfolio[sym] = { qty, buyPrice };
            savePortfolio();
            updateQuickBuyButton();
            refreshPortfolioUI();
            el.holdingModal.hidden = true;
            showMessage(`Saved ${qty} shares of ${sym} to portfolio.`, 'success');
        });

        el.portfolioList.addEventListener('click', (e) => {
            const editBtn = e.target.closest('[data-edit-holding]');
            if (editBtn) {
                e.stopPropagation();
                openHoldingModal(editBtn.dataset.editHolding);
                return;
            }
            const rem = e.target.closest('[data-remove-holding]');
            if (rem) {
                e.stopPropagation();
                delete state.portfolio[rem.dataset.removeHolding];
                savePortfolio();
                updateQuickBuyButton();
                refreshPortfolioUI();
                return;
            }
            const item = e.target.closest('.holding-item');
            if (item) selectTicker(item.dataset.symbol);
        });

        el.watchlistItems.addEventListener('click', (e) => {
            const rem = e.target.closest('[data-remove-watch]');
            if (rem) {
                e.stopPropagation();
                state.watchlist = state.watchlist.filter((s) => s !== rem.dataset.removeWatch);
                saveWatchlist();
                updateStarButton();
                renderWatchlist();
                return;
            }
            const item = e.target.closest('.holding-item');
            if (item) selectTicker(item.dataset.symbol);
        });

        // Export / Import Portfolio
        el.exportPortfolioBtn.addEventListener('click', () => {
            const blob = new Blob([JSON.stringify(state.portfolio, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'stockxpert-portfolio.json';
            a.click();
            URL.revokeObjectURL(url);
        });

        el.importPortfolioInput.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (ev) => {
                try {
                    const imported = JSON.parse(ev.target.result);
                    state.portfolio = imported;
                    savePortfolio();
                    refreshPortfolioUI();
                    showMessage('Portfolio imported successfully.', 'success');
                } catch {
                    showMessage('Invalid portfolio JSON file.', 'error');
                }
            };
            reader.readAsText(file);
        });

        // Draw Tools Dropdown + Editable Active Drawings Bar
        const toolLabels = {
            pointer: '⌖ Pointer',
            hline: '― H-Line',
            vline: '│ V-Line',
            trendline: '╱ Trendline',
            ray: '⟋ Ray',
            fib: '≡ Fib',
            range: '↕ Range',
        };

        const setDrawTool = (tool) => {
            state.drawTool = tool;
            state.trendStart = null;
            el.activeDrawLabel.textContent = toolLabels[tool] || '⌖ Pointer';
            el.drawDropdownBtn.classList.toggle('active', tool !== 'pointer');
            el.mainChartDiv.classList.toggle('drawing-active', tool !== 'pointer');
            el.expandedChartContainer.classList.toggle('drawing-active', tool !== 'pointer');
            el.drawMenu.querySelectorAll('.draw-menu-item[data-tool]').forEach((b) => {
                b.classList.toggle('active', b.dataset.tool === tool);
            });
        };

        el.drawDropdownBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            el.drawMenu.hidden = !el.drawMenu.hidden;
        });

        document.addEventListener('click', (e) => {
            if (!e.target.closest('#draw-dropdown-wrap')) el.drawMenu.hidden = true;
        });

        el.drawMenu.addEventListener('click', (e) => {
            const item = e.target.closest('.draw-menu-item');
            if (!item) return;
            const tool = item.dataset.tool;
            el.drawMenu.hidden = true;

            if (tool === 'clear') {
                delete state.drawings[state.currentTicker];
                state.trendStart = null;
                localStorage.setItem(DRAWINGS_KEY, JSON.stringify(state.drawings));
                renderAllCharts();
                showMessage(`Cleared all drawings for ${state.currentTicker}.`, 'success');
                return;
            }
            if (tool === 'undo') {
                const list = Array.isArray(state.drawings[state.currentTicker]) ? state.drawings[state.currentTicker] : [];
                if (list.length > 0) {
                    list.pop();
                    state.drawings[state.currentTicker] = list;
                    localStorage.setItem(DRAWINGS_KEY, JSON.stringify(state.drawings));
                    renderAllCharts();
                    showMessage('Removed last drawing.', 'success');
                }
                return;
            }
            setDrawTool(tool);
        });

        // Editable Active Drawings Bar handlers (color, edit price/label, delete)
        el.activeDrawingsBar.addEventListener('input', (e) => {
            const colInput = e.target.closest('[data-draw-color]');
            if (!colInput) return;
            const list = state.drawings[state.currentTicker] || [];
            const item = list.find((d) => d.id === colInput.dataset.drawColor);
            if (item) {
                item.color = colInput.value;
                localStorage.setItem(DRAWINGS_KEY, JSON.stringify(state.drawings));
                renderAllCharts();
            }
        });

        el.activeDrawingsBar.addEventListener('click', (e) => {
            const delBtn = e.target.closest('[data-draw-del]');
            if (delBtn) {
                const list = (state.drawings[state.currentTicker] || []).filter((d) => d.id !== delBtn.dataset.drawDel);
                state.drawings[state.currentTicker] = list;
                localStorage.setItem(DRAWINGS_KEY, JSON.stringify(state.drawings));
                renderAllCharts();
                return;
            }
            const editBtn = e.target.closest('[data-draw-edit]');
            if (editBtn) {
                const list = state.drawings[state.currentTicker] || [];
                const item = list.find((d) => d.id === editBtn.dataset.drawEdit);
                if (!item) return;
                if (item.type === 'hline') {
                    const newP = prompt('Edit Horizontal Line Price (₹):', item.price);
                    if (newP !== null && !Number.isNaN(parseFloat(newP))) {
                        item.price = Math.round(parseFloat(newP) * 100) / 100;
                    }
                }
                const newLbl = prompt('Edit Label:', item.label || '');
                if (newLbl !== null && newLbl.trim()) item.label = newLbl.trim();
                localStorage.setItem(DRAWINGS_KEY, JSON.stringify(state.drawings));
                renderAllCharts();
            }
        });

        // Peer click
        el.similarStocksList.addEventListener('click', (e) => {
            const peer = e.target.closest('.peer-item');
            if (peer) selectTicker(peer.dataset.symbol);
        });

        // Responsive Chart Resize
        window.addEventListener('resize', () => {
            if (charts.main) charts.main.applyOptions({ width: el.mainChartDiv.clientWidth });
            if (charts.rsi) charts.rsi.applyOptions({ width: el.rsiChartDiv.clientWidth });
            if (charts.macd) charts.macd.applyOptions({ width: el.macdChartDiv.clientWidth });
            if (charts.expanded && !el.chartExpandModal.hidden) {
                charts.expanded.applyOptions({
                    width: el.expandedChartContainer.clientWidth,
                    height: el.expandedChartContainer.clientHeight,
                });
            }
        });
    };

    const updateClockAndMarketStatus = () => {
        // NSE trading hours: Mon-Fri 09:15 - 15:30 IST (UTC+5:30)
        const now = new Date();
        const istOffset = 330 * 60000;
        const ist = new Date(now.getTime() + now.getTimezoneOffset() * 60000 + istOffset);
        const day = ist.getDay();
        const mins = ist.getHours() * 60 + ist.getMinutes();
        const isOpen = day >= 1 && day <= 5 && mins >= 555 && mins <= 930;

        if (el.clockDate && el.clockTime) {
            const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
            const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
            const dd = String(ist.getDate()).padStart(2, '0');
            el.clockDate.textContent = `${days[day]}, ${dd} ${months[ist.getMonth()]} ${ist.getFullYear()}`;
            const hh = String(ist.getHours()).padStart(2, '0');
            const mm = String(ist.getMinutes()).padStart(2, '0');
            const ss = String(ist.getSeconds()).padStart(2, '0');
            el.clockTime.textContent = `${hh}:${mm}:${ss} IST`;
        }

        el.marketStatusBadge.textContent = isOpen ? '● NSE Open' : '○ NSE Closed';
        el.marketStatusBadge.classList.toggle('open', isOpen);
    };

    const applyLiveTick = (q) => {
        if (!q || q.price == null || q.symbol !== state.currentTicker) return;
        el.heroPrice.textContent = formatINR(q.price);
        const isUp = (q.change ?? 0) >= 0;
        const sign = isUp ? '+' : '';
        el.heroChange.textContent = `${sign}${(q.change ?? 0).toFixed(2)} (${sign}${(q.changePct ?? 0).toFixed(2)}%)`;
        el.heroChange.className = `hero-change mono ${isUp ? 'up' : 'down'}`;
        checkPriceAlerts(state.currentTicker, q.price);

        // Update live last candle on main chart if not in Compare Mode
        if (charts.mainSeries && !state.compareTicker && state.history.length > 0) {
            const last = state.history[state.history.length - 1];
            const barTime = last.Time ?? last.Date;
            try {
                if (state.chartType === 'Candlestick') {
                    charts.mainSeries.update({
                        time: barTime,
                        open: last.Open,
                        high: Math.max(last.High, q.price),
                        low: Math.min(last.Low, q.price),
                        close: q.price,
                    });
                } else {
                    charts.mainSeries.update({ time: barTime, value: q.price });
                }
            } catch {
                // ignore chart update mismatch during range switch
            }
        }
    };

    const connectTickStream = (symbol) => {
        if (tickSocket) {
            try { tickSocket.close(); } catch {}
            tickSocket = null;
        }
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${proto}//${window.location.host}/ws/ticks/${encodeURIComponent(symbol)}`;
        try {
            const ws = new WebSocket(wsUrl);
            tickSocket = ws;
            ws.onmessage = (event) => {
                try {
                    const tick = JSON.parse(event.data);
                    applyLiveTick(tick);
                } catch {}
            };
            ws.onerror = () => {
                try { ws.close(); } catch {}
            };
        } catch {
            // Graceful fallback to HTTP polling when WebSocket is unavailable
        }
    };

    const startLivePolling = () => {
        setInterval(updateClockAndMarketStatus, 1000);
        setInterval(async () => {
            updateClockAndMarketStatus();
            if (!state.livePolling || document.hidden) return;
            try {
                // Fallback HTTP quote if WebSocket isn't open
                if (!tickSocket || tickSocket.readyState !== WebSocket.OPEN) {
                    const resp = await fetch(`${API_BASE}/api/live-quote/${encodeURIComponent(state.currentTicker)}`);
                    if (resp.ok) applyLiveTick(await resp.json());
                }
                loadMarketIndices();
                if (Object.keys(state.portfolio).length > 0) refreshPortfolioUI();
                if (state.watchlist.length > 0) renderWatchlist();
            } catch {
                // ignore transient poll errors
            }
        }, 10000);
    };

    // -------------------------------------------------------------------------
    // Initialize App
    // -------------------------------------------------------------------------
    const init = async () => {
        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.register('/sw.js').catch(() => {});
        }

        const urlSym = new URLSearchParams(window.location.search).get('symbol');
        if (urlSym) state.currentTicker = urlSym.trim().toUpperCase();

        applyTheme(state.theme);
        updateClockAndMarketStatus();
        setupListeners();
        setActiveRange('1y');
        loadPortfolioAndWatchlist();
        loadAlerts();

        // Load market strip, symbol list, and default stock in parallel
        await Promise.all([loadMarketIndices(), loadSymbols(), fetchStockBundle()]);
        connectTickStream(state.currentTicker);
        startLivePolling();
    };

    init();
});

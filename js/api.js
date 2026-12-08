(function () {
  "use strict";

  const COINS = [
    { id: "bitcoin", rank: 1, name: "Bitcoin", symbol: "BTC", pair: "BTCUSDT", icon: "/assets/btc-icon.svg", price: 0, change24h: 0, mcap: 0, vol: 0, circ: 19850000, maxSupply: 21000000 },
    { id: "ethereum", rank: 2, name: "Ethereum", symbol: "ETH", pair: "ETHUSDT", icon: "/assets/eth-icon.svg", price: 0, change24h: 0, mcap: 0, vol: 0, circ: 120520000, maxSupply: null },
    { id: "solana", rank: 3, name: "Solana", symbol: "SOL", pair: "SOLUSDT", icon: "/assets/sol-icon.svg", price: 0, change24h: 0, mcap: 0, vol: 0, circ: 488000000, maxSupply: null },
    { id: "binancecoin", rank: 5, name: "BNB", symbol: "BNB", pair: "BNBUSDT", icon: "/assets/default-coin.svg", price: 0, change24h: 0, mcap: 0, vol: 0, circ: 142470000, maxSupply: 200000000 },
    { id: "ripple", rank: 6, name: "XRP", symbol: "XRP", pair: "XRPUSDT", icon: "/assets/default-coin.svg", price: 0, change24h: 0, mcap: 0, vol: 0, circ: 57800000000, maxSupply: 100000000000 },
    { id: "cardano", rank: 7, name: "Cardano", symbol: "ADA", pair: "ADAUSDT", icon: "/assets/default-coin.svg", price: 0, change24h: 0, mcap: 0, vol: 0, circ: 35200000000, maxSupply: 45000000000 },
    { id: "avalanche-2", rank: 8, name: "Avalanche", symbol: "AVAX", pair: "AVAXUSDT", icon: "/assets/default-coin.svg", price: 0, change24h: 0, mcap: 0, vol: 0, circ: 414000000, maxSupply: 715748719 }
  ];

  const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  async function fetchSafe(url, options = {}, timeoutMs = 6500) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, { ...options, signal: controller.signal });
      clearTimeout(timer);
      if (!response.ok) {
        throw new Error(`Помилка сервера (код ${response.status}).`);
      }
      return response;
    } catch (err) {
      clearTimeout(timer);
      if (err.name === "AbortError") {
        throw new Error("Перевищено час очікування відповіді від сервера.");
      }
      if (err instanceof TypeError) {
        throw new Error("Не вдалося з'єднатися з сервером.");
      }
      throw err;
    }
  }

  async function fetchMarket() {
    try {
      const res = await fetchSafe("/api/market/live", {}, 5500);
      const data = await res.json();
      if (data && Array.isArray(data.coins) && data.coins.length > 0 && data.coins[0].price > 0) {
        return data;
      }
    } catch {}

    const symbolsParam = encodeURIComponent(JSON.stringify(COINS.map((c) => c.pair)));
    const binanceRes = await fetchSafe(`https://api.binance.com/api/v3/ticker/24hr?symbols=${symbolsParam}`, {}, 5500);
    const tickers = await binanceRes.json();

    const coins = COINS.map((base) => {
      const t = Array.isArray(tickers) ? tickers.find((item) => item.symbol === base.pair) : null;
      const price = t ? parseFloat(t.lastPrice) : base.price;
      const change24h = t ? parseFloat(t.priceChangePercent) : base.change24h;
      const vol = t ? parseFloat(t.quoteVolume) : base.vol;
      return {
        ...base,
        price,
        change24h,
        mcap: price * base.circ,
        vol
      };
    });

    let fiatRates = null;
    try {
      const fxRes = await fetchSafe("https://open.er-api.com/v6/latest/USD", {}, 4500);
      const fxJson = await fxRes.json();
      if (fxJson && fxJson.rates && fxJson.rates.UAH && fxJson.rates.EUR) {
        fiatRates = { USD: 1, UAH: Number(fxJson.rates.UAH), EUR: Number(fxJson.rates.EUR) };
      }
    } catch {}

    return { coins, fiatRates, globalStats: null };
  }

  async function loadChat(page = 1, append = false) {
    const store = window.CTStore;
    store.dispatch({ type: "API_COMMENTS_START" });
    const pause = delay(180);

    try {
      const params = new URLSearchParams({ page: String(page), limit: "4" });
      const res = await fetchSafe(`/api/partials/comments?${params.toString()}`);
      const html = await res.text();
      const curPage = Number(res.headers.get("X-Current-Page")) || page;
      const totalPages = Number(res.headers.get("X-Total-Pages")) || 1;

      await pause;
      store.dispatch({
        type: "API_COMMENTS_SUCCESS",
        append,
        payload: { html, page: curPage, totalPages }
      });
    } catch (err) {
      store.dispatch({
        type: "API_COMMENTS_ERROR",
        payload: err.message || "Помилка завантаження повідомлень чату."
      });
    }
  }

  async function postChat({ coin, text }) {
    const store = window.CTStore;
    store.dispatch({ type: "API_COMMENTS_START" });
    const pause = delay(160);

    try {
      const res = await fetch("/api/partials/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ coin, text })
      });
      const html = await res.text();
      if (!res.ok) {
        const plainErr = html.replace(/<[^>]*>/g, "").trim() || `Помилка сервера (код ${res.status}).`;
        throw new Error(plainErr);
      }

      const totalPages = Number(res.headers.get("X-Total-Pages")) || 1;

      await pause;
      store.dispatch({
        type: "API_COMMENTS_SUCCESS",
        append: false,
        payload: { html, page: 1, totalPages }
      });
      return true;
    } catch (err) {
      store.dispatch({
        type: "API_COMMENTS_ERROR",
        payload: err.message || "Помилка надсилання повідомлення."
      });
      return false;
    }
  }

  async function loadWatchlist() {
    const store = window.CTStore;
    store.dispatch({ type: "WATCHLIST_START" });
    try {
      const res = await fetchSafe("/api/watchlist");
      const data = await res.json();
      store.dispatch({ type: "WATCHLIST_SUCCESS", payload: data.items || [] });
    } catch (err) {
      store.dispatch({ type: "WATCHLIST_ERROR", payload: err.message || "Не вдалося завантажити watchlist." });
    }
  }

  async function addWatchItem({ symbol, name, targetPriceUsd, note }) {
    const store = window.CTStore;
    store.dispatch({ type: "WATCHLIST_START" });
    try {
      const res = await fetch("/api/watchlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbol, name, targetPriceUsd, note })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || `Помилка сервера (код ${res.status}).`);
      }
      await loadWatchlist();
      return true;
    } catch (err) {
      store.dispatch({ type: "WATCHLIST_ERROR", payload: err.message || "Помилка додавання цілі." });
      return false;
    }
  }

  async function deleteWatchItem(id) {
    const store = window.CTStore;
    store.dispatch({ type: "WATCHLIST_START" });
    try {
      const res = await fetch(`/api/watchlist/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || `Помилка сервера (код ${res.status}).`);
      }
      await loadWatchlist();
      return true;
    } catch (err) {
      store.dispatch({ type: "WATCHLIST_ERROR", payload: err.message || "Помилка видалення запису." });
      return false;
    }
  }

  async function loadMarket(page = 1, append = false) {
    const store = window.CTStore;
    const state = store.getState().market;
    store.dispatch({ type: "MARKET_FETCH_START", append });

    const perPage = state.perPage;
    const startIdx = (page - 1) * perPage;

    try {
      const snapshot = await fetchMarket();
      const allCoins = COINS.map((base) => {
        const found = snapshot.coins.find((c) => c.id === base.id || c.symbol === base.symbol);
        return found ? { ...base, ...found } : { ...base };
      });

      const pageCoins = allCoins.slice(startIdx, startIdx + perPage);

      store.dispatch({
        type: "MARKET_FETCH_SUCCESS",
        append,
        payload: {
          coins: pageCoins,
          page,
          hasMore: startIdx + perPage < COINS.length,
          fiatRates: snapshot.fiatRates || state.fiatRates,
          globalStats: snapshot.globalStats || state.globalStats
        }
      });

      for (const c of allCoins) {
        if (c.price > 0) {
          store.dispatch({
            type: "STREAM_TICK",
            payload: {
              id: c.id,
              price: c.price,
              basePrice: c.price,
              change24h: c.change24h,
              vol: c.vol
            }
          });
        }
      }
    } catch (err) {
      const errText = err instanceof SyntaxError ? "Сервер повернув некоректні дані." : err.message || "Невідома помилка.";
      store.dispatch({
        type: "MARKET_FETCH_ERROR",
        payload: `Не вдалося отримати реальні котирування біржі. ${errText}`
      });
    }
  }

  function formatDate(tsMs, days) {
    const dt = new Date(tsMs);
    if (days === "1") return dt.toLocaleTimeString("uk-UA", { hour: "2-digit", minute: "2-digit" });
    if (days === "7") {
      return (
        dt.toLocaleDateString("uk-UA", { day: "2-digit", month: "short" }) +
        " " +
        dt.toLocaleTimeString("uk-UA", { hour: "2-digit", minute: "2-digit" })
      );
    }
    if (days === "30") return dt.toLocaleDateString("uk-UA", { day: "2-digit", month: "short" });
    return dt.toLocaleDateString("uk-UA", { day: "2-digit", month: "short", year: "2-digit" });
  }

  async function loadChart(coinId, days) {
    const store = window.CTStore;
    const coins = store.getState().market.coins;
    const coin = coins.find((c) => c.id === coinId) || COINS.find((c) => c.id === coinId) || COINS[0];
    store.dispatch({ type: "CHART_FETCH_START", payload: { days } });

    const cfg =
      {
        "1": { interval: "30m", limit: 48 },
        "7": { interval: "4h", limit: 42 },
        "30": { interval: "12h", limit: 60 },
        "365": { interval: "1w", limit: 52 }
      }[days] || { interval: "4h", limit: 42 };

    try {
      const res = await fetchSafe(`https://api.binance.com/api/v3/klines?symbol=${coin.pair}&interval=${cfg.interval}&limit=${cfg.limit}`);
      const klines = await res.json();
      if (Array.isArray(klines) && klines.length > 4) {
        const series = klines.map((k) => ({ price: parseFloat(k[4]), label: formatDate(Number(k[0]), days) }));
        store.dispatch({ type: "CHART_FETCH_SUCCESS", payload: series });
        return;
      }
      throw new Error("Біржа повернула замало історичних даних.");
    } catch (err) {
      const errText = err instanceof SyntaxError ? "Біржа повернула некоректні дані." : err.message || "Невідома помилка.";
      store.dispatch({
        type: "CHART_FETCH_ERROR",
        payload: `Не вдалося завантажити реальний графік біржі. ${errText}`
      });
    }
  }

  let streamStarted = false;

  function startStream() {
    if (streamStarted) return;
    streamStarted = true;

    const store = window.CTStore;
    const pairMap = {};
    for (const c of COINS) {
      pairMap[c.pair.toLowerCase()] = c;
    }
    const streams = COINS.map((c) => `${c.pair.toLowerCase()}@miniTicker`).join("/");

    function connectWs() {
      try {
        const ws = new WebSocket(`wss://stream.binance.com:9443/stream?streams=${streams}`);
        ws.onopen = () => store.dispatch({ type: "STREAM_STATUS", payload: true });
        ws.onmessage = (event) => {
          const state = store.getState();
          if (!state.stream.enabled) return;
          try {
            const data = JSON.parse(event.data).data;
            if (data && data.s && data.c) {
              const coinObj = pairMap[data.s.toLowerCase()];
              if (coinObj) {
                const closePrice = parseFloat(data.c);
                const openPrice = parseFloat(data.o);
                const change24h = openPrice > 0 ? ((closePrice - openPrice) / openPrice) * 100 : undefined;
                const vol = data.q !== undefined ? parseFloat(data.q) : undefined;
                const marketCoin = state.market.coins.find((mc) => mc.id === coinObj.id);
                store.dispatch({
                  type: "STREAM_TICK",
                  payload: {
                    id: coinObj.id,
                    price: closePrice,
                    basePrice: marketCoin ? marketCoin.price : closePrice,
                    change24h,
                    vol
                  }
                });
              }
            }
          } catch {}
        };
        ws.onerror = () => {
          store.dispatch({ type: "STREAM_STATUS", payload: false });
        };
        ws.onclose = () => {
          store.dispatch({ type: "STREAM_STATUS", payload: false });
          setTimeout(connectWs, 3000);
        };
      } catch {
        store.dispatch({ type: "STREAM_STATUS", payload: false });
        setTimeout(connectWs, 4000);
      }
    }

    connectWs();

    setInterval(async () => {
      const state = store.getState();
      if (!state.stream.enabled || state.stream.connected) return;
      try {
        const snapshot = await fetchMarket();
        if (!snapshot || !Array.isArray(snapshot.coins)) return;
        for (const c of snapshot.coins) {
          if (c.price > 0) {
            const marketCoin = state.market.coins.find((mc) => mc.id === c.id);
            store.dispatch({
              type: "STREAM_TICK",
              payload: {
                id: c.id,
                price: c.price,
                basePrice: marketCoin ? marketCoin.price : c.price,
                change24h: c.change24h,
                vol: c.vol
              }
            });
          }
        }
      } catch {}
    }, 2500);
  }

  function findLocation() {
    const store = window.CTStore;
    if (!("geolocation" in navigator)) {
      store.dispatch({ type: "GEO_ERROR", payload: "Браузер не підтримує Geolocation API." });
      return;
    }
    store.dispatch({ type: "GEO_START" });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lon = pos.coords.longitude;
        let regionName = "Україна (Київський регіон)";
        let currency = "UAH";
        if (lon < -30) {
          regionName = "Північна / Південна Америка";
          currency = "USD";
        } else if (lon > 55) {
          regionName = "Азійсько-Тихоокеанський регіон";
          currency = "USD";
        }
        store.dispatch({ type: "GEO_SUCCESS", payload: { regionName } });
        store.dispatch({ type: "MARKET_SET_CURRENCY", payload: currency });
      },
      () => store.dispatch({ type: "GEO_ERROR", payload: "Доступ до геолокації відхилено." }),
      { timeout: 6000 }
    );
  }

  window.CTApi = {
    COINS,
    loadChat,
    postChat,
    loadWatchlist,
    addWatchItem,
    deleteWatchItem,
    loadMarket,
    loadChart,
    startStream,
    findLocation
  };
})();

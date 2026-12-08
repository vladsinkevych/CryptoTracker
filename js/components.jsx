(function () {
  "use strict";

  const { useState, useEffect, useMemo, useRef } = React;
  const { Link, useRouter } = window.CTRouter;

  const SYMBOLS = { USD: "$", UAH: "₴", EUR: "€" };

  function formatMoney(usdVal, currency = "USD", rates = { USD: 1, UAH: 41.5, EUR: 0.92 }) {
    const sym = SYMBOLS[currency] || "$";
    const val = (Number(usdVal) || 0) * (rates[currency] || 1);
    const digits = val >= 1000 ? 2 : val >= 10 ? 3 : val >= 1 ? 4 : 5;
    return sym + val.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  }

  function formatCompact(usdVal, currency = "USD", rates = { USD: 1, UAH: 41.5, EUR: 0.92 }) {
    const sym = SYMBOLS[currency] || "$";
    const num = (Number(usdVal) || 0) * (rates[currency] || 1);
    if (num >= 1e12) return sym + (num / 1e12).toFixed(2) + "T";
    if (num >= 1e9) return sym + (num / 1e9).toFixed(1) + "B";
    if (num >= 1e6) return sym + (num / 1e6).toFixed(1) + "M";
    return sym + num.toLocaleString("en-US");
  }

  function Loader({ active, text = "Завантаження даних...", sub = "Очікування відповіді" }) {
    if (!active) return null;
    return (
      <div className="widget-loader-overlay" role="alert" aria-busy="true">
        <div className="loader-spinner" />
        <div className="loader-label">{text}</div>
        <div className="loader-sub">{sub}</div>
      </div>
    );
  }

  function ErrorBox({ message, onRetry }) {
    if (!message) return null;
    return (
      <div className="widget-error-box" role="alert">
        <div className="widget-error-text">
          <strong>Помилка</strong>
          <span>{message}</span>
        </div>
        {onRetry && (
          <button type="button" className="btn btn-danger btn-xs" onClick={onRetry}>
            ↻ Повторити
          </button>
        )}
      </div>
    );
  }

  function Header({ state }) {
    const { pathname, search } = useRouter();
    const { market, stream, auth } = state;
    const chg = Number(market.globalStats.mcapChange24h || 0);

    useEffect(() => {
      document.querySelectorAll(".ssr-theme-controls a[data-theme-mode]").forEach((link) => {
        const mode = link.getAttribute("data-theme-mode");
        if (!mode) return;
        const params = new URLSearchParams(search || "");
        params.set("theme", mode);
        link.setAttribute("href", `${pathname}?${params.toString()}`);
      });
    }, [pathname, search]);

    return (
      <header id="main-header" role="banner">
        <div className="container header-inner">
          <Link to="/" aria-label="CryptoTracker На головну">
            <img src="/assets/logo.svg" alt="Логотип CryptoTracker" width={210} height={40} />
          </Link>

          <nav aria-label="Головна навігація">
            <ul className="nav-list">
              <li>
                <Link to="/" aria-current={pathname === "/" ? "page" : undefined}>
                  Криптовалюти
                </Link>
              </li>
              <li>
                <Link to="/coin?coin=bitcoin" aria-current={pathname === "/coin" ? "page" : undefined}>
                  Аналітика монет
                </Link>
              </li>
              <li>
                <Link to="/auth" aria-current={pathname === "/auth" ? "page" : undefined}>
                  Кабінет / Адмін
                </Link>
              </li>
            </ul>
          </nav>

          <div className="header-right">
            <span className="header-status">
              <span className={`pulse-dot ${stream.enabled ? "" : "offline"}`} />
              <span>{stream.connected ? "Live WS" : "Live Потік"}</span>
            </span>

            <span className="header-status">
              Ринок:{" "}
              <strong>{formatCompact(market.globalStats.totalMcapUsd, market.vsCurrency, market.fiatRates)}</strong> (
              <span data-trend={chg >= 0 ? "up" : "down"}>
                {`${chg >= 0 ? "+" : ""}${chg.toFixed(2)}%`}
              </span>
              )
            </span>

            {auth.session ? (
              <Link to="/auth" className="header-status">
                <img
                  id="header-avatar-img"
                  src={auth.session.avatar || "/assets/default-avatar.svg"}
                  alt={auth.session.name}
                  className="header-avatar-img"
                />
                Сесія: <strong>{auth.session.name}</strong>
              </Link>
            ) : (
              <Link to="/auth" className="btn btn-primary btn-xs">
                Увійти
              </Link>
            )}
          </div>
        </div>
      </header>
    );
  }

  function LiveChat({ chat, auth }) {
    const [text, setText] = useState("");
    const [coin, setCoin] = useState("ALL");
    const feedRef = useRef(null);

    useEffect(() => {
      if (feedRef.current && chat.commentsPage === 1) {
        feedRef.current.scrollTop = feedRef.current.scrollHeight;
      }
    }, [chat.htmlChunks, chat.commentsPage]);

    const loadOlder = () => {
      if (chat.commentsPage < chat.commentsTotalPages) {
        window.CTApi.loadChat(chat.commentsPage + 1, true);
      }
    };

    const sendMsg = async (e) => {
      e.preventDefault();
      if (!auth.session || text.trim().length < 2) return;
      const ok = await window.CTApi.postChat({ coin, text });
      if (ok) setText("");
    };

    return (
      <section className="card chat-card" aria-labelledby="chat-heading">
        <div className="chat-header">
          <div className="chat-title" id="chat-heading">
            <span>Чат спільноти</span>
          </div>
          <div className="chat-actions">
            <a
              href="/api/chat/export"
              className="btn btn-ghost btn-xs"
              download="cryptotracker_chat_history.txt"
              title="Скачати історію повідомлень чату у форматі .txt"
            >
              ↓ Історія чату
            </a>
          </div>
        </div>

        <ErrorBox
          message={chat.commentsError}
          onRetry={() => window.CTApi.loadChat(1, false)}
        />

        <div ref={feedRef} className="chat-feed">
          {chat.commentsPage < chat.commentsTotalPages && (
            <div className="chat-older-bar">
              <button
                type="button"
                className="chat-older-btn"
                disabled={chat.commentsLoading}
                onClick={loadOlder}
              >
                {chat.commentsLoading ? "Завантаження..." : "↑ Показати попередні повідомлення"}
              </button>
            </div>
          )}

          {chat.htmlChunks.map((htmlChunk, idx) => (
            <div key={idx} dangerouslySetInnerHTML={{ __html: htmlChunk }} />
          ))}
        </div>

        {auth.session ? (
          <form className="chat-composer" onSubmit={sendMsg}>
            <div className="chat-composer-row">
              <select
                aria-label="Монета обговорення"
                className="chat-coin-select"
                value={coin}
                onChange={(e) => setCoin(e.target.value)}
              >
                <option value="ALL">ALL</option>
                {window.CTApi.COINS.map((c) => (
                  <option key={c.id} value={c.symbol}>
                    {c.symbol}
                  </option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Надіслати повідомлення в чат..."
                value={text}
                onChange={(e) => setText(e.target.value)}
                required
                minLength={2}
              />
              <button type="submit" className="btn btn-primary btn-xs" disabled={chat.commentsLoading}>
                Надіслати
              </button>
            </div>
          </form>
        ) : (
          <div
            className="chat-composer"
            style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: "12px" }}
          >
            <span style={{ fontSize: "0.84rem", color: "var(--text-muted)" }}>
              Щоб писати повідомлення в чат, увійдіть або зареєструйтеся.
            </span>
            <Link to="/auth" className="btn btn-primary btn-xs">
              Увійти / Реєстрація
            </Link>
          </div>
        )}
      </section>
    );
  }

  function PortfolioCalc({ market, stream }) {
    const DEMO_ASSETS = "BTC 0.15\nETH 1.8\nSOL 12";
    const [assetsText, setAssetsText] = useState(() => {
      try {
        const saved = localStorage.getItem("ct_portfolio_assets");
        return saved !== null ? saved : DEMO_ASSETS;
      } catch {
        return DEMO_ASSETS;
      }
    });
    const [currency, setCurrency] = useState(market.vsCurrency || "USD");
    const [modeEvent, setModeEvent] = useState("calc:valuation");
    const [reserve, setReserve] = useState("0");
    const [goal, setGoal] = useState("25000");
    const resultRef = useRef(null);

    const catalog = market.coins.length > 0 ? market.coins : window.CTApi.COINS;
    const ticks = (stream && stream.ticks) || {};
    const rate = market.fiatRates[currency] || 1;
    const extraVal = modeEvent === "calc:goal" ? goal : reserve;

    const onAssetsChange = (val) => {
      setAssetsText(val);
      try {
        localStorage.setItem("ct_portfolio_assets", val);
      } catch {}
    };

    const portfolio = useMemo(() => {
      const lookup = new Map();
      for (const c of catalog) {
        lookup.set(c.symbol.toLowerCase(), c);
        lookup.set(c.id.toLowerCase(), c);
        lookup.set(c.name.toLowerCase(), c);
      }

      const totals = new Map();
      const badLines = [];

      for (const rawLine of String(assetsText || "").split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line) continue;

        let coinToken = null;
        let qtyToken = null;

        let m = line.match(/^([a-zA-Zа-яА-Я0-9-]+)\s*[:=\-]?\s*([0-9]+(?:[.,][0-9]+)?)$/);
        if (m) {
          coinToken = m[1];
          qtyToken = m[2];
        } else {
          m = line.match(/^([0-9]+(?:[.,][0-9]+)?)\s*([a-zA-Zа-яА-Я0-9-]+)$/);
          if (m) {
            qtyToken = m[1];
            coinToken = m[2];
          }
        }

        if (!coinToken || !qtyToken) {
          badLines.push(line);
          continue;
        }

        const coin = lookup.get(coinToken.toLowerCase());
        const qty = Number(qtyToken.replace(",", "."));
        if (!coin || !Number.isFinite(qty) || qty < 0) {
          badLines.push(line);
          continue;
        }

        const prevQty = totals.get(coin.id) ? totals.get(coin.id).amount : 0;
        totals.set(coin.id, { coin, amount: prevQty + qty });
      }

      const items = [];
      let coinsTotalUsd = 0;

      totals.forEach(({ coin, amount }) => {
        const livePrice = ticks[coin.id] ? ticks[coin.id].price : coin.price;
        const valueUsd = amount * livePrice;
        coinsTotalUsd += valueUsd;
        items.push({ coin, amount, livePrice, valueUsd });
      });

      items.sort((a, b) => b.valueUsd - a.valueUsd);
      for (const item of items) {
        item.sharePct = coinsTotalUsd > 0 ? (item.valueUsd / coinsTotalUsd) * 100 : 0;
      }

      return { items, coinsTotalUsd, badLines };
    }, [assetsText, catalog, ticks]);

    useEffect(() => {
      if (resultRef.current) {
        document.dispatchEvent(
          new CustomEvent(modeEvent, {
            detail: {
              coinsTotalUsd: portfolio.coinsTotalUsd,
              extraAmount: extraVal,
              rate,
              currency,
              targetEl: resultRef.current
            }
          })
        );
      }
    }, [portfolio.coinsTotalUsd, extraVal, rate, currency, modeEvent]);

    return (
      <aside className="card" aria-label="Калькулятор криптопортфеля">
        <h2 className="section-heading">Калькулятор криптопортфеля</h2>
        <form onSubmit={(e) => e.preventDefault()}>
          <div className="form-group">
            <div className="portfolio-label-row">
              <label htmlFor="portfolio-assets-textarea">Активи портфеля (тікер та кількість):</label>
              <div className="portfolio-quick-actions">
                <button
                  type="button"
                  className="portfolio-quick-btn"
                  onClick={() => onAssetsChange(DEMO_ASSETS)}
                >
                  Приклад
                </button>
                <button
                  type="button"
                  className="portfolio-quick-btn"
                  onClick={() => onAssetsChange("")}
                >
                  Очистити
                </button>
              </div>
            </div>
            <textarea
              id="portfolio-assets-textarea"
              className="portfolio-textarea"
              rows={3}
              placeholder={"BTC 0.15\nETH 1.8\nSOL 12"}
              value={assetsText}
              onChange={(e) => onAssetsChange(e.target.value)}
            />
            {portfolio.badLines.length > 0 && (
              <div className="portfolio-warn">Не розпізнано: {portfolio.badLines.join(", ")}</div>
            )}
          </div>

          <div className="portfolio-two-inputs">
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label htmlFor="portfolio-currency-select">Валюта:</label>
              <select
                id="portfolio-currency-select"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
              >
                <option value="USD">USD ($)</option>
                <option value="UAH">UAH (₴)</option>
                <option value="EUR">EUR (€)</option>
              </select>
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label htmlFor="portfolio-extra-input">
                {modeEvent === "calc:goal" ? `Ціль (${currency}):` : `Резерв кешу (${currency}):`}
              </label>
              <input
                id="portfolio-extra-input"
                type="number"
                step="any"
                min="0"
                data-calc-amount="true"
                value={extraVal}
                onChange={(e) =>
                  modeEvent === "calc:goal" ? setGoal(e.target.value) : setReserve(e.target.value)
                }
              />
            </div>
          </div>

          <div
            id="calc-amount-hint"
            style={{ display: "none", color: "var(--down-color)", fontSize: "0.8rem", marginTop: "6px" }}
          />

          <div className="mode-selector-group" style={{ marginTop: "12px" }}>
            {[
              { ev: "calc:valuation", label: "Оцінка портфеля" },
              { ev: "calc:goal", label: "Прогрес до цілі" }
            ].map((m) => (
              <label key={m.ev} className="mode-radio-label">
                <input
                  type="radio"
                  name="calcMode"
                  checked={modeEvent === m.ev}
                  onChange={() => setModeEvent(m.ev)}
                />
                <span>{m.label}</span>
              </label>
            ))}
          </div>

          {portfolio.items.length > 0 && (
            <div className="portfolio-breakdown">
              {portfolio.items.map((item) => (
                <div key={item.coin.id} className="portfolio-item-row">
                  <div className="portfolio-item-left">
                    <img src={item.coin.icon} alt={item.coin.symbol} width={18} height={18} />
                    <strong>{item.coin.symbol}</strong>
                    <span className="portfolio-item-qty">{`× ${item.amount}`}</span>
                  </div>
                  <div className="portfolio-item-right">
                    <span>{formatMoney(item.valueUsd, currency, market.fiatRates)}</span>
                    <span className="portfolio-share-pill">{`${item.sharePct.toFixed(1)}%`}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="converter-output" style={{ marginBottom: "0" }}>
            <span className="converter-output-label">
              {modeEvent === "calc:goal" ? "Прогрес цілі:" : "Загальна вартість:"}
            </span>
            <span ref={resultRef} className="converter-output-val">
              —
            </span>
          </div>
        </form>
      </aside>
    );
  }

  function WatchlistBox({ watchlist, auth }) {
    const [symbol, setSymbol] = useState("BTC");
    const [targetPrice, setTargetPrice] = useState("");
    const [note, setNote] = useState("");

    useEffect(() => {
      window.CTApi.loadWatchlist();
    }, []);

    const isAdmin = auth.session && auth.session.role === "Адміністратор";

    const addItem = async (e) => {
      e.preventDefault();
      const coin = window.CTApi.COINS.find((c) => c.symbol === symbol);
      const ok = await window.CTApi.addWatchItem({
        symbol,
        name: coin ? coin.name : symbol,
        targetPriceUsd: Number(targetPrice),
        note
      });
      if (ok) {
        setTargetPrice("");
        setNote("");
      }
    };

    return (
      <section className="card" style={{ marginTop: "24px" }} aria-labelledby="watchlist-heading">
        <div className="section-heading">
          <span id="watchlist-heading">Цільові рівні монет</span>
          <button
            type="button"
            className="btn btn-ghost btn-xs"
            disabled={watchlist.isLoading}
            onClick={() => window.CTApi.loadWatchlist()}
          >
            ↻ Оновити список
          </button>
        </div>

        <ErrorBox message={watchlist.error} onRetry={() => window.CTApi.loadWatchlist()} />

        {auth.session && (
          <form onSubmit={addItem} className="watchlist-form">
            <select aria-label="Вибір монети" value={symbol} onChange={(e) => setSymbol(e.target.value)}>
              {window.CTApi.COINS.map((c) => (
                <option key={c.id} value={c.symbol}>
                  {c.symbol} — {c.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              step="any"
              min="0.0001"
              placeholder="Цільова ціна ($)"
              value={targetPrice}
              onChange={(e) => setTargetPrice(e.target.value)}
              required
            />
            <input
              type="text"
              placeholder="Примітка (напр. фіксація прибутку)"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <button type="submit" className="btn btn-primary btn-xs" disabled={watchlist.isLoading}>
              + Додати ціль
            </button>
          </form>
        )}

        <div className="table-scroll">
          <table className="cmc-table">
            <thead>
              <tr>
                <th>Актив</th>
                <th>Цільова ціна (USD)</th>
                <th>Примітка</th>
                <th>Додав</th>
                {isAdmin && <th>Дія</th>}
              </tr>
            </thead>
            <tbody>
              {watchlist.items.length === 0 && (
                <tr>
                  <td colSpan={isAdmin ? 5 : 4} style={{ textAlign: "center", color: "var(--text-muted)", padding: "18px" }}>
                    Список цільових рівнів порожній. Додайте першу ціль вище.
                  </td>
                </tr>
              )}
              {watchlist.items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <strong>{item.name}</strong> <span className="ticker-muted">{item.symbol}</span>
                  </td>
                  <td>
                    <strong>{formatMoney(item.targetPriceUsd, "USD")}</strong>
                  </td>
                  <td>{item.note}</td>
                  <td>{item.addedBy}</td>
                  {isAdmin && (
                    <td>
                      <button
                        type="button"
                        className="btn btn-danger btn-xs"
                        onClick={() => window.CTApi.deleteWatchItem(item.id)}
                      >
                        Видалити
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    );
  }

  function LocationBar({ geo }) {
    return (
      <section className="geo-bar">
        <div className="geo-info">
          <span className="geo-tag">Geolocation</span>
          <span>
            Регіон: <strong>{geo.regionName}</strong>
          </span>
          {geo.errorMsg && (
            <span style={{ color: "#f59e0b", fontSize: "0.82rem" }}>{`(${geo.errorMsg})`}</span>
          )}
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-xs"
          disabled={geo.status === "loading"}
          onClick={() => window.CTApi.findLocation()}
        >
          {geo.status === "loading" ? "Визначення..." : "Визначити локацію"}
        </button>
      </section>
    );
  }

  function SummaryCards({ market, stream }) {
    const coins = market.coins;
    const btc = coins.find((c) => c.id === "bitcoin") || window.CTApi.COINS[0];
    const btcTick = stream.ticks.bitcoin;
    const btcPrice = btcTick ? btcTick.price : btc.price;
    const btcChange = btcTick && btcTick.change24h !== undefined ? btcTick.change24h : btc.change24h;

    const topGainer = useMemo(() => {
      const list = coins && coins.length > 0 ? coins : window.CTApi.COINS;
      return [...list].sort((a, b) => {
        const chgA = stream.ticks[a.id] && stream.ticks[a.id].change24h !== undefined ? stream.ticks[a.id].change24h : a.change24h;
        const chgB = stream.ticks[b.id] && stream.ticks[b.id].change24h !== undefined ? stream.ticks[b.id].change24h : b.change24h;
        return chgB - chgA;
      })[0];
    }, [coins, stream.ticks]);

    const gainerTick = stream.ticks[topGainer.id];
    const gainerPrice = gainerTick ? gainerTick.price : topGainer.price;
    const gainerChange = gainerTick && gainerTick.change24h !== undefined ? gainerTick.change24h : topGainer.change24h;

    return (
      <section className="three-cards-grid">
        <div className="stat-card">
          <div className="stat-card-top">
            <span>Лідер капіталізації</span>
            <span className="trend-pill" data-trend={btcChange >= 0 ? "up" : "down"}>
              {`${btcChange >= 0 ? "▲" : "▼"} ${Math.abs(btcChange).toFixed(2)}%`}
            </span>
          </div>
          <div className="stat-card-value">Bitcoin (BTC)</div>
          <div className="stat-card-sub">
            {`Поточна ціна: ${btcPrice > 0 ? formatMoney(btcPrice, market.vsCurrency, market.fiatRates) : "Оновлення..."}`}
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-card-top">
            <span>Лідер зростання (24 години)</span>
            <span className="trend-pill" data-trend={gainerChange >= 0 ? "up" : "down"}>
              {`${gainerChange >= 0 ? "▲" : "▼"} ${Math.abs(gainerChange).toFixed(2)}%`}
            </span>
          </div>
          <div className="stat-card-value">{`${topGainer.name} (${topGainer.symbol})`}</div>
          <div className="stat-card-sub">
            {`Поточна ціна: ${gainerPrice > 0 ? formatMoney(gainerPrice, market.vsCurrency, market.fiatRates) : "Оновлення..."}`}
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-card-top">
            <span>Домінування Bitcoin</span>
          </div>
          <div className="stat-card-value">{`${Number(market.globalStats.btcDominance).toFixed(1)}%`}</div>
          <div className="stat-card-sub">
            {`Загальна капіталізація: ${formatCompact(market.globalStats.totalMcapUsd, market.vsCurrency, market.fiatRates)}`}
          </div>
        </div>
      </section>
    );
  }

  function MarketTable({ market, stream, dispatch }) {
    const filtered = useMemo(() => {
      const q = market.searchQuery.trim().toLowerCase();
      const list = market.coins.filter((c) => c.name.toLowerCase().includes(q) || c.symbol.toLowerCase().includes(q));
      list.sort((a, b) => {
        const tickA = stream.ticks[a.id];
        const tickB = stream.ticks[b.id];
        const priceA = tickA ? tickA.price : a.price;
        const priceB = tickB ? tickB.price : b.price;
        const chgA = tickA && tickA.change24h !== undefined ? tickA.change24h : a.change24h;
        const chgB = tickB && tickB.change24h !== undefined ? tickB.change24h : b.change24h;
        const mcapA = priceA > 0 && a.circ ? priceA * a.circ : a.mcap;
        const mcapB = priceB > 0 && b.circ ? priceB * b.circ : b.mcap;
        const valA = market.sortBy === "price" ? priceA : market.sortBy === "change" ? chgA : mcapA;
        const valB = market.sortBy === "price" ? priceB : market.sortBy === "change" ? chgB : mcapB;
        return market.sortAsc ? valA - valB : valB - valA;
      });
      return list;
    }, [market.coins, market.searchQuery, market.sortBy, market.sortAsc, stream.ticks]);

    const sortOptions = [
      { key: "mcap", label: "За капіталізацією" },
      { key: "price", label: "За ціною" },
      { key: "change", label: "За зміною (24 години)" }
    ];

    return (
      <section className="card">
        <Loader active={market.isLoading} text="Оновлення котирувань..." />
        <div className="section-heading">
          <span>Рейтинг криптовалют за ринковою капіталізацією</span>
          <div className="toolbar-group">
            <button type="button" className="btn btn-ghost btn-xs" onClick={() => dispatch({ type: "STREAM_TOGGLE" })}>
              {stream.enabled ? "Стрім: УВІМК" : "Стрім: ВИМК"}
            </button>
            <button type="button" className="btn btn-primary btn-xs" onClick={() => window.CTApi.loadMarket(1, false)}>
              ↻ Оновити
            </button>
          </div>
        </div>

        <ErrorBox message={market.error} onRetry={() => window.CTApi.loadMarket(1, false)} />

        <div className="table-toolbar">
          <div className="toolbar-group">
            <input
              type="text"
              className="table-search"
              placeholder="Пошук (BTC, ETH, SOL...)"
              value={market.searchQuery}
              onChange={(e) => dispatch({ type: "MARKET_SET_SEARCH", payload: e.target.value })}
            />
            <div className="currency-pill-bar">
              {["USD", "UAH", "EUR"].map((curr) => (
                <button
                  key={curr}
                  type="button"
                  className={`curr-pill ${market.vsCurrency === curr ? "active" : ""}`}
                  onClick={() => dispatch({ type: "MARKET_SET_CURRENCY", payload: curr })}
                >
                  {curr}
                </button>
              ))}
            </div>
          </div>

          <div className="toolbar-group">
            {sortOptions.map((opt) => {
              const isActive = market.sortBy === opt.key;
              const arrow = isActive ? (market.sortAsc ? " ↓" : " ↑") : "";
              return (
                <button
                  key={opt.key}
                  type="button"
                  className={`btn btn-xs ${isActive ? "btn-primary" : "btn-ghost"}`}
                  onClick={() => dispatch({ type: "MARKET_SET_SORT", payload: opt.key })}
                >
                  {opt.label + arrow}
                </button>
              );
            })}
          </div>
        </div>

        <div className="table-scroll">
          <table className="cmc-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Монета</th>
                <th>{`Ціна (${market.vsCurrency})`}</th>
                <th>Зміна (24 години)</th>
                <th>Капіталізація</th>
                <th>Аналітика</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((coin, index) => {
                const tick = stream.ticks[coin.id];
                const livePrice = tick ? tick.price : coin.price;
                const liveChange = tick && tick.change24h !== undefined ? tick.change24h : coin.change24h;
                const liveMcap = livePrice > 0 && coin.circ ? livePrice * coin.circ : coin.mcap;
                const tickClass = tick ? (tick.dir === "up" ? "tick-up" : "tick-down") : "";
                const isUp = liveChange >= 0;

                return (
                  <tr key={coin.id}>
                    <th scope="row">{String(index + 1)}</th>
                    <td>
                      <Link to={`/coin?coin=${coin.id}`} className="asset-cell" style={{ color: "inherit" }}>
                        <img src={coin.icon} alt={coin.name} width={28} height={28} />
                        <span>
                          <strong>{coin.name}</strong>
                          <span className="ticker-muted">{coin.symbol}</span>
                        </span>
                      </Link>
                    </td>
                    <td>
                      <strong
                        key={tick ? `${coin.id}-${tick.seq}` : coin.id}
                        className={`price-cell-badge ${tickClass}`}
                      >
                        {livePrice > 0 ? formatMoney(livePrice, market.vsCurrency, market.fiatRates) : "Оновлення..."}
                      </strong>
                    </td>
                    <td>
                      <span className="trend-pill" data-trend={isUp ? "up" : "down"}>
                        {`${isUp ? "▲" : "▼"} ${Math.abs(liveChange).toFixed(2)}%`}
                      </span>
                    </td>
                    <td>{liveMcap > 0 ? formatCompact(liveMcap, market.vsCurrency, market.fiatRates) : "—"}</td>
                    <td>
                      <Link to={`/coin?coin=${coin.id}`} className="btn btn-ghost btn-xs">
                        Графік →
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {market.hasMore && (
          <div className="infinite-footer">
            <span style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
              {`Показано активів: ${market.coins.length}`}
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              disabled={market.isLoadingMore}
              onClick={() => window.CTApi.loadMarket(market.page + 1, true)}
            >
              {market.isLoadingMore ? "Завантаження..." : "+ Показати більше монет"}
            </button>
          </div>
        )}
      </section>
    );
  }

  function CoinPage({ state }) {
    const { search } = useRouter();
    const { market, stream, chart } = state;
    const [hoverPoint, setHoverPoint] = useState(null);
    const svgRef = useRef(null);

    const catalog = market.coins.length > 0 ? market.coins : window.CTApi.COINS;
    const queryCoin = new URLSearchParams(search).get("coin");
    const coinId = catalog.some((c) => c.id === queryCoin) ? queryCoin : "bitcoin";
    const coin = catalog.find((c) => c.id === coinId) || catalog[0];

    const tick = stream.ticks[coin.id];
    const livePrice = tick ? tick.price : coin.price;
    const liveChange = tick && tick.change24h !== undefined ? tick.change24h : coin.change24h;
    const liveMcap = livePrice > 0 && coin.circ ? livePrice * coin.circ : coin.mcap;
    const liveVol = tick && tick.vol !== undefined && tick.vol > 0 ? tick.vol : coin.vol;
    const tickClass = tick ? (tick.dir === "up" ? "tick-up" : "tick-down") : "";

    useEffect(() => {
      window.CTApi.loadChart(coinId, chart.days || "7");
    }, [coinId]);

    const chartData = useMemo(() => {
      const rawPts = chart.series;
      if (!rawPts || rawPts.length < 2) return null;
      const pts = livePrice > 0
        ? rawPts.map((pt, idx) => (idx === rawPts.length - 1 ? { ...pt, price: livePrice } : pt))
        : rawPts;
      const padLeft = 68, padRight = 24, padTop = 26, padBottom = 38;
      const plotW = 720 - padLeft - padRight, plotH = 270 - padTop - padBottom;
      const prices = pts.map((d) => d.price);
      const minVal = Math.min(...prices), maxVal = Math.max(...prices);
      const range = maxVal - minVal || maxVal * 0.01 || 1;
      const isUp = prices[prices.length - 1] >= prices[0];
      const coords = pts.map((pt, idx) => ({
        x: Number((padLeft + (idx / (pts.length - 1)) * plotW).toFixed(1)),
        y: Number((padTop + plotH - ((pt.price - minVal) / range) * plotH).toFixed(1)),
        price: pt.price,
        label: pt.label
      }));
      const linePath = coords.map((p, i) => `${i === 0 ? "M" : "L"}${p.x} ${p.y}`).join(" ");
      return { padLeft, padTop, plotH, minVal, range, isUp, coords, linePath };
    }, [chart.series, livePrice]);

    const onChartMove = (e) => {
      if (!chartData || !svgRef.current) return;
      const rect = svgRef.current.getBoundingClientRect();
      if (!rect.width) return;
      const svgX = ((e.clientX - rect.left) / rect.width) * 720;
      if (svgX < 62 || svgX > 702) {
        setHoverPoint(null);
        return;
      }
      let best = chartData.coords[0];
      let minDist = Math.abs(best.x - svgX);
      for (let i = 1; i < chartData.coords.length; i++) {
        const d = Math.abs(chartData.coords[i].x - svgX);
        if (d < minDist) {
          minDist = d;
          best = chartData.coords[i];
        }
      }
      setHoverPoint({
        ...best,
        pxLeft: Math.max(8, Math.min(rect.width - 175, (best.x / 720) * rect.width - 65)),
        pxTop: Math.max(8, Math.min(rect.height - 46, (best.y / 270) * rect.height - 38))
      });
    };

    const pctCirc = coin.maxSupply ? Math.min(100, (coin.circ / coin.maxSupply) * 100) : 100;

    return (
      <div>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "12px", marginBottom: "18px" }}>
          <div style={{ fontSize: "0.86rem", color: "var(--text-muted)" }}>
            <Link to="/">Криптовалюти</Link> ›{" "}
            <strong style={{ color: "var(--text-main)" }}>{`${coin.name} (${coin.symbol})`}</strong>
          </div>
          <div className="coin-switcher">
            {catalog.slice(0, 6).map((c) => (
              <Link key={c.id} to={`/coin?coin=${c.id}`} className={`coin-switch-btn ${c.id === coin.id ? "active" : ""}`}>
                {`${c.name} (${c.symbol})`}
              </Link>
            ))}
          </div>
        </div>

        <div className="coin-layout">
          <section className="card">
            <Loader active={chart.isLoading} text={`Завантаження графіка ${coin.symbol}...`} />
            <ErrorBox message={chart.error} onRetry={() => window.CTApi.loadChart(coinId, chart.days)} />

            <div className="coin-top-bar">
              <div className="coin-title">
                <img src={coin.icon} alt={coin.name} width={38} height={38} />
                <h1>
                  {coin.name}{" "}
                  <span className="ticker-muted">{`${coin.symbol} · #${coin.rank}`}</span>
                </h1>
              </div>

              <div className="hero-price-group">
                <span
                  key={tick ? `${coin.id}-${tick.seq}` : coin.id}
                  className={`hero-price price-cell-badge ${tickClass}`}
                >
                  {formatMoney(livePrice, "USD")}
                </span>
                <span className="trend-pill" data-trend={liveChange >= 0 ? "up" : "down"}>
                  {`${liveChange >= 0 ? "▲" : "▼"} ${Math.abs(liveChange).toFixed(2)}%`}
                </span>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "14px" }}>
              <div className="timeframe-bar">
                {[
                  { d: "1", l: "1Д" },
                  { d: "7", l: "7Д" },
                  { d: "30", l: "1М" },
                  { d: "365", l: "1Р" }
                ].map((item) => (
                  <button
                    key={item.d}
                    type="button"
                    className={`tf-pill ${chart.days === item.d ? "active" : ""}`}
                    onClick={() => window.CTApi.loadChart(coinId, item.d)}
                  >
                    {item.l}
                  </button>
                ))}
              </div>
            </div>

            <figure className="chart-stage">
              {hoverPoint && (
                <div className="chart-hover-tooltip" style={{ left: `${hoverPoint.pxLeft}px`, top: `${hoverPoint.pxTop}px` }}>
                  <span>{formatMoney(hoverPoint.price, "USD")}</span>
                  <span className="tt-time">{hoverPoint.label}</span>
                </div>
              )}

              {chartData && (
                <svg
                  ref={svgRef}
                  id="live-price-svg"
                  viewBox="0 0 720 270"
                  onMouseMove={onChartMove}
                  onMouseLeave={() => setHoverPoint(null)}
                >
                  <rect width="720" height="270" rx="12" fill="#0f172a" />
                  {[0, 0.33, 0.66, 1].map((t, idx) => {
                    const val = chartData.minVal + t * chartData.range;
                    const y = chartData.padTop + chartData.plotH - t * chartData.plotH;
                    const label = val >= 1000 ? "$" + (val / 1000).toFixed(1) + "k" : formatMoney(val, "USD");
                    return (
                      <g key={idx}>
                        <line x1={chartData.padLeft} y1={y} x2={696} y2={y} stroke="#1e293b" strokeWidth="1" />
                        <text x={chartData.padLeft - 8} y={y + 4} textAnchor="end" fill="#64748b" fontSize="11">
                          {label}
                        </text>
                      </g>
                    );
                  })}
                  <path
                    d={chartData.linePath}
                    stroke={chartData.isUp ? "#38bdf8" : "#f87171"}
                    strokeWidth="2.6"
                    fill="none"
                  />
                  {hoverPoint && (
                    <circle cx={hoverPoint.x} cy={hoverPoint.y} r="5" fill="#38bdf8" stroke="#ffffff" strokeWidth="2" />
                  )}
                  <text x={chartData.padLeft} y={258} fill="#64748b" fontSize="11">
                    {chartData.coords[0].label}
                  </text>
                </svg>
              )}
            </figure>
          </section>

          <aside className="card" aria-label="Ринкові показники">
            <h2 className="section-heading">Ринкові показники</h2>
            <div className="metric-row">
              <span className="metric-name">Ринкова капіталізація</span>
              <span className="metric-val">{liveMcap > 0 ? formatCompact(liveMcap, "USD") : "—"}</span>
            </div>
            <div className="metric-row">
              <span className="metric-name">Обсяг торгів (24 години)</span>
              <span className="metric-val">{liveVol > 0 ? formatCompact(liveVol, "USD") : "—"}</span>
            </div>
            <div style={{ paddingTop: "12px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.86rem" }}>
                <span className="metric-name">В обігу</span>
                <span className="metric-val">{`${(coin.circ / 1e6).toFixed(2)}M ${coin.symbol} (${pctCirc.toFixed(1)}%)`}</span>
              </div>
              <div className="supply-track">
                <div className="supply-fill" style={{ width: `${pctCirc.toFixed(1)}%` }} />
              </div>
            </div>
          </aside>
        </div>
      </div>
    );
  }

  function Footer() {
    const { navigate } = useRouter();
    const goTo = (to) => (e) => {
      e.preventDefault();
      navigate(to);
    };

    return (
      <footer id="footer-info" role="contentinfo">
        <div className="container footer-row">
          <div>
            <img src="/assets/logo.svg" alt="CryptoTracker" width={165} height={32} useMap="#footer-logo-map" />
            <map name="footer-logo-map">
              <area shape="rect" coords="0,0,36,32" href="/" alt="Криптовалюти" onClick={goTo("/")} />
              <area shape="rect" coords="36,0,165,32" href="/coin?coin=bitcoin" alt="Аналітика монет" onClick={goTo("/coin?coin=bitcoin")} />
            </map>
          </div>
          <ol className="footer-nav-ol">
            <li>
              <Link to="/">Криптовалюти</Link>
            </li>
            <li>
              <Link to="/coin?coin=bitcoin">Аналітика монет</Link>
            </li>
            <li>
              <Link to="/auth">Кабінет / Адмін</Link>
            </li>
          </ol>
        </div>
      </footer>
    );
  }

  window.CTComponents = {
    Header,
    Footer,
    LocationBar,
    SummaryCards,
    MarketTable,
    LiveChat,
    PortfolioCalc,
    WatchlistBox,
    CoinPage
  };
})();

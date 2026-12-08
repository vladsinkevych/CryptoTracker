"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { URL } = require("url");

const React = require("./server/react-ssr-runtime");
const SSR = require("./server/ssr-components");

const { handleComments } = require("./server/api/comments-html-partial");
const { handleWatchlist } = require("./server/api/watchlist-json");
const { handleFeed } = require("./server/api/market-xml");
const { handleAudit } = require("./server/api/audit-txt");
const { handleAvatar } = require("./server/api/profile-avatar");
const { handleExport } = require("./server/api/chat-export");

const PORT = process.env.PORT || 3000;
const HOST = "0.0.0.0";
const ROOT_DIR = __dirname;
const USERS_FILE = path.join(ROOT_DIR, "data", "users.json");
const COMMENTS_FILE = path.join(ROOT_DIR, "data", "comments.txt");
const WATCHLIST_FILE = path.join(ROOT_DIR, "data", "watchlist.json");
const SESSION_FILE = path.join(ROOT_DIR, "data", "session.secret");
const SESSION_TTL = 7 * 24 * 60 * 60 * 1000;

function loadSecret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  try {
    const saved = fs.readFileSync(SESSION_FILE, "utf-8").trim();
    if (saved) return saved;
  } catch {}
  const generated = crypto.randomBytes(32).toString("hex");
  try {
    fs.writeFileSync(SESSION_FILE, generated, "utf-8");
  } catch {}
  return generated;
}

const SESSION_SECRET = loadSecret();

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".jsx": "text/babel; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8"
};

const COINS = [
  { id: "bitcoin", rank: 1, name: "Bitcoin", symbol: "BTC", pair: "BTCUSDT", icon: "/assets/btc-icon.svg", circ: 19850000, maxSupply: 21000000, refPriceUsd: 95420.15 },
  { id: "ethereum", rank: 2, name: "Ethereum", symbol: "ETH", pair: "ETHUSDT", icon: "/assets/eth-icon.svg", circ: 120520000, maxSupply: null, refPriceUsd: 3480.52 },
  { id: "solana", rank: 3, name: "Solana", symbol: "SOL", pair: "SOLUSDT", icon: "/assets/sol-icon.svg", circ: 488000000, maxSupply: null, refPriceUsd: 214.32 },
  { id: "binancecoin", rank: 5, name: "BNB", symbol: "BNB", pair: "BNBUSDT", icon: "/assets/default-coin.svg", circ: 142470000, maxSupply: 200000000, refPriceUsd: 662.41 },
  { id: "ripple", rank: 6, name: "XRP", symbol: "XRP", pair: "XRPUSDT", icon: "/assets/default-coin.svg", circ: 57800000000, maxSupply: 100000000000, refPriceUsd: 2.38 },
  { id: "cardano", rank: 7, name: "Cardano", symbol: "ADA", pair: "ADAUSDT", icon: "/assets/default-coin.svg", circ: 35200000000, maxSupply: 45000000000, refPriceUsd: 1.08 },
  { id: "avalanche-2", rank: 8, name: "Avalanche", symbol: "AVAX", pair: "AVAXUSDT", icon: "/assets/default-coin.svg", circ: 414000000, maxSupply: 715748719, refPriceUsd: 44.62 }
];

const marketCache = {
  coins: COINS.map((c) => ({
    ...c,
    price: c.refPriceUsd,
    change24h: 0,
    mcap: c.refPriceUsd * c.circ,
    vol: 0
  })),
  coinsUpdatedAt: 0,
  fiatRates: { USD: 1, UAH: 41.5, EUR: 0.92 },
  fiatUpdatedAt: 0,
  globalStats: { totalMcapUsd: 3280000000000, mcapChange24h: 0, btcDominance: 56.4 },
  globalUpdatedAt: 0,
  liveSource: "Binance Live Spot API"
};

async function fetchJson(url, timeoutMs = 5000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "CryptoTracker/2.3", Accept: "application/json" }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function updateCoins() {
  const now = Date.now();
  if (now - marketCache.coinsUpdatedAt < 1800) {
    return marketCache.coins;
  }

  let tickers = null;
  try {
    const symbolsParam = encodeURIComponent(JSON.stringify(COINS.map((c) => c.pair)));
    const data = await fetchJson(`https://api.binance.com/api/v3/ticker/24hr?symbols=${symbolsParam}`, 4500);
    if (Array.isArray(data) && data.length > 0) {
      tickers = data;
    }
  } catch {
    const settled = await Promise.allSettled(
      COINS.map((c) => fetchJson(`https://api.binance.com/api/v3/ticker/24hr?symbol=${c.pair}`, 4000))
    );
    tickers = settled.filter((r) => r.status === "fulfilled" && r.value).map((r) => r.value);
  }

  if (Array.isArray(tickers) && tickers.length > 0) {
    marketCache.coins = COINS.map((coin) => {
      const prev = marketCache.coins.find((mc) => mc.id === coin.id);
      const t = tickers.find((item) => item.symbol === coin.pair);
      if (!t || !t.lastPrice) {
        return prev || { ...coin, price: coin.refPriceUsd, change24h: 0, mcap: coin.refPriceUsd * coin.circ, vol: 0 };
      }
      const price = parseFloat(t.lastPrice);
      const change24h = parseFloat(t.priceChangePercent) || 0;
      const vol = parseFloat(t.quoteVolume) || 0;
      return {
        ...coin,
        price,
        change24h,
        mcap: price * coin.circ,
        vol
      };
    });
    marketCache.coinsUpdatedAt = Date.now();
    marketCache.liveSource = "Binance Live Spot API";
  }

  return marketCache.coins;
}

async function updateRates() {
  const now = Date.now();
  if (now - marketCache.fiatUpdatedAt < 10 * 60 * 1000) {
    return marketCache.fiatRates;
  }

  try {
    const fx = await fetchJson("https://open.er-api.com/v6/latest/USD", 4500);
    if (fx && fx.rates && fx.rates.UAH && fx.rates.EUR) {
      marketCache.fiatRates = {
        USD: 1,
        UAH: Number(fx.rates.UAH),
        EUR: Number(fx.rates.EUR)
      };
      marketCache.fiatUpdatedAt = Date.now();
      return marketCache.fiatRates;
    }
  } catch {}

  try {
    const nbu = await fetchJson("https://bank.gov.ua/NBUStatService/v1/statdirectory/exchange?json", 4500);
    if (Array.isArray(nbu)) {
      const usd = nbu.find((r) => r.cc === "USD");
      const eur = nbu.find((r) => r.cc === "EUR");
      if (usd && usd.rate && eur && eur.rate) {
        marketCache.fiatRates = {
          USD: 1,
          UAH: Number(usd.rate),
          EUR: Number(usd.rate) / Number(eur.rate)
        };
        marketCache.fiatUpdatedAt = Date.now();
      }
    }
  } catch {}

  return marketCache.fiatRates;
}

async function updateStats(liveCoins) {
  const now = Date.now();
  if (now - marketCache.globalUpdatedAt < 60 * 1000) {
    return marketCache.globalStats;
  }

  try {
    const gJson = await fetchJson("https://api.coingecko.com/api/v3/global", 4500);
    if (gJson && gJson.data) {
      const g = gJson.data;
      marketCache.globalStats = {
        totalMcapUsd: g.total_market_cap?.usd ?? marketCache.globalStats.totalMcapUsd,
        mcapChange24h: g.market_cap_change_percentage_24h_usd ?? marketCache.globalStats.mcapChange24h,
        btcDominance: g.market_cap_percentage?.btc ?? marketCache.globalStats.btcDominance
      };
      marketCache.globalUpdatedAt = Date.now();
      return marketCache.globalStats;
    }
  } catch {}

  if (Array.isArray(liveCoins) && liveCoins.length > 0) {
    const btc = liveCoins.find((c) => c.id === "bitcoin");
    const trackedMcap = liveCoins.reduce((acc, c) => acc + (c.mcap || 0), 0);
    if (btc && trackedMcap > 0) {
      const dom = marketCache.globalStats.btcDominance || 56.4;
      marketCache.globalStats = {
        totalMcapUsd: Math.round(btc.mcap / (dom / 100)),
        mcapChange24h: Number(btc.change24h.toFixed(2)),
        btcDominance: dom
      };
    }
  }

  return marketCache.globalStats;
}

async function getMarketData() {
  const [coins, fiatRates] = await Promise.all([updateCoins(), updateRates()]);
  const globalStats = await updateStats(coins);
  return {
    status: "ok",
    source: marketCache.liveSource,
    timestamp: new Date().toISOString(),
    coins,
    fiatRates,
    globalStats
  };
}

const storage = {
  readUsers() {
    try {
      const data = JSON.parse(fs.readFileSync(USERS_FILE, "utf-8"));
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  },
  writeUsers(users) {
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), "utf-8");
  },
  readComments() {
    try {
      return fs
        .readFileSync(COMMENTS_FILE, "utf-8")
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const parts = line.split("|");
          return {
            time: parts[0] || "",
            author: parts[1] || "Анонім",
            coin: parts[2] || "ALL",
            text: parts.slice(3).join("|") || ""
          };
        })
        .reverse();
    } catch {
      return [];
    }
  },
  appendComment({ author, coin, text }) {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
    const safeAuthor = String(author).replace(/[|\r\n]/g, " ").trim();
    const safeCoin = String(coin || "ALL").replace(/[^A-Z0-9]/gi, "").toUpperCase() || "ALL";
    const safeText = String(text).replace(/[|\r\n]/g, " ").trim();
    fs.appendFileSync(COMMENTS_FILE, `${stamp}|${safeAuthor}|${safeCoin}|${safeText}\n`, "utf-8");
  },
  clearComments() {
    fs.writeFileSync(COMMENTS_FILE, "", "utf-8");
  },
  readWatchlist() {
    try {
      const data = JSON.parse(fs.readFileSync(WATCHLIST_FILE, "utf-8"));
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  },
  writeWatchlist(items) {
    fs.writeFileSync(WATCHLIST_FILE, JSON.stringify(items, null, 2), "utf-8");
  }
};

function hashPassword(plain) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(plain, salt, 32).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

function verifyPassword(plain, storedHash) {
  if (!storedHash || !storedHash.startsWith("scrypt$")) return false;
  const parts = storedHash.split("$");
  if (parts.length !== 3) return false;
  const [, salt, originalHex] = parts;
  const checkHex = crypto.scryptSync(plain, salt, 32).toString("hex");
  const bufA = Buffer.from(originalHex, "hex");
  const bufB = Buffer.from(checkHex, "hex");
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

function signSession(data) {
  const jsonB64 = Buffer.from(JSON.stringify({ ...data, exp: Date.now() + SESSION_TTL }), "utf-8").toString("base64url");
  const sig = crypto.createHmac("sha256", SESSION_SECRET).update(jsonB64).digest("base64url");
  return `${jsonB64}.${sig}`;
}

function verifySession(token) {
  if (!token || typeof token !== "string" || !token.includes(".")) return null;
  const [jsonB64, sig] = token.split(".");
  const expected = crypto.createHmac("sha256", SESSION_SECRET).update(jsonB64).digest("base64url");
  const sigBuf = Buffer.from(String(sig));
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const payload = JSON.parse(Buffer.from(jsonB64, "base64url").toString("utf-8"));
    return payload && payload.exp > Date.now() ? payload : null;
  } catch {
    return null;
  }
}

function parseCookies(req) {
  const header = req.headers.cookie || "";
  const map = {};
  for (const pair of header.split(";")) {
    const idx = pair.indexOf("=");
    if (idx > 0) {
      map[pair.slice(0, idx).trim()] = decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return map;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    const maxBytes = 5 * 1024 * 1024;
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > maxBytes) {
        req.destroy();
        reject(new Error("Розмір запиту перевищує допустимий ліміт (5 МБ)."));
      }
    });
    req.on("end", () => {
      const contentType = (req.headers["content-type"] || "").toLowerCase();
      if (contentType.includes("application/json")) {
        try {
          resolve(raw ? JSON.parse(raw) : {});
        } catch (e) {
          reject(e);
        }
        return;
      }
      const params = new URLSearchParams(raw);
      const obj = {};
      for (const [k, v] of params.entries()) {
        obj[k] = v;
      }
      resolve(obj);
    });
    req.on("error", reject);
  });
}

function getContext(req, urlObj) {
  const cookies = parseCookies(req);
  const setCookies = [];

  let themeMode = cookies.ct_theme || "auto";
  const queryTheme = urlObj.searchParams.get("theme");
  if (queryTheme === "night" || queryTheme === "day" || queryTheme === "auto") {
    themeMode = queryTheme;
    setCookies.push(`ct_theme=${themeMode}; Path=/; Max-Age=2592000; SameSite=Lax`);
  }

  const now = new Date();
  const serverHour = now.getHours();
  const serverTime = now.toLocaleTimeString("uk-UA", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  });

  const effectiveTheme =
    themeMode === "auto"
      ? serverHour >= 19 || serverHour < 7
        ? "night"
        : "day"
      : themeMode;

  let currentUser = null;
  const session = verifySession(cookies.ct_session);
  if (session && session.id) {
    const dbUser = storage.readUsers().find((u) => u.id === session.id && !u.blocked);
    if (dbUser) {
      currentUser = {
        id: dbUser.id,
        name: dbUser.name,
        email: dbUser.email,
        role: dbUser.role,
        avatar: dbUser.avatar || "/assets/default-avatar.svg"
      };
    }
  }

  return {
    serverInfo: { serverTime, serverHour, themeMode, effectiveTheme },
    currentUser,
    setCookies
  };
}

function sendPage({ title, initialRoute, effectiveTheme, topHtml, authHtml, ssrState, setCookies, res }) {
  const headers = {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store"
  };
  if (setCookies && setCookies.length > 0) {
    headers["Set-Cookie"] = setCookies;
  }

  const initStateJson = JSON.stringify(ssrState).replace(/</g, "\\u003c");
  const authSlotHtml = authHtml ? `\n    <div id="ssr-auth-slot">${authHtml}</div>` : "";

  const html = `<!DOCTYPE html>
<html lang="uk" data-theme="${effectiveTheme}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title} — CryptoTracker</title>
  <link rel="stylesheet" href="/css/styles.css">
  <script crossorigin src="https://cdnjs.cloudflare.com/ajax/libs/react/18.2.0/umd/react.production.min.js"></script>
  <script crossorigin src="https://cdnjs.cloudflare.com/ajax/libs/react-dom/18.2.0/umd/react-dom.production.min.js"></script>
  <script crossorigin src="https://cdnjs.cloudflare.com/ajax/libs/redux/4.2.1/redux.min.js"></script>
  <script crossorigin src="https://cdnjs.cloudflare.com/ajax/libs/babel-standalone/7.23.6/babel.min.js"></script>
</head>
<body>
  <script>window.__SSR_STATE__ = ${initStateJson};</script>

  <div id="root" data-initial-route="${initialRoute}">
    <div id="ssr-top-slot">${topHtml || ""}</div>${authSlotHtml}
  </div>

  <script src="/js/store.js" defer></script>
  <script src="/js/api.js" defer></script>
  <script src="/js/dom-events.js" defer></script>
  <script type="text/babel" src="/js/router.jsx"></script>
  <script type="text/babel" src="/js/components.jsx"></script>
  <script type="text/babel" src="/js/app.jsx"></script>
</body>
</html>`;

  res.writeHead(200, headers);
  res.end(html);
}

function sendRedirect(res, location, cookie) {
  const headers = { Location: location };
  if (cookie) headers["Set-Cookie"] = cookie;
  res.writeHead(302, headers);
  res.end();
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const pathname = urlObj.pathname;

  try {
    const ctx = getContext(req, urlObj);

    if (pathname === "/api/partials/comments") {
      return handleComments({
        req,
        res,
        urlObj,
        storage,
        currentUser: ctx.currentUser,
        readBody
      });
    }

    if (pathname === "/api/watchlist" || pathname.startsWith("/api/watchlist/")) {
      return handleWatchlist({
        req,
        res,
        pathname,
        urlObj,
        storage,
        currentUser: ctx.currentUser,
        readBody
      });
    }

    if (pathname === "/api/market/live") {
      if (req.method !== "GET") {
        res.writeHead(405, { "Content-Type": "application/json; charset=utf-8" });
        return res.end(JSON.stringify({ status: "error", message: "Метод не дозволено" }));
      }
      const payload = await getMarketData();
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store"
      });
      return res.end(JSON.stringify(payload));
    }

    if (pathname === "/api/feed/market.xml") {
      const liveCoins = await updateCoins();
      return handleFeed({ req, res, storage, coins: liveCoins });
    }

    if (pathname === "/api/reports/audit.txt") {
      return handleAudit({ req, res, storage });
    }

    if (pathname === "/api/profile/avatar") {
      return handleAvatar({
        req,
        res,
        rootDir: ROOT_DIR,
        storage,
        currentUser: ctx.currentUser,
        readBody
      });
    }

    if (pathname === "/api/chat/export") {
      return handleExport({ req, res, storage });
    }

    if (req.method === "POST" && pathname === "/auth/register") {
      const body = await readBody(req);
      const name = (body.name || "").trim();
      const email = (body.email || "").trim().toLowerCase();
      const password = body.password || "";

      if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8) {
        return sendRedirect(res, "/auth?err=" + encodeURIComponent("Перевірте коректність ніку, email та пароля (мін. 8 символів)."));
      }

      const users = storage.readUsers();
      if (users.some((u) => u.email.toLowerCase() === email)) {
        return sendRedirect(res, "/auth?err=" + encodeURIComponent("Користувач із таким email уже зареєстрований."));
      }

      const newUser = {
        id: Date.now(),
        name,
        email,
        passwordHash: hashPassword(password),
        role: "Користувач",
        avatar: "/assets/default-avatar.svg",
        blocked: false,
        protected: false,
        createdAt: new Date().toISOString().slice(0, 16).replace("T", " ")
      };
      users.push(newUser);
      storage.writeUsers(users);

      const token = signSession({ id: newUser.id, email: newUser.email });
      return sendRedirect(
        res,
        "/auth?msg=" + encodeURIComponent(`Акаунт ${newUser.name} створено!`),
        `ct_session=${token}; Path=/; HttpOnly; Max-Age=604800; SameSite=Lax`
      );
    }

    if (req.method === "POST" && pathname === "/auth/login") {
      const body = await readBody(req);
      const email = (body.email || "").trim().toLowerCase();
      const password = body.password || "";

      if (email !== "admin" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return sendRedirect(res, "/auth?err=" + encodeURIComponent("Введіть коректну електронну пошту."));
      }

      const found = storage.readUsers().find((u) => u.email.toLowerCase() === email);
      if (!found || !verifyPassword(password, found.passwordHash)) {
        return sendRedirect(res, "/auth?err=" + encodeURIComponent("Невірна пошта або пароль."));
      }

      if (found.blocked) {
        return sendRedirect(res, "/auth?err=" + encodeURIComponent("Ваш обліковий запис заблоковано адміністратором."));
      }

      const token = signSession({ id: found.id, email: found.email });
      return sendRedirect(
        res,
        "/auth?msg=" + encodeURIComponent(`Успішний вхід: ${found.name}.`),
        `ct_session=${token}; Path=/; HttpOnly; Max-Age=604800; SameSite=Lax`
      );
    }

    if (req.method === "POST" && pathname === "/auth/logout") {
      return sendRedirect(
        res,
        "/auth?msg=" + encodeURIComponent("Ви вийшли з облікового запису."),
        "ct_session=; Path=/; HttpOnly; Max-Age=0; SameSite=Lax"
      );
    }

    if (req.method === "POST" && pathname === "/admin/user-action") {
      if (!ctx.currentUser || ctx.currentUser.role !== "Адміністратор") {
        return sendRedirect(res, "/auth?err=" + encodeURIComponent("Доступ дозволено лише адміністратору."));
      }

      const body = await readBody(req);
      const targetId = Number(body.userId);
      let users = storage.readUsers();

      if (body.action === "toggleBlock") {
        users = users.map((u) => (u.id === targetId && !u.protected ? { ...u, blocked: !u.blocked } : u));
      } else if (body.action === "delete") {
        users = users.filter((u) => u.id !== targetId || u.protected);
      }
      storage.writeUsers(users);

      return sendRedirect(res, "/auth?msg=" + encodeURIComponent("Зміни збережено у файлі data/users.json."));
    }

    const routeMap = {
      "/": "/",
      "/index.html": "/",
      "/coin": "/coin",
      "/coin.html": "/coin",
      "/auth": "/auth",
      "/auth.html": "/auth"
    };

    if (req.method === "GET" && routeMap[pathname]) {
      const route = routeMap[pathname];
      const activePage = route === "/coin" ? "coin" : route === "/auth" ? "auth" : "market";
      const pageTitles = {
        "/coin": "Аналітика монети",
        "/auth": "Кабінет користувача та Адмін-панель",
        "/": "Криптовалюти та живий ринок"
      };

      const topHtml = React.renderToString(
        React.createElement(SSR.TopBanner, {
          serverInfo: ctx.serverInfo,
          activePage
        })
      );

      const authHtml =
        route === "/auth"
          ? React.renderToString(
              React.createElement(SSR.AuthView, {
                users: storage.readUsers(),
                currentUser: ctx.currentUser,
                flashMsg: urlObj.searchParams.get("msg"),
                flashErr: urlObj.searchParams.get("err")
              })
            )
          : "";

      return sendPage({
        title: pageTitles[route],
        initialRoute: route,
        effectiveTheme: ctx.serverInfo.effectiveTheme,
        topHtml,
        authHtml,
        ssrState: { currentUser: ctx.currentUser },
        setCookies: ctx.setCookies,
        res
      });
    }

    const relPath = path.normalize(pathname).replace(/^(\.\.(\/|\\|$))+/, "");
    const filePath = path.join(ROOT_DIR, relPath);

    if (
      filePath.startsWith(ROOT_DIR) &&
      !filePath.startsWith(path.join(ROOT_DIR, "data")) &&
      !filePath.startsWith(path.join(ROOT_DIR, "server")) &&
      fs.existsSync(filePath) &&
      fs.statSync(filePath).isFile()
    ) {
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
      return fs.createReadStream(filePath).pipe(res);
    }

    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("404 — Сторінку не знайдено");
  } catch (err) {
    console.error("Server error:", err);
    res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("500 — Внутрішня помилка сервера");
  }
});

server.listen(PORT, HOST, () => {
  console.log(`CryptoTracker server started on http://localhost:${PORT}`);
});

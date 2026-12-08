"use strict";

const COIN_IDS = {
  BTC: "bitcoin",
  ETH: "ethereum",
  SOL: "solana",
  BNB: "binancecoin",
  XRP: "ripple",
  ADA: "cardano",
  AVAX: "avalanche-2"
};

function sendJson(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(JSON.stringify(data, null, 2));
}

function handleWatchlist({ req, res, pathname, urlObj, storage, currentUser, readBody }) {
  const filter = (urlObj.searchParams.get("symbol") || "").trim().toUpperCase();

  if (req.method === "GET") {
    let items = storage.readWatchlist();
    if (filter) {
      items = items.filter((item) => item.symbol === filter);
    }
    return sendJson(res, 200, {
      status: "ok",
      format: "application/json",
      timestamp: new Date().toISOString(),
      count: items.length,
      items
    });
  }

  if (req.method === "POST") {
    if (!currentUser) {
      return sendJson(res, 401, { status: "error", message: "Для додавання запису увійдіть в акаунт." });
    }
    return readBody(req)
      .then((body) => {
        const symbol = (body.symbol || "").trim().toUpperCase();
        const name = (body.name || symbol).trim();
        const targetPrice = Number(body.targetPriceUsd);
        const note = (body.note || "Цільовий рівень відстеження").trim();

        if (!symbol || !Number.isFinite(targetPrice) || targetPrice <= 0) {
          return sendJson(res, 400, {
            status: "error",
            message: "Вкажіть коректний тікер монети (symbol) та цільову ціну > 0."
          });
        }

        const items = storage.readWatchlist();
        const newItem = {
          id: Date.now(),
          coinId: COIN_IDS[symbol] || symbol.toLowerCase(),
          symbol,
          name,
          targetPriceUsd: targetPrice,
          note: note.slice(0, 140),
          addedBy: currentUser.name,
          createdAt: new Date().toISOString().slice(0, 16).replace("T", " ")
        };

        items.unshift(newItem);
        storage.writeWatchlist(items);

        return sendJson(res, 201, {
          status: "created",
          item: newItem,
          count: items.length
        });
      })
      .catch(() => sendJson(res, 400, { status: "error", message: "Некоректне тіло JSON-запиту." }));
  }

  if (req.method === "DELETE") {
    if (!currentUser || currentUser.role !== "Адміністратор") {
      return sendJson(res, 403, { status: "error", message: "Видаляти записи може лише адміністратор." });
    }
    const parts = pathname.split("/").filter(Boolean);
    const targetId = Number(parts[2] || urlObj.searchParams.get("id"));
    if (!targetId) {
      return sendJson(res, 400, { status: "error", message: "Не вказано числовий ID запису для видалення." });
    }
    const items = storage.readWatchlist();
    const filtered = items.filter((item) => item.id !== targetId);
    if (filtered.length === items.length) {
      return sendJson(res, 404, { status: "error", message: `Запис із id=${targetId} не знайдено.` });
    }
    storage.writeWatchlist(filtered);
    return sendJson(res, 200, {
      status: "deleted",
      deletedId: targetId,
      count: filtered.length
    });
  }

  return sendJson(res, 405, { status: "error", message: "Метод не дозволено" });
}

module.exports = {
  handleWatchlist
};

"use strict";

function handleAudit({ req, res, storage }) {
  if (req.method !== "GET") {
    res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end("Метод не дозволено");
  }

  const users = storage.readUsers();
  const comments = storage.readComments();
  const watchlist = storage.readWatchlist();
  const now = new Date().toLocaleString("uk-UA");

  const lines = [
    "CRYPTOTRACKER — СЕРВЕРНИЙ ТЕКСТОВИЙ ЗВІТ",
    `Час формування звіту: ${now}`,
    "",
    `1. Зареєстрованих користувачів (data/users.json): ${users.length}`,
    `2. Повідомлень у чаті спільноти (data/comments.txt): ${comments.length}`,
    `3. Цільових сигналів у портфелі (data/watchlist.json): ${watchlist.length}`,
    "",
    "Останні цільові рівні портфеля:",
    ...watchlist.map(
      (w, idx) =>
        `  [${idx + 1}] ${w.symbol} (${w.name}) -> Ціль: $${w.targetPriceUsd} | Примітка: ${w.note} (${w.addedBy})`
    ),
    "",
    "Останні повідомлення чату:",
    ...comments.slice(0, 5).map(
      (c, idx) => `  [${idx + 1}] [${c.time}] ${c.author} (${c.coin}): ${c.text}`
    )
  ];

  res.writeHead(200, {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(lines.join("\n"));
}

module.exports = {
  handleAudit
};

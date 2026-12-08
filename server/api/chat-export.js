"use strict";

function handleExport({ req, res, storage }) {
  if (req.method !== "GET") {
    res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end("Метод не дозволено");
  }

  const comments = storage.readComments().reverse();
  const lines =
    comments.length > 0
      ? comments.map((c) => `[${c.time}] [${c.coin}] ${c.author}: ${c.text}`)
      : ["(У чаті поки немає повідомлень)"];

  res.writeHead(200, {
    "Content-Type": "text/plain; charset=utf-8",
    "Content-Disposition": 'attachment; filename="cryptotracker_chat_history.txt"',
    "Cache-Control": "no-store"
  });
  res.end(lines.join("\r\n"));
}

module.exports = {
  handleExport
};

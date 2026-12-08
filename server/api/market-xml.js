"use strict";

function escapeXml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function handleFeed({ req, res, storage, coins }) {
  if (req.method !== "GET") {
    res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end("Метод не дозволено");
  }

  const watchlist = storage.readWatchlist();
  const comments = storage.readComments();

  const rowsXml = coins
    .map((coin) => {
      const watch = watchlist.find((w) => w.symbol === coin.symbol);
      return `  <asset id="${escapeXml(coin.id)}" symbol="${escapeXml(coin.symbol)}">
    <name>${escapeXml(coin.name)}</name>
    <referencePriceUsd>${coin.price ?? coin.refPriceUsd}</referencePriceUsd>
    <watchlistTargetUsd>${watch ? watch.targetPriceUsd : "none"}</watchlistTargetUsd>
  </asset>`;
    })
    .join("\n");

  const xmlBody = `<?xml version="1.0" encoding="UTF-8"?>
<cryptoTrackerFeed generatedAt="${escapeXml(new Date().toISOString())}" source="Node.js REST API">
  <summary>
    <trackedAssetsCount>${coins.length}</trackedAssetsCount>
    <totalCommentsCount>${comments.length}</totalCommentsCount>
    <watchlistAlertsCount>${watchlist.length}</watchlistAlertsCount>
  </summary>
  <assets>
${rowsXml}
  </assets>
</cryptoTrackerFeed>
`;

  res.writeHead(200, {
    "Content-Type": "application/xml; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(xmlBody);
}

module.exports = {
  handleFeed
};

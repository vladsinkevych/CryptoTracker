"use strict";

const React = require("../react-ssr-runtime");
const h = React.createElement;

const NICK_COLORS = ["#38bdf8", "#34d399", "#f472b6", "#fbbf24", "#a78bfa", "#fb923c", "#2dd4bf"];

function getNickColor(author) {
  const str = String(author || "User");
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return NICK_COLORS[hash % NICK_COLORS.length];
}

function shortTime(timeStr) {
  const parts = String(timeStr || "").trim().split(" ");
  return parts.length > 1 ? parts[1] : parts[0] || "щойно";
}

function getAvatars(users) {
  const map = {};
  for (const u of users || []) {
    if (u && u.name) {
      map[u.name] = u.avatar || "/assets/default-avatar.svg";
    }
  }
  return map;
}

function ChatList({ items, page, totalPages, totalCount, avatars, notice }) {
  const noticeEl = notice ? h("div", { className: "chat-notice" }, notice) : null;
  const wrapProps = {
    className: "chat-chunk",
    "data-page": String(page),
    "data-total-pages": String(totalPages),
    "data-total-count": String(totalCount)
  };

  if (!items || items.length === 0) {
    return h("div", wrapProps, noticeEl, h("div", { className: "chat-empty" }, "У чаті поки немає повідомлень."));
  }

  const ordered = [...items].reverse();

  return h(
    "div",
    wrapProps,
    noticeEl,
    ordered.map((c, idx) =>
      h(
        "div",
        { key: `${page}-${idx}`, className: "chat-line" },
        h("img", {
          src: (avatars && avatars[c.author]) || "/assets/default-avatar.svg",
          alt: c.author,
          className: "chat-avatar"
        }),
        h("span", { className: "chat-time" }, shortTime(c.time)),
        h("span", { className: "chat-coin-tag" }, c.coin || "ALL"),
        h("span", { className: "chat-author", style: { color: getNickColor(c.author) } }, c.author),
        h("span", { className: "chat-colon" }, ": "),
        h("span", { className: "chat-msg-text" }, c.text)
      )
    )
  );
}

function parseMute(text) {
  const match = text.match(/^\/mute\s+(.+?)\s+(\d+(?:[.,]\d+)?)\s*(s|sec|с|сек|m|min|м|хв|h|hr|г|год|d|д)?$/i);
  if (!match) {
    return { error: "Невірний формат команди: /mute [нік] [час у хвилинах]." };
  }

  const targetName = match[1].trim().replace(/^@/, "");
  const amount = parseFloat(match[2].replace(",", "."));
  const unit = (match[3] || "m").toLowerCase();

  if (!targetName) return { error: "Вкажіть нік користувача для муту." };
  if (!Number.isFinite(amount) || amount <= 0) {
    return { error: "Час муту має бути додатним числом більшим за 0." };
  }

  let unitMs = 60 * 1000;
  let label = `${amount} хв.`;
  if (["s", "sec", "с", "сек"].includes(unit)) {
    unitMs = 1000;
    label = `${amount} сек.`;
  } else if (["h", "hr", "г", "год"].includes(unit)) {
    unitMs = 3600 * 1000;
    label = `${amount} год.`;
  } else if (["d", "д"].includes(unit)) {
    unitMs = 86400 * 1000;
    label = `${amount} дн.`;
  }

  return { targetName, durationMs: Math.round(amount * unitMs), label };
}

function parseUnmute(text) {
  const match = text.match(/^\/unmute\s+(.+)$/i);
  if (!match) return { error: "Невірний формат команди: /unmute [нік]." };
  const targetName = match[1].trim().replace(/^@/, "");
  if (!targetName) return { error: "Вкажіть нік користувача для зняття муту." };
  return { targetName };
}

function handleComments({ req, res, urlObj, storage, currentUser, readBody }) {
  const avatars = getAvatars(storage.readUsers());

  if (req.method === "GET") {
    const perPage = Math.max(1, Math.min(20, parseInt(urlObj.searchParams.get("limit") || "4", 10) || 4));
    const all = storage.readComments();
    const totalPages = Math.max(1, Math.ceil(all.length / perPage));
    const page = Math.max(1, Math.min(totalPages, parseInt(urlObj.searchParams.get("page") || "1", 10) || 1));
    const items = all.slice((page - 1) * perPage, page * perPage);

    const html = React.renderToString(
      React.createElement(ChatList, { items, page, totalPages, totalCount: all.length, avatars })
    );

    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "X-Current-Page": String(page),
      "X-Total-Pages": String(totalPages),
      "X-Total-Count": String(all.length),
      "Cache-Control": "no-store"
    });
    return res.end(html);
  }

  if (req.method === "POST") {
    if (!currentUser) {
      res.writeHead(401, { "Content-Type": "text/html; charset=utf-8" });
      return res.end('<div class="chat-err">Для надсилання повідомлень увійдіть в акаунт або зареєструйтеся.</div>');
    }

    return readBody(req)
      .then((body) => {
        const text = (body.text || "").trim();
        const coin = (body.coin || "ALL").trim().toUpperCase();
        const users = storage.readUsers();
        const dbUser = users.find((u) => u.id === currentUser.id);

        if (!dbUser || dbUser.blocked) {
          res.writeHead(403, { "Content-Type": "text/html; charset=utf-8" });
          return res.end('<div class="chat-err">Ваш обліковий запис заблоковано.</div>');
        }

        const isAdmin = dbUser.role === "Адміністратор";
        let notice = null;

        if (text.startsWith("/")) {
          if (!isAdmin) {
            res.writeHead(403, { "Content-Type": "text/html; charset=utf-8" });
            return res.end('<div class="chat-err">Команди /clear, /mute та /unmute доступні лише адміністратору.</div>');
          }

          if (/^\/clear(?:\s+.*)?$/i.test(text)) {
            storage.clearComments();
            const html = React.renderToString(
              React.createElement(ChatList, {
                items: [],
                page: 1,
                totalPages: 1,
                totalCount: 0,
                avatars,
                notice: "Чат очищено адміністратором."
              })
            );
            res.writeHead(200, {
              "Content-Type": "text/html; charset=utf-8",
              "X-Current-Page": "1",
              "X-Total-Pages": "1",
              "X-Total-Count": "0"
            });
            return res.end(html);
          }

          if (/^\/mute(?:\s|$)/i.test(text)) {
            const parsed = parseMute(text);
            if (parsed.error) {
              res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
              return res.end(React.renderToString(React.createElement("div", { className: "chat-err" }, parsed.error)));
            }

            const target = users.find(
              (u) =>
                u.name.toLowerCase() === parsed.targetName.toLowerCase() ||
                u.email.toLowerCase() === parsed.targetName.toLowerCase()
            );

            if (!target) {
              res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
              return res.end(
                React.renderToString(React.createElement("div", { className: "chat-err" }, `Користувача «${parsed.targetName}» не знайдено.`))
              );
            }

            if (target.protected || target.role === "Адміністратор") {
              res.writeHead(403, { "Content-Type": "text/html; charset=utf-8" });
              return res.end('<div class="chat-err">Неможливо замутити адміністратора.</div>');
            }

            const mutedUntil = Date.now() + parsed.durationMs;
            storage.writeUsers(users.map((u) => (u.id === target.id ? { ...u, mutedUntil } : u)));

            const untilTime = new Date(mutedUntil).toLocaleTimeString("uk-UA", {
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit"
            });
            notice = `Користувача ${target.name} замучено на ${parsed.label} (до ${untilTime}).`;
          } else if (/^\/unmute(?:\s|$)/i.test(text)) {
            const parsed = parseUnmute(text);
            if (parsed.error) {
              res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
              return res.end(React.renderToString(React.createElement("div", { className: "chat-err" }, parsed.error)));
            }

            const target = users.find(
              (u) =>
                u.name.toLowerCase() === parsed.targetName.toLowerCase() ||
                u.email.toLowerCase() === parsed.targetName.toLowerCase()
            );

            if (!target) {
              res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
              return res.end(
                React.renderToString(React.createElement("div", { className: "chat-err" }, `Користувача «${parsed.targetName}» не знайдено.`))
              );
            }

            const wasMuted = target.mutedUntil && Number(target.mutedUntil) > Date.now();
            storage.writeUsers(
              users.map((u) => {
                if (u.id !== target.id) return u;
                const copy = { ...u };
                delete copy.mutedUntil;
                return copy;
              })
            );

            notice = wasMuted
              ? `Мут з користувача ${target.name} знято.`
              : `Користувач ${target.name} не перебуває в муті.`;
          } else {
            res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
            return res.end(
              '<div class="chat-err">Невідома команда. Доступні команди адміна: /clear, /mute [нік] [час], /unmute [нік].</div>'
            );
          }
        } else {
          if (dbUser.mutedUntil && Number(dbUser.mutedUntil) > Date.now()) {
            const leftSec = Math.ceil((Number(dbUser.mutedUntil) - Date.now()) / 1000);
            const mins = Math.floor(leftSec / 60);
            const secs = leftSec % 60;
            const leftStr = mins > 0 ? `${mins} хв ${secs} с` : `${secs} с`;
            const untilStr = new Date(Number(dbUser.mutedUntil)).toLocaleTimeString("uk-UA", {
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit"
            });
            res.writeHead(403, { "Content-Type": "text/html; charset=utf-8" });
            return res.end(
              `<div class="chat-err">Вам видано мут у чаті до ${untilStr} (залишилось ${leftStr}).</div>`
            );
          }

          if (text.length < 2) {
            res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
            return res.end('<div class="chat-err">Повідомлення занадто коротке (мін. 2 символи).</div>');
          }

          storage.appendComment({ author: dbUser.name, coin, text });
        }

        const all = storage.readComments();
        const perPage = 4;
        const totalPages = Math.max(1, Math.ceil(all.length / perPage));
        const items = all.slice(0, perPage);

        const html = React.renderToString(
          React.createElement(ChatList, {
            items,
            page: 1,
            totalPages,
            totalCount: all.length,
            avatars,
            notice
          })
        );

        res.writeHead(201, {
          "Content-Type": "text/html; charset=utf-8",
          "X-Current-Page": "1",
          "X-Total-Pages": String(totalPages),
          "X-Total-Count": String(all.length)
        });
        return res.end(html);
      })
      .catch(() => {
        res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
        res.end('<div class="chat-err">Помилка надсилання повідомлення.</div>');
      });
  }

  res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("Метод не дозволено");
}

module.exports = {
  handleComments
};

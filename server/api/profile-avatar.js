"use strict";

const fs = require("fs");
const path = require("path");

function sendJson(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(JSON.stringify(data, null, 2));
}

function handleAvatar({ req, res, rootDir, storage, currentUser, readBody }) {
  if (req.method !== "POST") {
    return sendJson(res, 405, { status: "error", message: "Метод не дозволено" });
  }

  if (!currentUser) {
    return sendJson(res, 401, {
      status: "error",
      message: "Щоб змінити аватарку, увійдіть в обліковий запис."
    });
  }

  return readBody(req)
    .then((body) => {
      const rawImg = body && typeof body.image === "string" ? body.image : "";
      const match = rawImg.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
      if (!match) {
        return sendJson(res, 400, {
          status: "error",
          message: "Непідтримуваний формат файлу. Дозволено лише PNG, JPG або WEBP."
        });
      }

      const ext = match[1] === "jpeg" ? "jpg" : match[1];
      const buffer = Buffer.from(match[2], "base64");

      if (!buffer.length || buffer.length > 3 * 1024 * 1024) {
        return sendJson(res, 400, {
          status: "error",
          message: "Розмір зображення має бути до 3 МБ."
        });
      }

      const avatarsDir = path.join(rootDir, "assets", "avatars");
      fs.mkdirSync(avatarsDir, { recursive: true });

      for (const oldExt of ["png", "jpg", "webp"]) {
        const oldFile = path.join(avatarsDir, `user_${currentUser.id}.${oldExt}`);
        if (fs.existsSync(oldFile)) {
          try {
            fs.unlinkSync(oldFile);
          } catch {}
        }
      }

      const fileName = `user_${currentUser.id}.${ext}`;
      fs.writeFileSync(path.join(avatarsDir, fileName), buffer);
      const avatarUrl = `/assets/avatars/${fileName}`;

      const users = storage.readUsers();
      storage.writeUsers(users.map((u) => (u.id === currentUser.id ? { ...u, avatar: avatarUrl } : u)));

      return sendJson(res, 200, {
        status: "ok",
        avatarUrl,
        message: "Аватарку профілю успішно оновлено."
      });
    })
    .catch((err) => {
      return sendJson(res, 400, {
        status: "error",
        message: (err && err.message) || "Помилка завантаження зображення."
      });
    });
}

module.exports = {
  handleAvatar
};

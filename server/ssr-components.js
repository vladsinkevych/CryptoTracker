"use strict";

const React = require("./react-ssr-runtime");

const tag = (name) => (props, ...children) => React.createElement(name, props, ...children);
const div = tag("div");
const span = tag("span");
const strong = tag("strong");
const section = tag("section");
const form = tag("form");
const fieldset = tag("fieldset");
const legend = tag("legend");
const label = tag("label");
const input = tag("input");
const button = tag("button");
const table = tag("table");
const thead = tag("thead");
const tbody = tag("tbody");
const tr = tag("tr");
const th = tag("th");
const td = tag("td");
const img = tag("img");
const a = tag("a");
const h2 = tag("h2");
const p = tag("p");
const code = tag("code");

function TopBanner({ serverInfo, activePage }) {
  const { serverTime, serverHour, themeMode, effectiveTheme } = serverInfo;
  const themeName = effectiveTheme === "night" ? "Нічний режим" : "Денний режим";
  const modeText =
    themeMode === "auto"
      ? `Авто (${String(serverHour).padStart(2, "0")}:00)`
      : `Cookie: ${themeMode}`;

  const basePath = activePage === "coin" ? "/coin" : activePage === "auth" ? "/auth" : "/";

  return section(
    { className: "ssr-banner", "aria-label": "Серверний блок стану" },
    div(
      { className: "ssr-banner-info" },
      span({ className: "ssr-badge" }, "Live Node"),
      span(
        { className: "ssr-banner-status-text" },
        `Час сервера: ${serverTime} · Тема: `,
        strong(null, themeName),
        ` (${modeText})`
      )
    ),
    div(
      { className: "ssr-theme-controls" },
      span({ className: "ssr-theme-label" }, "Тема:"),
      a({ href: `${basePath}?theme=auto`, "data-theme-mode": "auto", className: `btn btn-xs ${themeMode === "auto" ? "btn-primary" : "btn-ghost"}` }, "Авто"),
      a({ href: `${basePath}?theme=night`, "data-theme-mode": "night", className: `btn btn-xs ${themeMode === "night" ? "btn-primary" : "btn-ghost"}` }, "Ніч"),
      a({ href: `${basePath}?theme=day`, "data-theme-mode": "day", className: `btn btn-xs ${themeMode === "day" ? "btn-primary" : "btn-ghost"}` }, "День")
    )
  );
}

function AuthView({ users, currentUser, flashMsg, flashErr }) {
  const isAdmin = currentUser && currentUser.role === "Адміністратор";
  const nowMs = Date.now();

  return div(
    null,
    flashMsg && div({ className: "feedback-msg ok", style: { marginBottom: "18px" } }, flashMsg),
    flashErr && div({ className: "feedback-msg err", style: { marginBottom: "18px" } }, flashErr),

    currentUser &&
      div(
        { className: "profile-session-bar" },
        div(
          { className: "profile-session-left" },
          img({
            id: "profile-avatar-img",
            src: currentUser.avatar || "/assets/default-avatar.svg",
            alt: `Аватар ${currentUser.name}`,
            className: "profile-avatar-img"
          }),
          div(
            { className: "profile-session-meta" },
            div(null, "Активна сесія: ", strong(null, `${currentUser.name} (${currentUser.email})`)),
            div({ id: "avatar-upload-feedback", className: "avatar-feedback", style: { display: "none" } })
          )
        ),
        div(
          { className: "profile-session-actions" },
          input({
            type: "file",
            id: "avatar-file-input",
            accept: "image/png,image/jpeg,image/webp",
            style: { display: "none" }
          }),
          button(
            { type: "button", id: "change-avatar-btn", className: "btn btn-primary btn-xs" },
            "Змінити аватарку"
          ),
          form(
            { method: "POST", action: "/auth/logout", style: { display: "inline" } },
            button({ type: "submit", className: "btn btn-danger btn-xs" }, "Вийти з акаунту")
          )
        )
      ),

    !currentUser &&
      div(
        { className: "two-col-grid", style: { gridTemplateColumns: "1fr 1fr" } },
        section(
          { className: "card" },
          h2({ className: "section-heading" }, "Вхід у кабінет"),
          form(
            { method: "POST", action: "/auth/login" },
            fieldset(
              null,
              legend(null, "Авторизація користувача"),
              div(
                { className: "form-group" },
                label({ htmlFor: "login-email" }, "Електронна пошта:"),
                input({
                  id: "login-email",
                  name: "email",
                  type: "text",
                  "data-email-with-admin": "true",
                  placeholder: "Пошта",
                  autoComplete: "username",
                  required: true
                }),
                div({
                  id: "login-email-hint",
                  style: { display: "none", color: "var(--down-color)", fontSize: "0.8rem", marginTop: "5px" }
                })
              ),
              div(
                { className: "form-group" },
                label({ htmlFor: "login-pass" }, "Пароль:"),
                input({ id: "login-pass", name: "password", type: "password", placeholder: "Пароль", required: true, minLength: 4 })
              ),
              button({ type: "submit", className: "btn btn-primary", style: { width: "100%" } }, "Увійти")
            )
          )
        ),

        section(
          { className: "card" },
          h2({ className: "section-heading" }, "Реєстрація"),
          form(
            { method: "POST", action: "/auth/register" },
            fieldset(
              null,
              legend(null, "Створення нового облікового запису"),
              div({ className: "form-group" }, label({ htmlFor: "reg-name" }, "Нік:"), input({ id: "reg-name", name: "name", type: "text", placeholder: "Нік", required: true, minLength: 2 })),
              div({ className: "form-group" }, label({ htmlFor: "reg-email" }, "Електронна пошта:"), input({ id: "reg-email", name: "email", type: "email", placeholder: "Пошта", required: true })),
              div({ className: "form-group" }, label({ htmlFor: "reg-pass" }, "Пароль (мін. 8 символів):"), input({ id: "reg-pass", name: "password", type: "password", placeholder: "Пароль", required: true, minLength: 8 })),
              button({ type: "submit", className: "btn btn-primary", style: { width: "100%" } }, "Зареєструватися")
            )
          )
        )
      ),

    isAdmin &&
      section(
        { className: "card" },
        div({ className: "section-heading" }, span(null, "Користувачі платформи"), span({ style: { fontSize: "0.82rem", color: "var(--accent)" } }, `Усього акаунтів: ${users.length}`)),
        p(
          { style: { fontSize: "0.82rem", color: "var(--text-muted)", marginBottom: "14px" } },
          "REST API: ",
          a({ href: "/api/watchlist", target: "_blank", rel: "noopener" }, "watchlist (JSON)"),
          " · ",
          a({ href: "/api/feed/market.xml", target: "_blank", rel: "noopener" }, "market (XML)"),
          " · ",
          a({ href: "/api/reports/audit.txt", target: "_blank", rel: "noopener" }, "audit (TXT)")
        ),
        div(
          { className: "table-scroll" },
          table(
            { className: "cmc-table" },
            thead(null, tr(null, th(null, "ID"), th(null, "Користувач"), th(null, "Email"), th(null, "Хеш пароля (Scrypt)"), th(null, "Статус"), th(null, "Керування"))),
            tbody(
              null,
              users.map((u, idx) => {
                const isMuted = u.mutedUntil && Number(u.mutedUntil) > nowMs;
                const muteTime = isMuted
                  ? new Date(Number(u.mutedUntil)).toLocaleTimeString("uk-UA", { hour: "2-digit", minute: "2-digit" })
                  : "";

                return tr(
                  { key: u.id },
                  td(null, `#${String(idx + 1).padStart(2, "0")}`),
                  td(
                    null,
                    div(
                      { className: "table-user-cell" },
                      img({
                        src: u.avatar || "/assets/default-avatar.svg",
                        alt: u.name,
                        className: "table-user-avatar"
                      }),
                      strong(null, u.name)
                    )
                  ),
                  td(null, u.email),
                  td(null, code({ style: { fontSize: "0.75rem", color: "var(--text-muted)" } }, `${String(u.passwordHash).slice(0, 24)}...`)),
                  td(
                    null,
                    span({ className: "trend-pill", "data-trend": u.blocked || isMuted ? "down" : "up" }, u.blocked ? "Заблокований" : isMuted ? `Мут до ${muteTime}` : "Активний")
                  ),
                  td(
                    null,
                    u.protected
                      ? span({ style: { fontSize: "0.8rem", color: "var(--text-muted)" } }, "Адмін")
                      : div(
                          { style: { display: "flex", gap: "6px" } },
                          form({ method: "POST", action: "/admin/user-action", style: { display: "inline" } }, input({ type: "hidden", name: "userId", value: String(u.id) }), input({ type: "hidden", name: "action", value: "toggleBlock" }), button({ type: "submit", className: "btn btn-ghost btn-xs" }, u.blocked ? "Розблокувати" : "Блокувати")),
                          form({ method: "POST", action: "/admin/user-action", style: { display: "inline" } }, input({ type: "hidden", name: "userId", value: String(u.id) }), input({ type: "hidden", name: "action", value: "delete" }), button({ type: "submit", className: "btn btn-danger btn-xs" }, "Видалити"))
                        )
                  )
                );
              })
            )
          )
        )
      )
  );
}

module.exports = {
  TopBanner,
  AuthView
};

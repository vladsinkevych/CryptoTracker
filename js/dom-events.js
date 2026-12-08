(function () {
  "use strict";

  function formatPrice(val, currency) {
    const formatted = (Number(val) || 0).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    const symbols = { USD: "$", UAH: "₴", EUR: "€" };
    const sym = symbols[currency] || "";
    return currency === "UAH" ? `${formatted} ${sym}` : `${sym}${formatted}`;
  }

  document.addEventListener("calc:valuation", (e) => {
    const { coinsTotalUsd, extraAmount, rate, currency, targetEl } = e.detail || {};
    if (!targetEl) return;
    const total = (Number(coinsTotalUsd) || 0) * (Number(rate) || 1) + Math.max(0, Number(extraAmount) || 0);
    targetEl.textContent = formatPrice(total, currency || "USD");
  });

  document.addEventListener("calc:goal", (e) => {
    const { coinsTotalUsd, extraAmount, rate, currency, targetEl } = e.detail || {};
    if (!targetEl) return;
    const cur = currency || "USD";
    const currentLocal = (Number(coinsTotalUsd) || 0) * (Number(rate) || 1);
    const targetLocal = Math.max(0, Number(extraAmount) || 0);
    if (targetLocal <= 0) {
      targetEl.textContent = `${formatPrice(currentLocal, cur)} (вкажіть ціль > 0)`;
      return;
    }
    const pct = Math.min(999, (currentLocal / targetLocal) * 100);
    const diff = targetLocal - currentLocal;
    targetEl.textContent =
      diff <= 0
        ? `${pct.toFixed(1)}% · Ціль досягнута!`
        : `${pct.toFixed(1)}% · Ще ${formatPrice(diff, cur)}`;
  });

  function checkEmail(val, allowAdmin) {
    const trimmed = String(val || "").trim();
    if (allowAdmin && trimmed.toLowerCase() === "admin") return true;
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
  }

  function getErrorMsg(el) {
    const v = el.validity;
    if (!v || v.valid) return "";
    if (v.valueMissing) return "Будь ласка, заповніть це поле.";
    if (v.tooShort) return `Текст має містити щонайменше ${el.minLength} симв. Зараз введено: ${(el.value || "").length}.`;
    if (v.typeMismatch) return "Введіть коректну електронну пошту (наприклад, user@example.com).";
    if (v.badInput || v.rangeUnderflow) return "Введіть невід'ємне число (0 або більше).";
    return "Перевірте правильність заповнення цього поля.";
  }

  function checkLoginEmail(input, showHint) {
    const val = input.value.trim();
    const hintEl = document.getElementById("login-email-hint");
    if (val === "") {
      input.setCustomValidity("Будь ласка, заповніть це поле.");
      input.style.borderColor = "";
      if (hintEl) {
        hintEl.textContent = "";
        hintEl.style.display = "none";
      }
      return false;
    }

    if (!checkEmail(val, true)) {
      const msg = "Введіть коректну електронну пошту (наприклад, user@example.com).";
      input.setCustomValidity(msg);
      if (showHint) {
        input.style.borderColor = "#f87171";
        if (hintEl) {
          hintEl.textContent = msg;
          hintEl.style.display = "block";
        }
      }
      return false;
    }

    input.setCustomValidity("");
    input.style.borderColor = "#34d399";
    if (hintEl) {
      hintEl.textContent = "";
      hintEl.style.display = "none";
    }
    return true;
  }

  function checkField(el) {
    if (!el || typeof el.setCustomValidity !== "function") return;
    if (el.disabled || el.type === "hidden" || el.type === "submit" || el.type === "button") return;

    if (el.hasAttribute("data-email-with-admin")) {
      checkLoginEmail(el, false);
      return;
    }

    el.setCustomValidity("");
    if (el.validity && !el.validity.valid) {
      el.setCustomValidity(getErrorMsg(el));
    }
  }

  function checkForm(rootNode) {
    const scope = rootNode && rootNode.querySelectorAll ? rootNode : document;
    scope.querySelectorAll("input, textarea, select").forEach(checkField);
  }

  document.addEventListener("DOMContentLoaded", () => {
    checkForm(document);
    const rootEl = document.getElementById("root");
    if (rootEl && typeof MutationObserver !== "undefined") {
      new MutationObserver(() => checkForm(rootEl)).observe(rootEl, { childList: true, subtree: true });
    }
  });

  document.addEventListener("focusin", (e) => checkField(e.target), true);

  document.addEventListener(
    "input",
    (e) => {
      const input = e.target;
      if (!input) return;
      if (input.hasAttribute("data-email-with-admin")) {
        checkLoginEmail(input, false);
        return;
      }
      checkField(input);
    },
    true
  );

  document.addEventListener("change", (e) => checkField(e.target), true);

  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Enter" && e.target && e.target.form) {
        checkForm(e.target.form);
      }
    },
    true
  );

  document.addEventListener(
    "click",
    (e) => {
      const submitBtn = e.target && e.target.closest('button[type="submit"], input[type="submit"]');
      if (submitBtn && submitBtn.form) {
        checkForm(submitBtn.form);
      }
    },
    true
  );

  document.addEventListener(
    "invalid",
    (e) => {
      const el = e.target;
      if (el && typeof el.setCustomValidity === "function" && !el.validity.customError) {
        el.setCustomValidity(getErrorMsg(el));
      }
    },
    true
  );

  document.addEventListener("submit", (e) => {
    const form = e.target;
    if (!form) return;
    const emailInput = form.querySelector("[data-email-with-admin]");
    if (emailInput && !checkLoginEmail(emailInput, true)) {
      e.preventDefault();
      emailInput.reportValidity();
    }
  });

  document.addEventListener(
    "blur",
    (e) => {
      const input = e.target;
      if (!input) return;

      if (input.hasAttribute("data-email-with-admin")) {
        checkLoginEmail(input, true);
      } else if (input.type === "email") {
        const val = input.value.trim();
        input.style.borderColor = val === "" ? "" : checkEmail(val, false) ? "#34d399" : "#f87171";
        checkField(input);
      } else {
        checkField(input);
      }

      if (input.hasAttribute("data-calc-amount")) {
        const raw = String(input.value || "").trim();
        const num = Number(raw);
        const hintEl = document.getElementById("calc-amount-hint");
        if (raw === "" || !Number.isFinite(num) || num < 0) {
          input.style.borderColor = "#f87171";
          if (hintEl) {
            hintEl.textContent = "Введіть невід'ємне число (0 або більше).";
            hintEl.style.display = "block";
          }
        } else {
          input.style.borderColor = "";
          if (hintEl) {
            hintEl.textContent = "";
            hintEl.style.display = "none";
          }
        }
      }
    },
    true
  );

  function showAvatarMsg(text, isError = false) {
    const fb = document.getElementById("avatar-upload-feedback");
    if (!fb) return;
    fb.textContent = text;
    fb.style.display = "inline-block";
    fb.style.color = isError ? "var(--down-color)" : "var(--up-color)";
  }

  document.addEventListener("click", (e) => {
    if (!e.target || !e.target.closest("#change-avatar-btn")) return;
    const fileInput = document.getElementById("avatar-file-input");
    if (fileInput) fileInput.click();
  });

  document.addEventListener("change", (e) => {
    const input = e.target;
    if (!input || input.id !== "avatar-file-input") return;

    const file = input.files && input.files[0];
    if (!file) return;

    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      showAvatarMsg("Дозволено лише файли PNG, JPG або WEBP.", true);
      input.value = "";
      return;
    }

    if (file.size > 3 * 1024 * 1024) {
      showAvatarMsg("Файл завеликий. Виберіть фото до 3 МБ.", true);
      input.value = "";
      return;
    }

    const btn = document.getElementById("change-avatar-btn");
    if (btn) btn.disabled = true;
    showAvatarMsg("Завантаження аватарки...", false);

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await fetch("/api/profile/avatar", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ image: reader.result })
        });
        const data = await res.json();
        if (!res.ok || data.status !== "ok") {
          throw new Error(data.message || "Помилка оновлення аватарки.");
        }

        const freshUrl = `${data.avatarUrl}?t=${Date.now()}`;
        const profileImg = document.getElementById("profile-avatar-img");
        if (profileImg) profileImg.src = freshUrl;

        const headerImg = document.getElementById("header-avatar-img");
        if (headerImg) headerImg.src = freshUrl;

        if (window.CTStore) {
          window.CTStore.dispatch({ type: "AUTH_UPDATE_AVATAR", payload: freshUrl });
        }
        if (window.CTApi) {
          window.CTApi.loadChat(1, false);
        }

        showAvatarMsg("Аватарку успішно оновлено!", false);
      } catch (err) {
        showAvatarMsg(err.message || "Не вдалося завантажити фото.", true);
      } finally {
        if (btn) btn.disabled = false;
        input.value = "";
      }
    };
    reader.readAsDataURL(file);
  });

  document.addEventListener("click", (e) => {
    const themeLink = e.target && e.target.closest(".ssr-theme-controls a[data-theme-mode]");
    if (!themeLink) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;

    e.preventDefault();
    const mode = themeLink.getAttribute("data-theme-mode");
    if (!["auto", "night", "day"].includes(mode)) return;

    document.cookie = `ct_theme=${mode}; Path=/; Max-Age=2592000; SameSite=Lax`;

    const now = new Date();
    const hour = now.getHours();
    const effectiveTheme = mode === "auto" ? (hour >= 19 || hour < 7 ? "night" : "day") : mode;
    document.documentElement.setAttribute("data-theme", effectiveTheme);

    document.querySelectorAll(".ssr-theme-controls a[data-theme-mode]").forEach((btn) => {
      const isSelected = btn.getAttribute("data-theme-mode") === mode;
      btn.classList.remove("btn-primary", "btn-ghost");
      btn.classList.add(isSelected ? "btn-primary" : "btn-ghost");
    });

    const statusEl = document.querySelector(".ssr-banner-status-text");
    if (statusEl) {
      const serverTime = now.toLocaleTimeString("uk-UA", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
      const themeLabel = effectiveTheme === "night" ? "Нічний режим" : "Денний режим";
      const modeBadge = mode === "auto" ? `Авто (${String(hour).padStart(2, "0")}:00)` : `Cookie: ${mode}`;
      statusEl.innerHTML = `Час сервера: ${serverTime} · Тема: <strong>${themeLabel}</strong> (${modeBadge})`;
    }
  });
})();

/**
 * Lớp giao tiếp API dùng chung cho 3 màn hình Thin UI của VADIRAS FLOW.
 * Kết nối trực tiếp tới máy chủ FastAPI (`/api/v1/*`) qua chuẩn JWT Bearer Auth,
 * giữ nguyên 100% hợp đồng dữ liệu và cơ chế phân quyền của Backend.
 */

const STORAGE_KEYS = {
  apiBase: "vadiras_api_base",
  token: "vadiras_access_token",
  actor: "vadiras_actor_profile",
};

const DEMO_ACCOUNTS = [
  { email: "manager@vadiras.local", label: "Quản lý Kỹ thuật (department_manager)" },
  { email: "admin@vadiras.local", label: "Quản trị viên (admin)" },
  { email: "security@vadiras.local", label: "Bảo mật & Kiểm toán (security_auditor)" },
  { email: "worker@vadiras.local", label: "Kỹ sư Vận hành (worker)" },
  { email: "employee@vadiras.local", label: "Nhân viên Sản phẩm (employee)" },
  { email: "customer.a@acme.local", label: "Khách hàng Acme (customer_contact)" },
  { email: "customer.b@globex.local", label: "Khách hàng Globex (customer_contact)" },
];

const DEMO_DEFAULT_PASSWORD = "VadirasDemo#2026";

function getApiBase() {
  return (localStorage.getItem(STORAGE_KEYS.apiBase) || "http://localhost:8000").replace(/\/+$/, "");
}

function setApiBase(url) {
  localStorage.setItem(STORAGE_KEYS.apiBase, url.trim().replace(/\/+$/, ""));
}

function getAccessToken() {
  return localStorage.getItem(STORAGE_KEYS.token) || "";
}

function setAccessToken(token) {
  if (token) {
    localStorage.setItem(STORAGE_KEYS.token, token);
  } else {
    localStorage.removeItem(STORAGE_KEYS.token);
  }
}

function getCachedActor() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.actor);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function setCachedActor(actor) {
  if (actor) {
    localStorage.setItem(STORAGE_KEYS.actor, JSON.stringify(actor));
  } else {
    localStorage.removeItem(STORAGE_KEYS.actor);
  }
}

function showToast(message, kind = "info") {
  let el = document.getElementById("toast");
  if (!el) {
    el = document.createElement("div");
    el.id = "toast";
    document.body.appendChild(el);
  }
  el.textContent = message;
  el.className = kind;
  el.style.display = "block";
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => {
    el.style.display = "none";
  }, 4200);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatDateTime(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("vi-VN");
  } catch {
    return iso;
  }
}

function statusBadge(status) {
  const s = String(status || "").toUpperCase();
  if (["COMPLETED", "VERIFIED", "APPROVED", "PUBLISHED", "OK", "READY", "UP", "MET", "ON_TRACK"].includes(s)) {
    return `<span class="badge badge-success">${escapeHtml(s)}</span>`;
  }
  if (["WAITING_APPROVAL", "PENDING", "WARNING", "NEEDS_INFORMATION", "PARTIALLY_VERIFIED", "RUNNING", "CLAIMED", "P2_HIGH", "MEDIUM"].includes(s)) {
    return `<span class="badge badge-warn">${escapeHtml(s)}</span>`;
  }
  if (["FAILED", "REJECTED", "DENY", "BREACHED", "CANCELLED", "TIMED_OUT", "BLOCKED", "P1_CRITICAL", "HIGH", "CRITICAL", "UNVERIFIED"].includes(s)) {
    return `<span class="badge badge-danger">${escapeHtml(s)}</span>`;
  }
  return `<span class="badge badge-info">${escapeHtml(s || "—")}</span>`;
}

async function apiFetch(path, options = {}) {
  const headers = {
    Accept: "application/json",
    ...(options.headers || {}),
  };
  const token = getAccessToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (options.body && typeof options.body !== "string") {
    headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(options.body);
  }

  const res = await fetch(`${getApiBase()}${path}`, { ...options, headers });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }

  if (!res.ok) {
    const errObj = data && data.error ? data.error : null;
    const msg = errObj
      ? `[${res.status} ${errObj.code}] ${errObj.message}`
      : `[${res.status}] ${data?.detail || text || res.statusText}`;
    const err = new Error(msg);
    err.status = res.status;
    err.payload = data;
    throw err;
  }
  return data;
}

async function loginAccount(email, password) {
  const res = await apiFetch("/api/v1/auth/login", {
    method: "POST",
    body: { email, password },
  });
  setAccessToken(res.access_token);
  const me = await apiFetch("/api/v1/auth/me");
  setCachedActor(me);
  return me;
}

function logoutAccount() {
  setAccessToken("");
  setCachedActor(null);
}

/**
 * Dựng thanh điều hướng chuẩn + thanh đăng nhập nhanh dùng chung cho cả 3 trang.
 */
function initAppShell(activePage, onAuthChange) {
  const topbar = document.getElementById("app-topbar");
  const authbar = document.getElementById("app-authbar");

  if (topbar) {
    topbar.innerHTML = `
      <div class="brand">
        <span class="brand-badge">B-019</span>
        <h1>VADIRAS FLOW</h1>
      </div>
      <nav class="nav-links">
        <a href="./index.html" class="${activePage === "index" ? "active" : ""}">Tiếp nhận &amp; Quy trình</a>
        <a href="./approval.html" class="${activePage === "approval" ? "active" : ""}">Kiểm duyệt HITL &amp; Tác vụ</a>
        <a href="./dashboard.html" class="${activePage === "dashboard" ? "active" : ""}">Thống kê &amp; Kiểm toán</a>
        <a href="${escapeHtml(getApiBase())}/docs" target="_blank" rel="noopener" class="external">Swagger UI ↗</a>
        <a href="http://localhost:8080" target="_blank" rel="noopener" class="external">Temporal UI ↗</a>
      </nav>
    `;
  }

  function renderAuthBar() {
    if (!authbar) return;
    const actor = getCachedActor();
    const accountOptions = DEMO_ACCOUNTS.map(
      (a) => `<option value="${escapeHtml(a.email)}" ${actor?.email === a.email ? "selected" : ""}>${escapeHtml(a.label)} — ${escapeHtml(a.email)}</option>`
    ).join("");

    authbar.innerHTML = `
      <div class="auth-group">
        <label class="muted">Backend API:</label>
        <input id="cfg-api-base" value="${escapeHtml(getApiBase())}" style="width:205px" />
        <button class="btn btn-sm btn-secondary" id="btn-save-base">Lưu URL</button>
        <span id="health-pill" class="badge">Đang kiểm tra...</span>
      </div>
      <div class="auth-group">
        <select id="sel-demo-account" style="max-width:300px">${accountOptions}</select>
        <input id="inp-demo-pw" type="password" value="${DEMO_DEFAULT_PASSWORD}" style="width:140px" placeholder="Mật khẩu" />
        <button class="btn btn-sm" id="btn-login">Đăng nhập</button>
        ${actor ? `<button class="btn btn-sm btn-secondary" id="btn-logout">Đăng xuất</button>` : ""}
      </div>
      <div class="auth-group">
        ${
          actor
            ? `<span class="badge badge-info">${escapeHtml(actor.full_name || actor.email)}</span>
               <span class="badge">${escapeHtml((actor.roles || []).join(", "))}</span>
               <span class="muted">${escapeHtml(actor.user_kind || "")}</span>`
            : `<span class="badge badge-warn">Chưa đăng nhập — bấm Đăng nhập để gọi API</span>`
        }
      </div>
    `;

    document.getElementById("btn-save-base").onclick = () => {
      const val = document.getElementById("cfg-api-base").value;
      setApiBase(val);
      showToast(`Đã lưu địa chỉ Backend: ${getApiBase()}`, "ok");
      checkHealthPill();
    };

    document.getElementById("btn-login").onclick = async () => {
      const email = document.getElementById("sel-demo-account").value;
      const pw = document.getElementById("inp-demo-pw").value;
      try {
        const me = await loginAccount(email, pw);
        showToast(`Đã đăng nhập: ${me.email} (${(me.roles || []).join(", ")})`, "ok");
        renderAuthBar();
        if (onAuthChange) await onAuthChange();
      } catch (err) {
        showToast(err.message, "err");
      }
    };

    const logoutBtn = document.getElementById("btn-logout");
    if (logoutBtn) {
      logoutBtn.onclick = async () => {
        logoutAccount();
        showToast("Đã đăng xuất.", "info");
        renderAuthBar();
        if (onAuthChange) await onAuthChange();
      };
    }

    checkHealthPill();
  }

  async function checkHealthPill() {
    const pill = document.getElementById("health-pill");
    if (!pill) return;
    try {
      const data = await apiFetch("/health/ready");
      const db = data?.checks?.database || "?";
      const tp = data?.checks?.temporal || "?";
      pill.className = db === "up" && tp === "up" ? "badge badge-success" : "badge badge-warn";
      pill.textContent = `DB: ${db} | Temporal: ${tp}`;
    } catch {
      pill.className = "badge badge-danger";
      pill.textContent = "Mất kết nối Backend";
    }
  }

  renderAuthBar();
  return { renderAuthBar, checkHealthPill };
}

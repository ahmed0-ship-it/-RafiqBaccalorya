/* ============================================================
   رفيق البكالوريا — طبقة Supabase بنفس واجهة Appwrite SDK
   ------------------------------------------------------------
   الهدف: app.html و reminders.js بيستخدموا Client/Account/TablesDB/Query/ID
   — الملف ده بيقدّم نفس الأسماء فوق Supabase (Auth + PostgREST)، فالتغيير
   في الصفحات يبقى سطر الاستيراد بس.

   ملاحظات مهمة:
   - أسماء الأعمدة في Postgres snake_case، والكود بيتعامل camelCase → التحويل هنا.
   - معرّف الصف في Appwrite كان $id → هنا id برضه بيظهر كـ $id.
   - الصلاحيات بقت RLS على قاعدة البيانات، فـ Permission/Role مجرد أسماء فاضية
     عشان الكود القديم يفضل يشتغل من غير تغيير.
   ============================================================ */

const CFG = (window.RAFIQ_SUPABASE_CONFIG || {});
const BASE = String(CFG.url || "").replace(/\/+$/, "");
const KEY = CFG.anonKey || "";
const SESSION_KEY = "rafiq.sb.session";

function camel(s) {
  return String(s).replace(/_([a-z0-9])/g, function (_, c) { return c.toUpperCase(); });
}
function snake(s) {
  return String(s).replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();
}

/* الصف الجاي من Postgres → شكل Appwrite */
function rowOut(r) {
  if (!r) return null;
  const o = {};
  Object.keys(r).forEach(function (k) {
    if (k === "id") { o.$id = r.id; return; }
    o[camel(k)] = r[k];
  });
  if (!o.$id && r.id) o.$id = r.id;
  return o;
}
/* بيانات جاية من الكود (camelCase) → أعمدة Postgres */
function rowIn(data) {
  const o = {};
  Object.keys(data || {}).forEach(function (k) {
    if (k === "$id" || k === "$createdAt" || k === "$updatedAt") return;
    o[snake(k)] = data[k];
  });
  return o;
}

function readSession() {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); } catch (e) { return null; }
}
function writeSession(s) {
  try {
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else localStorage.removeItem(SESSION_KEY);
  } catch (e) {}
}

/* Supabase بيرجّع جلسة جوجل في #hash — بنحوّلها لجلسة محفوظة وننضّف الرابط */
function pickHashSession() {
  try {
    var h = String(location.hash || "").replace(/^#/, "");
    if (!h || h.indexOf("access_token=") < 0) return;
    var p = new URLSearchParams(h);
    var access = p.get("access_token") || "";
    var refresh = p.get("refresh_token") || "";
    if (!access) return;
    writeSession({
      access_token: access,
      refresh_token: refresh,
      expires_at: Date.now() + (parseInt(p.get("expires_in") || "3600", 10) * 1000),
      user: null
    });
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
  } catch (e) {}
}
pickHashSession();

function errOf(status, body, fallback) {
  const msg = (body && (body.message || body.error_description || body.error || body.msg)) || fallback || "error";
  const e = { code: status, message: msg, type: (body && (body.error_code || body.code)) || "" };
  return e;
}

/* ---------- Auth ---------- */
class Account {
  constructor(client) { this.client = client; }

  async _refreshIfNeeded() {
    const s = readSession();
    if (!s || !s.access_token) return null;
    const exp = s.expires_at || 0;
    if (Date.now() < exp - 60000) return s;
    if (!s.refresh_token) return s;
    try {
      const r = await fetch(BASE + "/auth/v1/token?grant_type=refresh_token", {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: KEY },
        body: JSON.stringify({ refresh_token: s.refresh_token })
      });
      const j = await r.json().catch(function () { return {}; });
      if (!r.ok) { writeSession(null); return null; }
      const next = {
        access_token: j.access_token,
        refresh_token: j.refresh_token,
        expires_at: Date.now() + ((j.expires_in || 3600) * 1000),
        user: j.user || s.user
      };
      writeSession(next);
      return next;
    } catch (e) { return s; }
  }

  async get() {
    const s = await this._refreshIfNeeded();
    if (!s || !s.access_token) throw { code: 401, type: "user_unauthorized", message: "no session" };
    const r = await fetch(BASE + "/auth/v1/user", {
      headers: { apikey: KEY, Authorization: "Bearer " + s.access_token }
    });
    const j = await r.json().catch(function () { return {}; });
    if (!r.ok) throw errOf(r.status, j, "unauthorized");
    const meta = j.user_metadata || {};
    return {
      $id: j.id,
      email: j.email || "",
      name: meta.name || meta.full_name || (j.email || "").split("@")[0],
      passwordUpdate: (Array.isArray(j.identities) && j.identities.some(function (i) { return i && i.provider === "email"; })) ? (j.updated_at || "1") : ""
    };
  }

  async createEmailPasswordSession(opts) {
    const r = await fetch(BASE + "/auth/v1/token?grant_type=password", {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: KEY },
      body: JSON.stringify({ email: (opts || {}).email, password: (opts || {}).password })
    });
    const j = await r.json().catch(function () { return {}; });
    if (!r.ok) {
      const e = errOf(r.status, j, "invalid credentials");
      if (r.status === 400 || r.status === 401) { e.code = 401; e.type = "user_invalid_credentials"; }
      throw e;
    }
    writeSession({
      access_token: j.access_token,
      refresh_token: j.refresh_token,
      expires_at: Date.now() + ((j.expires_in || 3600) * 1000),
      user: j.user
    });
    return { $id: (j.user && j.user.id) || "", userId: (j.user && j.user.id) || "" };
  }

  /* إنشاء حساب جديد بإيميل وكلمة سر */
  async signUp(opts) {
    const o = opts || {};
    const r = await fetch(BASE + "/auth/v1/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: KEY },
      body: JSON.stringify({ email: o.email, password: o.password, data: o.data || {} })
    });
    const j = await r.json().catch(function () { return {}; });
    if (!r.ok) throw errOf(r.status, j, "signup failed");
    if (j && j.access_token) {
      writeSession({
        access_token: j.access_token,
        refresh_token: j.refresh_token,
        expires_at: Date.now() + ((j.expires_in || 3600) * 1000),
        user: j.user || null
      });
      return { $id: (j.user && j.user.id) || "", needsConfirm: false };
    }
    return { $id: (j && (j.id || (j.user && j.user.id))) || "", needsConfirm: true };
  }

  /* الدخول بجوجل: بنروح لصفحة Supabase authorize وهي ترجّع لنا الجلسة في الـhash */
  createOAuth2Session(opts) {
    var o = opts || {};
    var provider = String(o.provider || "google").toLowerCase();
    var back = o.success || (location.origin + location.pathname);
    var url = BASE + "/auth/v1/authorize?provider=" + encodeURIComponent(provider) +
      "&redirect_to=" + encodeURIComponent(back);
    try { location.href = url; } catch (e) {}
    return new Promise(function () {});
  }

  /* جوجل: Supabase بيرجّع التوكن في الرابط (implicit) — الكود هنا بيحوّله لجلسة */
  async createSession(opts) {
    const access = (opts || {}).secret || "";
    if (!access) throw { code: 400, type: "rafiq/session-failed", message: "no token" };
    const r = await fetch(BASE + "/auth/v1/user", {
      headers: { apikey: KEY, Authorization: "Bearer " + access }
    });
    const j = await r.json().catch(function () { return {}; });
    if (!r.ok) throw errOf(r.status, j, "bad token");
    writeSession({
      access_token: access,
      refresh_token: (opts && opts.refreshToken) || "",
      expires_at: Date.now() + 3500 * 1000,
      user: j
    });
    return { $id: j.id, userId: j.id };
  }

  async updatePassword(opts) {
    const s = await this._refreshIfNeeded();
    if (!s) throw { code: 401, type: "auth/requires-recent-login" };
    const r = await fetch(BASE + "/auth/v1/user", {
      method: "PUT",
      headers: { "Content-Type": "application/json", apikey: KEY, Authorization: "Bearer " + s.access_token },
      body: JSON.stringify({ password: (opts || {}).password })
    });
    const j = await r.json().catch(function () { return {}; });
    if (!r.ok) throw errOf(r.status, j, "password update failed");
    return { $id: j.id, email: j.email || "" };
  }

  async deleteSession() {
    const s = readSession();
    writeSession(null);
    if (s && s.access_token) {
      try {
        await fetch(BASE + "/auth/v1/logout", {
          method: "POST",
          headers: { apikey: KEY, Authorization: "Bearer " + s.access_token }
        });
      } catch (e) {}
    }
    return true;
  }
}

/* ---------- Query builder (شكل Appwrite) ---------- */
const Query = {
  limit: function (n) { return { m: "limit", v: [n] }; },
  offset: function (n) { return { m: "offset", v: [n] }; },
  equal: function (col, val) { return { m: "equal", c: col, v: [val] }; },
  notEqual: function (col, val) { return { m: "notEqual", c: col, v: [val] }; },
  orderDesc: function (col) { return { m: "orderDesc", c: col }; },
  orderAsc: function (col) { return { m: "orderAsc", c: col }; },
  select: function (cols) { return { m: "select", v: cols }; }
};

function buildQS(queries, total) {
  const parts = [];
  let limit = null, offset = null, order = [], select = null;
  (queries || []).forEach(function (q) {
    if (!q || !q.m) return;
    if (q.m === "limit") limit = q.v[0];
    else if (q.m === "offset") offset = q.v[0];
    else if (q.m === "equal") parts.push(encodeURIComponent(snake(q.c)) + "=eq." + encodeURIComponent(q.v[0]));
    else if (q.m === "notEqual") parts.push(encodeURIComponent(snake(q.c)) + "=neq." + encodeURIComponent(q.v[0]));
    else if (q.m === "orderDesc") order.push(snake(q.c) + ".desc");
    else if (q.m === "orderAsc") order.push(snake(q.c) + ".asc");
    else if (q.m === "select") select = q.v;
  });
  if (order.length) parts.push("order=" + order.join(","));
  if (limit != null) parts.push("limit=" + limit);
  if (offset != null) parts.push("offset=" + offset);
  if (select) parts.push("select=" + select.map(snake).join(","));
  return parts.join("&");
}

class TablesDB {
  constructor(client) { this.client = client; }

  async _auth() {
    const s = readSession();
    if (!s || !s.access_token) return { apikey: KEY };
    return { apikey: KEY, Authorization: "Bearer " + s.access_token };
  }

  _table(opts) {
    const t = (opts && (opts.tableId || opts.table_id)) || "";
    if (!t) throw { code: 400, message: "no table" };
    return t;
  }

  async getRow(opts) {
    const t = this._table(opts);
    const id = (opts || {}).rowId;
    const h = await this._auth();
    const r = await fetch(BASE + "/rest/v1/" + t + "?id=eq." + encodeURIComponent(id) + "&limit=1", { headers: h });
    const j = await r.json().catch(function () { return null; });
    if (!r.ok) throw errOf(r.status, j, "get failed");
    if (!Array.isArray(j) || !j.length) throw { code: 404, message: "not found" };
    return rowOut(j[0]);
  }

  async listRows(opts) {
    const t = this._table(opts);
    const h = await this._auth();
    const total = !!(opts || {}).total;
    if (total) h.Prefer = "count=exact";
    const qs = buildQS((opts || {}).queries, total);
    const r = await fetch(BASE + "/rest/v1/" + t + (qs ? "?" + qs : ""), { headers: h });
    const j = await r.json().catch(function () { return null; });
    if (!r.ok) throw errOf(r.status, j, "list failed");
    const rows = (Array.isArray(j) ? j : []).map(rowOut);
    let count = rows.length;
    if (total) {
      const cr = r.headers.get("content-range") || "";
      const m = cr.match(/\/(\d+)$/);
      if (m) count = parseInt(m[1], 10);
    }
    return { rows: rows, total: count };
  }

  async createRow(opts) {
    const t = this._table(opts);
    const h = await this._auth();
    h["Content-Type"] = "application/json";
    h.Prefer = "return=representation";
    const body = rowIn((opts || {}).data);
    if ((opts || {}).rowId && (opts || {}).rowId !== "unique()") body.id = opts.rowId;
    const r = await fetch(BASE + "/rest/v1/" + t, { method: "POST", headers: h, body: JSON.stringify(body) });
    const j = await r.json().catch(function () { return null; });
    if (!r.ok) {
      const e = errOf(r.status, Array.isArray(j) ? j[0] : j, "create failed");
      if (r.status === 409) e.code = 409;
      throw e;
    }
    return rowOut(Array.isArray(j) ? j[0] : j);
  }

  async updateRow(opts) {
    const t = this._table(opts);
    const id = (opts || {}).rowId;
    const h = await this._auth();
    h["Content-Type"] = "application/json";
    h.Prefer = "return=representation";
    const body = rowIn((opts || {}).data);
    const r = await fetch(BASE + "/rest/v1/" + t + "?id=eq." + encodeURIComponent(id), { method: "PATCH", headers: h, body: JSON.stringify(body) });
    const j = await r.json().catch(function () { return null; });
    if (!r.ok) throw errOf(r.status, Array.isArray(j) ? j[0] : j, "update failed");
    const row = Array.isArray(j) ? j[0] : j;
    if (!row) throw { code: 404, message: "not found" };
    return rowOut(row);
  }

  async deleteRow(opts) {
    const t = this._table(opts);
    const id = (opts || {}).rowId;
    const h = await this._auth();
    /* return=representation: عشان نعرف اتحذف صف فعلًا ولا RLS منع الحذف بصمت
       (PostgREST بيرجّع نجاح حتى لو صفر صفوف اتحذفت) */
    h.Prefer = "return=representation";
    const r = await fetch(BASE + "/rest/v1/" + t + "?id=eq." + encodeURIComponent(id), { method: "DELETE", headers: h });
    const j = await r.json().catch(function () { return null; });
    if (!r.ok) {
      throw errOf(r.status, Array.isArray(j) ? j[0] : j, "delete failed");
    }
    return Array.isArray(j) ? j.map(rowOut) : [];
  }
}

/* ---------- Teams (بقت جدول admins) ---------- */
class Teams {
  constructor(client) { this.client = client; }
  async list() {
    const s = readSession();
    if (!s || !s.access_token) return { teams: [], total: 0 };
    try {
      const r = await fetch(BASE + "/rest/v1/admins?select=user_id", {
        headers: { apikey: KEY, Authorization: "Bearer " + s.access_token }
      });
      const j = await r.json().catch(function () { return []; });
      if (r.ok && Array.isArray(j) && j.length) return { teams: [{ $id: "admins" }], total: 1 };
    } catch (e) {}
    return { teams: [], total: 0 };
  }
}

class Client {
  setEndpoint() { return this; }
  setProject() { return this; }
}

const ID = {
  unique: function () {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
  }
};

/* الصلاحيات: RLS بتتولاها — الأسماء موجودة عشان الكود القديم ميتغيرش */
const Permission = {
  read: function () { return null; },
  update: function () { return null; },
  delete: function () { return null; },
  create: function () { return null; }
};
const Role = {
  user: function () { return null; },
  users: function () { return null; },
  team: function () { return null; },
  any: function () { return null; }
};

export { Client, Account, TablesDB, Teams, ID, Query, Permission, Role };

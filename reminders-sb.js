/* ===== رفيق البكالوريا — التذكيرات على السيرفر (Appwrite) =====
   «ذكّرني في المساعد» بقى بيتسجل في جدول reminders كمان، مش في المتصفح بس،
   ودالة rafiq-reminders بتعمل رسالة push مجدولة على الموبايل في نفس الوقت.
   الجرس بيقرأ التذكيرات من الجدول (والمحلي بيفضل شغال لو المستخدم مش مسجل أو مفيش نت). */
import { Client, Account, TablesDB, ID, Query, Permission, Role } from "./supabase-adapter.js?v=1";

const SB = window.RAFIQ_SUPABASE_CONFIG || {};
const CFG = { endpoint: SB.url, projectId: "supabase", databaseId: "public", tables: SB.tables || {} };
const TABLE = (CFG.tables && CFG.tables.reminders) || "reminders";
const TZ = "Africa/Cairo";

let account = null;
let db = null;
let meId = "";

function ready() {
  if (db) return true;
  if (!CFG.endpoint || !CFG.projectId || !CFG.databaseId) return false;
  const client = new Client().setEndpoint(CFG.endpoint).setProject(CFG.projectId);
  account = new Account(client);
  db = new TablesDB(client);
  return true;
}

function pad(n) { return (n < 10 ? "0" : "") + n; }

function hhmm(iso) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return pad(d.getHours()) + ":" + pad(d.getMinutes());
}

function ymd(iso) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}

async function userId() {
  if (meId) return meId;
  const u = await account.get();
  meId = u.$id;
  return meId;
}

/* بيحط صف السيرفر في جرس الإشعارات المحلي (بدون تكرار) */
function mergeLocal(row) {
  const bridge = window.__RAFIQ_NOTIF;
  if (!bridge || !row || row.status === "cancelled") return;
  bridge.merge({
    rid: row.$id,
    title: row.title || "تذكير",
    sub: (row.body ? String(row.body).slice(0, 140) : (row.status === "sent" ? "اتبعت على الموبايل" : "متجدول على الموبايل")),
    time: hhmm(row.dueAt),
    date: ymd(row.dueAt),
    route: row.lessonId || "#study"
  });
}

async function add(o) {
  if (!ready()) throw new Error("appwrite-not-configured");
  const uid = await userId();
  const title = String((o && o.title) || "تذكير").replace(/^[•\-\s]+/, "").trim().slice(0, 160);
  if (!title) throw new Error("empty-title");
  const row = await db.createRow({
    databaseId: CFG.databaseId,
    tableId: TABLE,
    rowId: ID.unique(),
    data: {
      userId: uid,
      title: title,
      body: String((o && o.body) || "").slice(0, 255) || null,
      lessonId: String((o && o.lessonId) || "").slice(0, 64) || null,
      dueAt: (o && o.dueAt) || new Date().toISOString(),
      status: "pending",
      source: (o && o.source) || "manual",
      timezone: TZ
    },
    permissions: [
      Permission.read(Role.user(uid)),
      Permission.update(Role.user(uid)),
      Permission.delete(Role.user(uid))
    ]
  });
  mergeLocal(row);
  return row;
}

async function list() {
  if (!ready()) return [];
  const uid = await userId();
  const res = await db.listRows({
    databaseId: CFG.databaseId,
    tableId: TABLE,
    queries: [Query.equal("userId", uid), Query.orderDesc("dueAt"), Query.limit(50)]
  });
  return (res && res.rows) || [];
}

async function sync() {
  const rows = await list();
  rows.forEach(mergeLocal);
  return rows.length;
}

/* حذف تذكير: بنمسح الصف (وده بيلغي الرسالة المجدولة عن طريق الدالة).
   لو الصف مش موجود أصلًا بنكمّل عادي؛ ولو الحذف مرفوض بنعلّمه ملغي كبديل. */
async function remove(rid) {
  if (!ready() || !rid) return false;
  await userId();
  try {
    await db.deleteRow({ databaseId: CFG.databaseId, tableId: TABLE, rowId: rid });
    return true;
  } catch (e) {
    if (e && e.code === 404) return false;
    try {
      await db.updateRow({ databaseId: CFG.databaseId, tableId: TABLE, rowId: rid, data: { status: "cancelled" } });
      return true;
    } catch (e2) { return false; }
  }
}

async function cancel(rid) {
  if (!ready() || !rid) return false;
  const uid = await userId();
  await db.updateRow({
    databaseId: CFG.databaseId,
    tableId: TABLE,
    rowId: rid,
    data: { status: "cancelled" }
  });
  return true;
}

window.RAFIQ_REM = { add: add, list: list, sync: sync, cancel: cancel, remove: remove };

/* مزامنة أول ما الصفحة تفتح، وكل مرة ترجع للتاب (مش أكتر من مرة في الدقيقة) */
let lastSync = 0;
function syncQuiet() {
  if (Date.now() - lastSync < 60000) return;
  lastSync = Date.now();
  sync().catch(function () { /* مش مسجل دخول أو مفيش نت — بنكمل محليًا */ });
}
window.addEventListener("load", syncQuiet);
document.addEventListener("visibilitychange", function () { if (!document.hidden) syncQuiet(); });

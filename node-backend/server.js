/* Nithish Prodduturi portfolio — Node.js + Express backend (Hostinger-compatible port of the FastAPI backend).
   Same routes, request shapes and JSON responses. Media is stored on the local disk under MEDIA_DIR,
   using the same key layout as before: <base>/original.<ext>, preview.webp, thumb.webp, p<i>_md.webp, p<i>_hd.webp. */
require("dotenv").config({ path: require("path").join(__dirname, ".env") });
const crypto = require("crypto");
const fs = require("fs");
const fsp = fs.promises;
const path = require("path");
const express = require("express");
const cookieParser = require("cookie-parser");
const multer = require("multer");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const nodemailer = require("nodemailer");
const { MongoClient } = require("mongodb");
const { importData, checkMedia } = require("./scripts/import-data");

const need = (k) => { const v = process.env[k]; if (!v) throw new Error(`Missing environment variable ${k}`); return v; };
const MONGODB_URI = need("MONGODB_URI");
const DB_NAME = need("DB_NAME");
const JWT_SECRET = need("JWT_SECRET");
const ADMIN_EMAIL = need("ADMIN_EMAIL").trim().toLowerCase();
const MEDIA_DIR = path.resolve(need("MEDIA_DIR"));
const SITE_URL = (process.env.SITE_URL || "").replace(/\/+$/, "");
const COOKIE_SECURE = process.env.COOKIE_SECURE !== "false";
const FRONTEND_DIR = path.resolve(process.env.FRONTEND_DIR || path.join(__dirname, "frontend-build"));
const TMP_DIR = path.join(MEDIA_DIR, ".tmp");
const APP_NAME = "nithish-portfolio";
const PORT = process.env.PORT || 3000;
fs.mkdirSync(TMP_DIR, { recursive: true });

const client = new MongoClient(MONGODB_URI);
const db = client.db(DB_NAME);
const C = (n) => db.collection(n);
const NOID = { projection: { _id: 0 } };

const now = () => new Date().toISOString().replace("Z", "000+00:00");
const nid = () => crypto.randomUUID().replace(/-/g, "");
const slugify = (s) => (s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || nid().slice(0, 8);
const sha256 = (s) => crypto.createHash("sha256").update(s).digest("hex");
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");
const truthy = (v) => ["1", "true", "yes", "on"].includes(String(v ?? "").toLowerCase());

class HttpError extends Error { constructor(code, detail) { super(typeof detail === "string" ? detail : "error"); this.code = code; this.detail = detail; } }
const fail = (code, detail) => { throw new HttpError(code, detail); };
const invalid = (msg) => fail(422, [{ msg }]);
const H = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// ---------- rate limiting (same windows as before) ----------
const hits = new Map();
function rateLimit(key, limit, windowSec) {
  const t = Date.now() / 1000;
  const l = (hits.get(key) || []).filter((x) => t - x < windowSec);
  if (l.length >= limit) fail(429, "Too many requests. Please try again shortly.");
  l.push(t); hits.set(key, l);
}
const ip = (req) => (req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();

// ---------- auth ----------
const makeToken = (sub, kind = "admin", hours = 24 * 7) => {
  const iat = Math.floor(Date.now() / 1000);
  return jwt.sign({ sub, k: kind, iat, exp: iat + hours * 3600 }, JWT_SECRET, { algorithm: "HS256" });
};
const readClaims = (tok, kind = "admin") => { try { const p = jwt.verify(tok, JWT_SECRET, { algorithms: ["HS256"] }); return p.k === kind ? p : null; } catch { return null; } };
const cookieOpts = (maxAgeSec) => ({ httpOnly: true, secure: COOKIE_SECURE, sameSite: "lax", maxAge: maxAgeSec * 1000, path: "/" });
const setAdminCookie = (res) => res.cookie("np_admin", makeToken(ADMIN_EMAIL), cookieOpts(7 * 86400));

async function isAdmin(req) {
  if (req._admin !== undefined) return req._admin;
  const tok = req.cookies.np_admin || (req.headers.authorization || "").replace("Bearer ", "");
  const c = tok ? readClaims(tok) : null;
  let ok = false;
  if (c) { const a = await C("admins").findOne({ email: c.sub }); ok = !!(a && (c.iat || 0) >= (a.pw_changed_at || 0)); }
  req._admin = ok;
  return ok;
}
const requireAdmin = H(async (req, res, next) => { if (!(await isAdmin(req))) fail(401, "Not authenticated"); next(); });

// ---------- email (Hostinger mailbox over SMTP) ----------
const mailer = process.env.SMTP_HOST ? nodemailer.createTransport({
  host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT || 465), secure: Number(process.env.SMTP_PORT || 465) === 465,
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
}) : null;
async function sendEmail({ to, subject, html, replyTo }) {
  if (!mailer) { console.warn("Email not configured (SMTP_HOST missing); skipped:", subject); return false; }
  try {
    await mailer.sendMail({ from: `"${process.env.MAIL_FROM_NAME || "Nithish Prodduturi Portfolio"}" <${process.env.MAIL_FROM || process.env.SMTP_USER}>`, to, subject, html, replyTo });
    return true;
  } catch (e) { console.warn("Email send error:", e.message); return false; }
}

// ---------- media helpers ----------
const KIND_BY_EXT = { jpg: "image", jpeg: "image", png: "image", webp: "image", gif: "gif", svg: "svg", mp4: "video", webm: "video", pdf: "pdf" };
const MIME = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", svg: "image/svg+xml", mp4: "video/mp4", webm: "video/webm", pdf: "application/pdf" };
const MB = 1024 * 1024;
const MAX_SIZE = { image: 60 * MB, gif: 40 * MB, svg: 5 * MB, video: 200 * MB, pdf: 150 * MB };
const objPath = (key) => { const p = path.resolve(MEDIA_DIR, key); if (!p.startsWith(MEDIA_DIR + path.sep)) fail(400, "Bad path"); return p; };

function sniffOk(ext, h) {
  const s = (a, b) => h.subarray(a, b);
  if (ext === "jpg" || ext === "jpeg") return h[0] === 0xff && h[1] === 0xd8 && h[2] === 0xff;
  if (ext === "png") return s(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (ext === "webp") return s(0, 4).toString() === "RIFF" && s(8, 12).toString() === "WEBP";
  if (ext === "gif") return s(0, 4).toString() === "GIF8";
  if (ext === "pdf") return s(0, 1024).includes("%PDF");
  if (ext === "mp4") return s(4, 8).toString() === "ftyp";
  if (ext === "webm") return s(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
  if (ext === "svg") return s(0, 4096).toString("utf8").toLowerCase().includes("<svg");
  return false;
}

function sanitizeSvg(text) {
  if (/<!(ENTITY|DOCTYPE)/i.test(text)) invalid("SVG with DOCTYPE/ENTITY is not allowed");
  let out = text.replace(/<\s*(script|foreignObject|iframe|embed|object|handler|listener)\b[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*(script|foreignObject|iframe|embed|object|handler|listener)\b[^>]*\/?>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href\s*=\s*)("|')\s*(javascript:|data:text)[^"']*\2/gi, "$1$2#$2");
  let w, h;
  const vb = out.match(/viewBox\s*=\s*["']([^"']+)["']/i);
  if (vb) { const p = vb[1].trim().split(/[ ,]+/); if (p.length === 4) { w = parseFloat(p[2]); h = parseFloat(p[3]); } }
  if (!w) {
    const num = (k) => parseFloat(((out.match(new RegExp(`<svg[^>]*\\s${k}\\s*=\\s*["']([^"']+)["']`, "i")) || [])[1] || "").replace(/[^\d.]/g, "")) || 1000;
    w = num("width"); h = num("height");
  }
  return { data: Buffer.from(out, "utf8"), info: { width: Math.round(w), height: Math.round(h) } };
}

function mediaPaths(m) {
  const orig = `${m.base}/original.${m.ext}`;
  const p = { original: orig, preview: `${m.base}/preview.webp`, thumb: `${m.base}/thumb.webp` };
  if (m.kind === "svg") { p.preview = orig; p.thumb = orig; }
  if (m.kind === "gif") p.preview = orig;
  if (m.kind === "video" && !m.has_poster) { delete p.preview; delete p.thumb; }
  return p;
}

const PUBLIC_MEDIA_KEYS = ["id", "kind", "ext", "filename", "title", "alt", "width", "height", "duration", "v", "pdf", "size", "folder", "created_at", "total_bytes", "sha256"];
function publicMedia(m) {
  const out = {};
  for (const k of PUBLIC_MEDIA_KEYS) if (k in m) out[k] = m[k];
  out.has_poster = m.has_poster ?? m.kind !== "video";
  return out;
}
async function mediaMap(ids) {
  const out = {};
  for (const m of await C("media").find({ id: { $in: ids }, deleted: false }, NOID).toArray()) out[m.id] = publicMedia(m);
  return out;
}
async function hashFile(file) {
  return new Promise((ok, ko) => { const h = crypto.createHash("sha256"); fs.createReadStream(file).on("data", (d) => h.update(d)).on("end", () => ok(h.digest("hex"))).on("error", ko); });
}
async function headOf(file, n = 4096) { const fh = await fsp.open(file, "r"); const b = Buffer.alloc(n); const { bytesRead } = await fh.read(b, 0, n, 0); await fh.close(); return b.subarray(0, bytesRead); }
async function putFile(key, src) { const dst = objPath(key); await fsp.mkdir(path.dirname(dst), { recursive: true }); await fsp.rename(src, dst).catch(async () => { await fsp.copyFile(src, dst); await fsp.unlink(src); }); }
async function putBuf(key, buf) { const dst = objPath(key); await fsp.mkdir(path.dirname(dst), { recursive: true }); await fsp.writeFile(dst, buf); }

// Uploads: small files arrive directly; large ones arrive in chunks (keeps every request small for shared-hosting proxies).
const upload = multer({ dest: TMP_DIR, limits: { fileSize: 210 * MB, files: 4 } });
const pageUpload = multer({ dest: TMP_DIR, limits: { fileSize: 40 * MB, files: 2 } });
const chunkUpload = multer({ dest: TMP_DIR, limits: { fileSize: 12 * MB, files: 1 } });
const cleanup = (req) => { for (const f of Object.values(req.files || {}).flat()) fsp.unlink(f.path).catch(() => {}); };

async function resolveOriginal(req) {
  const f = req.files?.file?.[0];
  if (f) return { file: f.path, filename: f.originalname || "file" };
  const uid = String(req.body.upload_id || "");
  if (!/^[a-f0-9]{32}$/.test(uid)) fail(422, "Missing file");
  const file = path.join(TMP_DIR, `${uid}.part`);
  if (!fs.existsSync(file)) fail(422, "Upload expired. Please upload the file again.");
  return { file, filename: String(req.body.filename || "file") };
}

async function ingest(req, existing = null) {
  const { file, filename } = await resolveOriginal(req);
  try {
    const ext = filename.includes(".") ? filename.split(".").pop().toLowerCase() : "";
    const kind = KIND_BY_EXT[ext];
    if (!kind) fail(415, `Unsupported file type: .${ext || "?"}`);
    const size = (await fsp.stat(file)).size;
    if (size > MAX_SIZE[kind]) fail(413, `File too large (max ${MAX_SIZE[kind] / MB} MB for ${kind})`);
    if (!sniffOk(ext, await headOf(file))) fail(415, "File content does not match its extension");
    let info = {};
    try { info = JSON.parse(req.body.info || "{}"); } catch { info = {}; }
    const clean = {};
    for (const k of ["width", "height", "duration"]) if (Number.isFinite(+info[k]) && +info[k] > 0) clean[k] = k === "duration" ? Math.round(+info[k] * 100) / 100 : Math.round(+info[k]);
    if (kind === "pdf") {
      const pages = Array.isArray(info.pdf?.pages) ? info.pdf.pages.map((p) => ({ w: +p.w || 0, h: +p.h || 0 })) : [];
      if (!pages.length) fail(422, "Could not process file: PDF pages missing");
      const f0 = pages[0];
      clean.width = Math.round(f0.w); clean.height = Math.round(f0.h);
      clean.pdf = { page_count: pages.length, pages, orientation: f0.w > f0.h * 1.05 ? "landscape" : f0.h > f0.w * 1.05 ? "portrait" : "square", rendered: 0, status: "processing" };
    }
    if (["image", "pdf"].includes(kind) && !req.files?.thumb?.[0]) fail(422, "Previews were not generated. Please try the upload again.");
    const sha = await hashFile(file);
    if (!existing && !truthy(req.body.force)) {
      const dup = await C("media").findOne({ sha256: sha, deleted: false, "pdf.status": { $nin: ["processing", "error"] } }, NOID);
      if (dup) return { duplicate: true, media: publicMedia(dup) };
    }
    const mid = existing ? existing.id : nid();
    const v = existing ? (existing.v || 1) + 1 : 1;
    const base = `${APP_NAME}/media/${mid}/v${v}`;
    let origSize = size;
    if (kind === "svg") {
      const r = sanitizeSvg(await fsp.readFile(file, "utf8"));
      Object.assign(clean, r.info); origSize = r.data.length;
      await putBuf(`${base}/original.${ext}`, r.data); await fsp.unlink(file).catch(() => {});
    } else await putFile(`${base}/original.${ext}`, file);
    let variantBytes = 0;
    const variants = [];
    for (const name of ["preview", "thumb"]) {
      const vf = req.files?.[name]?.[0];
      if (vf && ["image", "gif", "video", "pdf"].includes(kind) && !(kind === "gif" && name === "preview")) {
        variantBytes += vf.size; variants.push(name); await putFile(`${base}/${name}.webp`, vf.path);
      }
    }
    const title = filename.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
    const rec = {
      id: mid, kind, ext, mime: MIME[ext], filename,
      title: existing ? existing.title : title, alt: existing ? existing.alt || "" : "",
      folder: existing ? existing.folder : String(req.body.folder || "Uploads"),
      size: origSize, total_bytes: origSize + variantBytes, sha256: sha, base, v,
      has_poster: kind !== "video" || variants.includes("preview"), deleted: false,
      created_at: existing ? existing.created_at : now(), updated_at: now(), ...clean,
    };
    await C("media").replaceOne({ id: mid }, rec, { upsert: true });
    invalidateAccess();
    return { duplicate: false, media: publicMedia(rec) };
  } finally { if (fs.existsSync(file) && file.startsWith(TMP_DIR)) fsp.unlink(file).catch(() => {}); }
}

// ---------- private media protection ----------
// A file is public only when a published, non-private project (or the site settings / a category cover) uses it.
let accessCache = null;
const invalidateAccess = () => { accessCache = null; };
async function accessMap() {
  if (accessCache && Date.now() - accessCache.t < 30000) return accessCache;
  const pub = new Set(); const priv = new Map();
  for (const p of await C("projects").find({ deleted: { $ne: true } }, NOID).toArray()) {
    const ids = collectMediaIds({ ...p, blocks: (p.blocks || []).filter((b) => !b?.hidden) });
    if (p.status !== "published") continue;
    if (p.visibility === "private") {
      for (const id of ids) priv.set(id, [...(priv.get(id) || []), p.id]);
      if (p.show_locked_cover && p.cover_media_id) pub.add(p.cover_media_id);
    } else ids.forEach((id) => pub.add(id));
  }
  const s = await getSettingsDoc();
  for (const k of ["resume_media_id", "portrait_media_id", "logo_media_id", "favicon_media_id"]) if (s[k]) pub.add(s[k]);
  for (const c of await C("categories").find({ cover_media_id: { $ne: null } }, NOID).toArray()) pub.add(c.cover_media_id);
  accessCache = { t: Date.now(), pub, priv };
  return accessCache;
}
const unlockedIds = (req) => { const c = readClaims(req.cookies.np_unlock || "", "unlock"); return Array.isArray(c?.sub) ? c.sub : []; };
async function canView(req, m) {
  const a = await accessMap();
  if (a.pub.has(m.id)) return true;
  if (await isAdmin(req)) return true;
  const mine = unlockedIds(req);
  return (a.priv.get(m.id) || []).some((pid) => mine.includes(pid));
}

// ---------- settings ----------
const SEED = JSON.parse(fs.readFileSync(path.join(__dirname, "seed.json"), "utf8"));
const defaultSettings = () => JSON.parse(JSON.stringify(SEED.settings).replace(/ADMIN_EMAIL_PLACEHOLDER/g, ADMIN_EMAIL));
async function getSettingsDoc() { return (await C("settings").findOne({ _key: "site" }, NOID)) || defaultSettings(); }

// ---------- projects helpers ----------
function collectMediaIds(p) {
  const ids = [];
  const walk = (x) => {
    if (Array.isArray(x)) x.forEach(walk);
    else if (x && typeof x === "object") {
      for (const [k, v] of Object.entries(x)) {
        if ((k === "media_id" || k === "poster_media_id") && typeof v === "string" && v) ids.push(v);
        else if (k === "media_ids" && Array.isArray(v)) ids.push(...v.filter((i) => typeof i === "string"));
        else walk(v);
      }
    }
  };
  if (p.cover_media_id) ids.push(p.cover_media_id);
  walk(p.blocks || []);
  return [...new Set(ids)];
}
const SUMMARY_KEYS = ["id", "slug", "title", "client", "year", "category_ids", "subcategory", "project_type", "software", "cover_media_id", "template", "visibility", "status", "sort_order", "created_at", "published_at", "description", "industry", "views", "recruiter", "deleted", "updated_at"];
function summary(p) {
  const out = {};
  for (const k of SUMMARY_KEYS) out[k] = p[k] ?? null;
  out.locked = p.visibility === "private";
  if (out.locked) out.cover_media_id = p.show_locked_cover ? p.cover_media_id ?? null : null;
  return out;
}
const SORT = { sort_order: 1, created_at: -1 };
async function publishedProjects(extra = {}) {
  return C("projects").find({ status: "published", deleted: { $ne: true }, visibility: { $ne: "unlisted" }, ...extra }, NOID).sort(SORT).toArray();
}
async function associations() {
  const assoc = {};
  const add = (id, v) => { (assoc[id] = assoc[id] || []).push(v); };
  for (const p of await C("projects").find({ deleted: { $ne: true } }, { projection: { _id: 0, id: 1, title: 1, cover_media_id: 1, blocks: 1 } }).toArray()) collectMediaIds(p).forEach((m) => add(m, { id: p.id, title: p.title }));
  const s = await getSettingsDoc();
  for (const k of ["resume_media_id", "portrait_media_id", "logo_media_id", "favicon_media_id"]) if (s[k]) add(s[k], { id: "settings", title: `Settings · ${k.replace("_media_id", "")}` });
  for (const c of await C("categories").find({ cover_media_id: { $ne: null } }, NOID).toArray()) add(c.cover_media_id, { id: "category", title: `Category · ${c.name}` });
  return assoc;
}
async function uniqueSlug(base, pid = null) {
  let slug = base, n = 2;
  while (await C("projects").findOne({ slug, id: { $ne: pid } })) { slug = `${base}-${n}`; n += 1; }
  return slug;
}
const PROJECT_DEFAULTS = { client: "", year: "", category_ids: [], subcategory: "", industry: "", duration: "", role: "", project_type: "", description: "", brief: "", challenge: "", research: "", concept: "", workflow: "", solution: "", results: "", software: [], template: "gallery", cover_media_id: null, blocks: [], status: "draft", visibility: "public", recruiter: false, sort_order: 0, views: 0, deleted: false, show_locked_cover: false, seo_description: "" };
async function buildProject(body, existing = null) {
  if (typeof body.title !== "string") invalid("title: Field required");
  const pw = body.password; delete body.password;
  for (const k of ["id", "views", "locked", "has_password", "_id"]) delete body[k];
  const doc = { ...JSON.parse(JSON.stringify(PROJECT_DEFAULTS)), ...(existing || {}), ...body };
  doc.slug = await uniqueSlug(slugify(body.slug || doc.title), existing ? existing.id : null);
  if (pw) doc.password_hash = bcrypt.hashSync(pw, 12);
  for (const b of doc.blocks) if (b && !b.id) b.id = nid();
  if (!doc.cover_media_id) { const ids = collectMediaIds({ blocks: doc.blocks }); doc.cover_media_id = ids[0] || null; }
  if (doc.status === "published" && !doc.published_at) doc.published_at = now();
  doc.updated_at = now();
  return doc;
}
async function publicCategories() {
  const cats = await C("categories").find({ hidden: false }, NOID).sort({ order: 1 }).toArray();
  const projects = await publishedProjects();
  const out = [];
  for (const c of cats) {
    const ps = projects.filter((p) => (p.category_ids || []).includes(c.id));
    if (!ps.length) continue;
    out.push({ ...c, count: ps.length, previews: ps.filter((p) => p.cover_media_id && p.visibility !== "private").map((p) => p.cover_media_id).slice(0, 4) });
  }
  return out;
}
async function bump(key) { const day = new Date().toISOString().slice(0, 10); await C("stats").updateOne({ key, day }, { $inc: { n: 1 } }, { upsert: true }); }

// =====================================================================
const app = express();
app.set("trust proxy", true);
app.disable("x-powered-by");
app.use(cookieParser());
app.use("/api", express.json({ limit: "5mb" }));
const api = express.Router();

api.get("/", (req, res) => res.json({ ok: true, client_processing: true }));

// ----- auth -----
api.post("/auth/login", H(async (req, res) => {
  rateLimit(`login:${ip(req)}`, 8, 900);
  const { email = "", password = "" } = req.body || {};
  const a = await C("admins").findOne({ email: String(email).trim().toLowerCase() });
  if (!a || !bcrypt.compareSync(String(password), a.password_hash)) fail(401, "Invalid email or password");
  res.cookie("np_admin", makeToken(a.email), cookieOpts(7 * 86400));
  res.json({ ok: true, email: a.email });
}));
api.post("/auth/logout", (req, res) => { res.clearCookie("np_admin", { path: "/" }); res.json({ ok: true }); });
api.get("/auth/me", H(async (req, res) => res.json({ admin: await isAdmin(req) })));

async function setPassword(pw) {
  await C("admins").updateOne({ email: ADMIN_EMAIL }, { $set: { password_hash: bcrypt.hashSync(pw, 12), custom: true, pw_changed_at: Math.floor(Date.now() / 1000) } });
}
api.post("/admin/password", requireAdmin, H(async (req, res) => {
  const { current = "", new: pw = "" } = req.body || {};
  if (String(pw).length < 10) invalid("new: String should have at least 10 characters");
  const a = await C("admins").findOne({ email: ADMIN_EMAIL });
  if (!bcrypt.compareSync(String(current), a.password_hash)) fail(400, "Current password is incorrect");
  await new Promise((r) => setTimeout(r, 1000));
  await setPassword(String(pw)); setAdminCookie(res); res.json({ ok: true });
}));
function siteBase(req) {
  const origin = String(req.headers.origin || "").replace(/\/+$/, "");
  const host = origin.split("://").pop();
  const allowed = new Set([SITE_URL.split("://").pop(), ...String(process.env.CORS_ORIGINS || "").split(",").map((h) => h.trim()).filter((h) => h && h !== "*").map((h) => h.split("://").pop().replace(/\/+$/, ""))]);
  if (origin.startsWith("https://") && allowed.has(host)) return origin;
  return SITE_URL;
}
api.post("/auth/forgot", H(async (req, res) => {
  rateLimit(`forgot:${ip(req)}`, 1, 60);
  rateLimit("forgot:all", 5, 3600);
  const base = siteBase(req);
  if (base) {
    const raw = crypto.randomBytes(32).toString("base64url");
    await C("password_resets").updateMany({ used: false }, { $set: { used: true } });
    await C("password_resets").insertOne({ hash: sha256(raw), used: false, expires: Math.floor(Date.now() / 1000) + 1800, created_at: now() });
    const link = `${base}/admin/reset?token=${raw}`;
    const html = `<table width="100%" cellpadding="0" cellspacing="0" style="font-family:Arial,sans-serif;color:#141414"><tr><td style="padding:24px">`
      + `<p style="font-size:18px;font-weight:bold;margin:0 0 12px">Reset your admin password</p>`
      + `<p style="margin:0 0 20px;line-height:1.5">Someone asked to reset the admin password for your portfolio. The link works once and expires in 30 minutes.</p>`
      + `<p style="margin:0 0 24px"><a href="${esc(link)}" style="background:#141414;color:#ffffff;padding:12px 20px;text-decoration:none;display:inline-block">Set a new password</a></p>`
      + `<p style="margin:0;color:#666;font-size:13px">If you didn't ask for this, ignore this email; your password stays the same.</p>`
      + `<p style="margin:24px 0 0;color:#999;font-size:12px">Nithish Prodduturi Portfolio</p></td></tr></table>`;
    await sendEmail({ to: ADMIN_EMAIL, subject: "Reset your portfolio admin password", html });
  }
  res.json({ ok: true });
}));
api.post("/auth/reset", H(async (req, res) => {
  rateLimit(`reset:${ip(req)}`, 10, 900);
  const { token = "", new: pw = "" } = req.body || {};
  if (String(pw).length < 10 || String(pw).length > 200) invalid("new: String should have at least 10 characters");
  const r = await C("password_resets").findOneAndUpdate({ hash: sha256(String(token)), used: false, expires: { $gt: Math.floor(Date.now() / 1000) } }, { $set: { used: true } });
  if (!(r && (r.value !== undefined ? r.value : r))) fail(400, "This reset link is invalid or has expired. Request a new one.");
  await new Promise((r2) => setTimeout(r2, 1000));
  await setPassword(String(pw)); setAdminCookie(res); res.json({ ok: true });
}));

// ----- media -----
api.post("/admin/uploads/chunk", requireAdmin, chunkUpload.single("chunk"), H(async (req, res) => {
  try {
    let uid = String(req.body.upload_id || "");
    const index = Number(req.body.index || 0);
    if (index === 0) uid = nid();
    if (!/^[a-f0-9]{32}$/.test(uid) || !req.file) fail(422, "Bad chunk");
    const part = path.join(TMP_DIR, `${uid}.part`);
    if (index > 0 && !fs.existsSync(part)) fail(422, "Upload expired. Please upload the file again.");
    const size = index > 0 ? (await fsp.stat(part)).size : 0;
    if (size + req.file.size > 210 * MB) fail(413, "File too large");
    await fsp.appendFile(part, await fsp.readFile(req.file.path));
    res.json({ upload_id: uid, received: size + req.file.size });
  } finally { if (req.file) fsp.unlink(req.file.path).catch(() => {}); }
}));
const mediaFields = upload.fields([{ name: "file", maxCount: 1 }, { name: "preview", maxCount: 1 }, { name: "thumb", maxCount: 1 }]);
api.post("/admin/media", requireAdmin, mediaFields, H(async (req, res) => { try { res.json(await ingest(req)); } finally { cleanup(req); } }));
api.post("/admin/media/:mid/replace", requireAdmin, mediaFields, H(async (req, res) => {
  try {
    const m = await C("media").findOne({ id: req.params.mid }, NOID);
    if (!m) fail(404, "Not found");
    res.json((await ingest(req, m)).media);
  } finally { cleanup(req); }
}));
api.post("/admin/media/:mid/pages", requireAdmin, pageUpload.fields([{ name: "md", maxCount: 1 }, { name: "hd", maxCount: 1 }]), H(async (req, res) => {
  try {
    const m = await C("media").findOne({ id: req.params.mid, kind: "pdf" }, NOID);
    if (!m) fail(404, "Not found");
    if (req.body.status === "error") { await C("media").updateOne({ id: m.id }, { $set: { "pdf.status": "error", "pdf.error": String(req.body.error || "").slice(0, 200) } }); return res.json({ ok: true }); }
    const i = Number(req.body.index);
    const md = req.files?.md?.[0], hd = req.files?.hd?.[0];
    if (!Number.isInteger(i) || i < 0 || i >= m.pdf.page_count || !md || !hd) fail(422, "Bad page");
    const bytes = md.size + hd.size;
    await putFile(`${m.base}/p${i}_md.webp`, md.path); await putFile(`${m.base}/p${i}_hd.webp`, hd.path);
    const rendered = Math.max(m.pdf.rendered || 0, i + 1);
    await C("media").updateOne({ id: m.id }, { $set: { "pdf.rendered": rendered, ...(rendered >= m.pdf.page_count ? { "pdf.status": "ready" } : {}) }, $inc: { total_bytes: bytes } });
    res.json({ ok: true, rendered });
  } finally { cleanup(req); }
}));
api.get("/admin/media", requireAdmin, H(async (req, res) => {
  const items = (await C("media").find({ deleted: truthy(req.query.deleted) }, NOID).sort({ created_at: -1 }).toArray()).map(publicMedia);
  const assoc = await associations();
  const shas = {};
  items.forEach((m) => { shas[m.sha256] = (shas[m.sha256] || 0) + 1; });
  items.forEach((m) => { m.used_in = assoc[m.id] || []; m.duplicate = shas[m.sha256] > 1; });
  res.json(items);
}));
api.patch("/admin/media/:mid", requireAdmin, H(async (req, res) => {
  const upd = {};
  for (const k of ["title", "alt", "folder", "deleted"]) if (req.body?.[k] !== undefined && req.body[k] !== null) upd[k] = k === "deleted" ? !!req.body[k] : String(req.body[k]);
  if (Object.keys(upd).length) await C("media").updateOne({ id: req.params.mid }, { $set: upd });
  invalidateAccess(); res.json({ ok: true });
}));
api.get("/media-info/:mid", H(async (req, res) => {
  const m = await C("media").findOne({ id: req.params.mid, deleted: false }, NOID);
  if (!m || !(await canView(req, m))) fail(404, "Not found");
  res.json(publicMedia(m));
}));
async function serveMedia(req, res, mid, variant, download, skipAccess = false) {
  const m = await C("media").findOne({ id: mid, deleted: false }, NOID);
  if (!m) fail(404, "File not found");
  if (!skipAccess && !(await canView(req, m))) fail(404, "File not found");
  const paths = mediaPaths(m);
  let key, ctype;
  if (/^p\d+_(md|hd)$/.test(variant) && m.kind === "pdf") { key = `${m.base}/${variant}.webp`; ctype = "image/webp"; }
  else if (paths[variant]) { key = paths[variant]; ctype = key.endsWith(`original.${m.ext}`) ? m.mime : "image/webp"; }
  else fail(404, "Variant not found");
  const file = objPath(key);
  if (!fs.existsSync(file)) fail(404, "File not available yet");
  const pub = (await accessMap()).pub.has(m.id);
  res.setHeader("Cache-Control", pub ? "public, max-age=31536000, immutable" : "private, max-age=3600");
  if (download) res.setHeader("Content-Disposition", `attachment; filename="${m.filename.replace(/[^A-Za-z0-9._ -]/g, "_")}"`);
  if (m.kind === "svg") res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'");
  res.type(ctype);
  res.sendFile(file, { acceptRanges: true, lastModified: true, cacheControl: false });
}
api.get("/media/:mid/:variant", H(async (req, res) => serveMedia(req, res, req.params.mid, req.params.variant, truthy(req.query.download))));

// ----- settings -----
api.get("/settings", H(async (req, res) => {
  const s = await getSettingsDoc();
  delete s.notify; delete s._key;
  const ids = ["resume_media_id", "portrait_media_id", "logo_media_id", "favicon_media_id"].map((k) => s[k]).filter(Boolean);
  s.media = await mediaMap(ids);
  res.json(s);
}));
api.get("/admin/settings", requireAdmin, H(async (req, res) => { const s = await getSettingsDoc(); delete s._key; res.json(s); }));
api.put("/admin/settings", requireAdmin, H(async (req, res) => {
  const body = { ...(req.body || {}) }; delete body.media; delete body._id; body._key = "site";
  await C("settings").replaceOne({ _key: "site" }, body, { upsert: true });
  invalidateAccess(); res.json({ ok: true });
}));

// ----- categories -----
const catIn = (b = {}) => {
  if (typeof b.name !== "string") invalid("name: Field required");
  return { name: b.name, slug: b.slug ?? null, description: b.description ?? "", presentation: b.presentation ?? "gallery", cover_media_id: b.cover_media_id ?? null, hidden: !!b.hidden, parent_id: b.parent_id ?? null, order: b.order ?? null };
};
api.get("/categories", H(async (req, res) => res.json(await publicCategories())));
api.get("/admin/categories", requireAdmin, H(async (req, res) => {
  const cats = await C("categories").find({}, NOID).sort({ order: 1 }).toArray();
  const counts = {};
  for (const p of await C("projects").find({ deleted: { $ne: true } }, { projection: { _id: 0, category_ids: 1 } }).toArray()) (p.category_ids || []).forEach((c) => { counts[c] = (counts[c] || 0) + 1; });
  res.json(cats.map((c) => ({ ...c, count: counts[c.id] || 0 })));
}));
api.post("/admin/categories/reorder", requireAdmin, H(async (req, res) => {
  const ids = Array.isArray(req.body) ? req.body : [];
  for (let i = 0; i < ids.length; i++) await C("categories").updateOne({ id: ids[i] }, { $set: { order: i } });
  res.json({ ok: true });
}));
api.post("/admin/categories/merge", requireAdmin, H(async (req, res) => {
  const { source_id: s, target_id: t } = req.body || {};
  for (const p of await C("projects").find({ category_ids: s }, NOID).toArray()) await C("projects").updateOne({ id: p.id }, { $set: { category_ids: [...new Set(p.category_ids.map((c) => (c === s ? t : c)))] } });
  await C("categories").deleteOne({ id: s });
  res.json({ ok: true });
}));
api.post("/admin/categories", requireAdmin, H(async (req, res) => {
  const b = catIn(req.body);
  const last = await C("categories").find({}).sort({ order: -1 }).limit(1).next();
  const doc = { ...b, id: nid(), slug: slugify(b.slug || b.name), order: b.order !== null ? b.order : last ? last.order + 1 : 0 };
  if (await C("categories").findOne({ slug: doc.slug })) doc.slug += `-${nid().slice(0, 4)}`;
  await C("categories").insertOne({ ...doc });
  invalidateAccess(); res.json(doc);
}));
api.put("/admin/categories/:cid", requireAdmin, H(async (req, res) => {
  const upd = catIn(req.body); upd.slug = slugify(upd.slug || upd.name);
  if (upd.order === null) delete upd.order;
  await C("categories").updateOne({ id: req.params.cid }, { $set: upd });
  invalidateAccess(); res.json({ ok: true });
}));
api.delete("/admin/categories/:cid", requireAdmin, H(async (req, res) => {
  const cid = req.params.cid;
  await C("categories").deleteOne({ id: cid });
  await C("categories").updateMany({ parent_id: cid }, { $set: { parent_id: null } });
  await C("projects").updateMany({}, { $pull: { category_ids: cid } });
  invalidateAccess(); res.json({ ok: true });
}));

// ----- projects -----
api.get("/projects", H(async (req, res) => {
  const items = (await publishedProjects()).map(summary);
  res.json({ projects: items, media: await mediaMap(items.map((p) => p.cover_media_id).filter(Boolean)) });
}));
api.post("/projects/:slug/unlock", H(async (req, res) => {
  rateLimit(`unlock:${ip(req)}`, 10, 600);
  const p = await C("projects").findOne({ slug: req.params.slug, deleted: { $ne: true } }, NOID);
  if (!p || !p.password_hash || !bcrypt.compareSync(String(req.body?.password || ""), p.password_hash)) fail(401, "Incorrect password");
  const ids = [...new Set([...unlockedIds(req), p.id])].slice(-20);
  res.cookie("np_unlock", makeToken(ids, "unlock", 12), cookieOpts(12 * 3600));
  res.json({ token: makeToken(p.id, "project", 12) });
}));
api.get("/projects/:slug", H(async (req, res) => {
  const admin = await isAdmin(req);
  const p = await C("projects").findOne({ slug: req.params.slug, deleted: { $ne: true } }, NOID);
  if (!p || (p.status !== "published" && !admin)) fail(404, "Project not found");
  const tok = readClaims(String(req.headers["x-project-token"] || ""), "project");
  const locked = p.visibility === "private" && !admin && tok?.sub !== p.id;
  delete p.password_hash;
  p.has_password = p.visibility === "private";
  if (locked) return res.json({ project: { ...summary(p), locked: true }, media: {}, related: [], prev: null, next: null });
  let allp = await publishedProjects();
  const cats = new Set(p.category_ids || []);
  const shares = (x) => (x.category_ids || []).some((c) => cats.has(c));
  const same = allp.filter(shares);
  if (same.length > 2) allp = same;
  const idx = allp.findIndex((x) => x.id === p.id);
  let prev = idx >= 0 && allp.length > 1 ? summary(allp[(idx - 1 + allp.length) % allp.length]) : null;
  const next = idx >= 0 && allp.length > 1 ? summary(allp[(idx + 1) % allp.length]) : null;
  if (prev && next && prev.id === next.id) prev = null;
  if (!admin) {
    p.blocks = (p.blocks || []).filter((b) => !b.hidden);
    if (p.case && typeof p.case === "object" && !Array.isArray(p.case)) {
      const hid = new Set(p.case.hidden || []);
      p.case = Object.fromEntries(Object.entries(p.case).map(([k, v]) => [k, hid.has(k) ? (Array.isArray(v) ? [] : "") : v]));
      for (const c of p.case.palette || []) if (c && typeof c === "object") delete c.review;
    }
  }
  const related = allp.filter((x) => x.id !== p.id && shares(x) && x.visibility !== "private").slice(0, 3).map(summary);
  const ids = [...collectMediaIds(p), ...related.map((r) => r.cover_media_id).filter(Boolean)];
  for (const x of [prev, next]) if (x?.cover_media_id) ids.push(x.cover_media_id);
  p.locked = false;
  res.json({ project: p, media: await mediaMap(ids), related, prev, next });
}));

api.get("/admin/projects", requireAdmin, H(async (req, res) => {
  const q = truthy(req.query.deleted) ? { deleted: true } : { deleted: { $ne: true } };
  const ps = await C("projects").find(q, NOID).sort(SORT).toArray();
  const items = ps.map((p) => ({ ...summary(p), cover_media_id: p.cover_media_id ?? null }));
  res.json({ projects: items, media: await mediaMap(items.map((p) => p.cover_media_id).filter(Boolean)) });
}));
api.post("/admin/projects/bulk", requireAdmin, H(async (req, res) => {
  const { ids = [], action: a, value = null } = req.body || {};
  const q = { id: { $in: ids } };
  const P = C("projects");
  if (a === "publish") { await P.updateMany(q, { $set: { status: "published" } }); await P.updateMany({ ...q, published_at: null }, { $set: { published_at: now() } }); }
  else if (a === "unpublish") await P.updateMany(q, { $set: { status: "draft" } });
  else if (a === "delete" || a === "restore") await P.updateMany(q, { $set: { deleted: a === "delete" } });
  else if (a === "add_category") await P.updateMany(q, { $addToSet: { category_ids: value } });
  else if (a === "remove_category") await P.updateMany(q, { $pull: { category_ids: value } });
  else if (a === "set_field" && value && typeof value === "object" && ["year", "client", "template", "visibility", "project_type", "subcategory", "recruiter"].includes(value.field)) await P.updateMany(q, { $set: { [value.field]: value.value ?? null } });
  else if (a === "reorder") { for (let i = 0; i < ids.length; i++) await P.updateOne({ id: ids[i] }, { $set: { sort_order: i } }); }
  else fail(400, "Unknown action");
  invalidateAccess(); res.json({ ok: true });
}));
const autoBlock = (m) => {
  if (m.kind === "pdf") return { id: nid(), type: "pdf", hidden: false, data: { media_id: m.id, mode: (m.pdf?.page_count || 1) > 1 ? "flipbook" : "single", allow_download: false } };
  if (m.kind === "video") return { id: nid(), type: "video", hidden: false, data: { media_id: m.id } };
  return { id: nid(), type: "image", hidden: false, data: { media_id: m.id, size: "full" } };
};
const autoTemplate = (kinds) => (kinds.size === 1 && kinds.has("pdf") ? "publication" : kinds.size === 1 && kinds.has("video") ? "video" : "gallery");
api.post("/admin/projects/batch", requireAdmin, H(async (req, res) => {
  const b = { media_ids: [], mode: "individual", category_ids: [], title: "", status: "draft", year: "", client: "", ...(req.body || {}) };
  const ms = Object.fromEntries((await C("media").find({ id: { $in: b.media_ids } }, NOID).toArray()).map((m) => [m.id, m]));
  const ordered = b.media_ids.filter((i) => ms[i]).map((i) => ms[i]);
  const groups = b.mode === "individual" ? ordered.map((m) => [m]) : [ordered];
  const created = [];
  for (const g of groups) {
    if (!g.length) continue;
    const imgs = g.filter((m) => ["image", "gif", "svg"].includes(m.kind));
    const blocks = imgs.length > 1 ? [{ id: nid(), type: "gallery", hidden: false, data: { media_ids: imgs.map((m) => m.id), layout: "masonry" } }] : imgs.map(autoBlock);
    blocks.push(...g.filter((m) => ["pdf", "video"].includes(m.kind)).map(autoBlock));
    let title = b.mode === "grouped" && b.title ? b.title : g[0].title;
    if (title === title.toLowerCase()) title = title.trim().replace(/\w\S*/g, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase());
    const doc = await buildProject({ title, category_ids: b.category_ids, blocks, status: b.status, year: b.year, client: b.client, template: autoTemplate(new Set(g.map((m) => m.kind))) });
    Object.assign(doc, { id: nid(), created_at: now() });
    await C("projects").insertOne({ ...doc });
    created.push({ id: doc.id, title: doc.title, slug: doc.slug });
  }
  invalidateAccess(); res.json({ created });
}));
api.get("/admin/projects/:pid", requireAdmin, H(async (req, res) => {
  const p = await C("projects").findOne({ id: req.params.pid }, NOID);
  if (!p) fail(404, "Not found");
  p.has_password = !!p.password_hash; delete p.password_hash;
  res.json({ project: p, media: await mediaMap(collectMediaIds(p)) });
}));
api.post("/admin/projects", requireAdmin, H(async (req, res) => {
  const doc = await buildProject({ ...(req.body || {}) });
  Object.assign(doc, { id: nid(), created_at: now() });
  await C("projects").insertOne({ ...doc });
  delete doc.password_hash; invalidateAccess(); res.json(doc);
}));
api.put("/admin/projects/:pid", requireAdmin, H(async (req, res) => {
  const ex = await C("projects").findOne({ id: req.params.pid }, NOID);
  if (!ex) fail(404, "Not found");
  const doc = await buildProject({ ...(req.body || {}) }, ex);
  if (doc.visibility !== "private") { delete doc.password_hash; await C("projects").updateOne({ id: ex.id }, { $unset: { password_hash: "" } }); }
  await C("projects").updateOne({ id: ex.id }, { $set: doc });
  delete doc.password_hash; invalidateAccess(); res.json(doc);
}));
api.post("/admin/projects/:pid/duplicate", requireAdmin, H(async (req, res) => {
  const p = await C("projects").findOne({ id: req.params.pid }, NOID);
  if (!p) fail(404, "Not found");
  Object.assign(p, { id: nid(), title: `${p.title} (copy)`, status: "draft", views: 0, created_at: now(), published_at: null });
  p.slug = await uniqueSlug(slugify(p.title));
  await C("projects").insertOne({ ...p });
  res.json({ id: p.id });
}));
api.delete("/admin/projects/:pid", requireAdmin, H(async (req, res) => { await C("projects").deleteOne({ id: req.params.pid, deleted: true }); invalidateAccess(); res.json({ ok: true }); }));

// ----- services -----
api.get("/services", H(async (req, res) => res.json(await C("services").find({ hidden: false }, NOID).sort({ order: 1 }).toArray())));
api.get("/admin/services", requireAdmin, H(async (req, res) => res.json(await C("services").find({}, NOID).sort({ order: 1 }).toArray())));
api.put("/admin/services", requireAdmin, H(async (req, res) => {
  const items = Array.isArray(req.body) ? req.body : [];
  const keep = [];
  for (let i = 0; i < items.length; i++) {
    const s = { ...items[i] }; delete s._id;
    s.id = s.id || nid(); s.order = i; if (s.hidden === undefined) s.hidden = false;
    keep.push(s.id);
    await C("services").replaceOne({ id: s.id }, s, { upsert: true });
  }
  await C("services").deleteMany({ id: { $nin: keep } });
  res.json({ ok: true });
}));

// ----- enquiries -----
const ENQ = { name: [2, 120], email: [0, 200], company: [0, 160], enquiry_type: [0, 60], project_type: [0, 100], budget: [0, 60], description: [10, 5000], timeline: [0, 100], position: [0, 120], work_location: [0, 120] };
async function notifyEnquiry(enq) {
  const n = (await getSettingsDoc()).notify || {};
  if (!n.enabled || !n.email) return;
  const rows = [["Name", enq.name], ["Email", enq.email], ["Company", enq.company], ["Type", enq.enquiry_type], ["Project", enq.project_type], ["Position", enq.position], ["Location", enq.work_location], ["Budget", enq.budget], ["Timeline", enq.timeline]]
    .map(([k, v]) => `<tr><td style="padding:6px 12px 6px 0;color:#737373;font-size:12px;text-transform:uppercase;letter-spacing:1px">${esc(k)}</td><td style="padding:6px 0;color:#141414;font-size:14px">${esc(v || "—")}</td></tr>`).join("");
  const html = `<table role="presentation" width="100%" style="background:#F5F4F0"><tr><td style="padding:32px;font-family:Arial,sans-serif">`
    + `<p style="font-size:22px;font-weight:bold;color:#141414;margin:0 0 16px">New enquiry<span style="color:#FF4D00">.</span></p>`
    + `<table role="presentation">${rows}</table><p style="font-size:14px;color:#141414;line-height:1.6;white-space:pre-wrap;border-top:1px solid #D8D4CC;padding-top:16px">${esc(enq.description)}</p>`
    + `<p style="font-size:12px;color:#737373">Sent by Nithish Prodduturi Portfolio — reply directly to respond.</p></td></tr></table>`;
  const ok = await sendEmail({ to: n.email, subject: `New enquiry — ${enq.enquiry_type} from ${enq.name.slice(0, 60)}`, html, replyTo: enq.email });
  await C("enquiries").updateOne({ id: enq.id }, { $set: { emailed: ok } });
}
api.post("/enquiries", H(async (req, res) => {
  const b = req.body || {};
  if (b.website) return res.json({ ok: true });
  const elapsed = Number(b.elapsed_ms || 0);
  const enq = {};
  for (const [k, [min, max]] of Object.entries(ENQ)) {
    const v = b[k] === undefined || b[k] === null ? (k === "enquiry_type" ? "General enquiry" : "") : String(b[k]);
    if (v.length < min) invalid(`${k}: String should have at least ${min} characters`);
    if (v.length > max) invalid(`${k}: String should have at most ${max} characters`);
    enq[k] = v;
  }
  if (elapsed > 0 && elapsed < 1200) fail(429, "That was quick! Please check your details and send again.");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(enq.email.trim())) fail(422, "Please enter a valid email address");
  rateLimit(`enq:${ip(req)}`, 5, 3600);
  Object.assign(enq, { id: nid(), read: false, emailed: false, created_at: now() });
  await C("enquiries").insertOne({ ...enq });
  res.json({ ok: true });
  notifyEnquiry(enq).catch((e) => console.warn("notify failed", e.message));
}));
api.get("/admin/enquiries", requireAdmin, H(async (req, res) => res.json(await C("enquiries").find({}, NOID).sort({ created_at: -1 }).toArray())));
api.patch("/admin/enquiries/:eid", requireAdmin, H(async (req, res) => { await C("enquiries").updateOne({ id: req.params.eid }, { $set: { read: !!req.body?.read } }); res.json({ ok: true }); }));
api.delete("/admin/enquiries/:eid", requireAdmin, H(async (req, res) => { await C("enquiries").deleteOne({ id: req.params.eid }); res.json({ ok: true }); }));

// ----- analytics, résumé, overview, export, sitemap -----
api.post("/track", H(async (req, res) => {
  rateLimit(`trk:${ip(req)}`, 120, 60);
  const { type, project_id: pid = "" } = req.body || {};
  if (type === "page") await bump("page_views");
  else if (type === "project" && pid) { await C("projects").updateOne({ id: String(pid) }, { $inc: { views: 1 } }); await bump("project_views"); }
  res.json({ ok: true });
}));
api.get("/resume", H(async (req, res) => {
  const s = await getSettingsDoc();
  if (!s.resume_media_id) fail(404, "Resume not configured");
  await bump("resume_downloads");
  await serveMedia(req, res, s.resume_media_id, "original", req.query.download === undefined ? true : truthy(req.query.download), true);
}));
api.get("/admin/overview", requireAdmin, H(async (req, res) => {
  const total = async (key) => ((await C("stats").aggregate([{ $match: { key } }, { $group: { _id: null, n: { $sum: "$n" } } }]).toArray())[0] || {}).n || 0;
  const nd = { deleted: { $ne: true } };
  const usage = (await C("media").aggregate([{ $match: { deleted: false } }, { $group: { _id: null, b: { $sum: "$total_bytes" }, n: { $sum: 1 } } }]).toArray())[0];
  res.json({
    projects: await C("projects").countDocuments(nd), published: await C("projects").countDocuments({ ...nd, status: "published" }), drafts: await C("projects").countDocuments({ ...nd, status: "draft" }),
    categories: await C("categories").countDocuments({}),
    page_views: await total("page_views"), project_views: await total("project_views"), resume_downloads: await total("resume_downloads"),
    enquiries: await C("enquiries").countDocuments({}), unread: await C("enquiries").countDocuments({ read: false }),
    storage_bytes: usage ? usage.b : 0, media_count: usage ? usage.n : 0,
    top_projects: (await C("projects").find({ ...nd, views: { $gt: 0 } }, NOID).sort({ views: -1 }).limit(5).toArray()).map(summary),
    recent_uploads: (await C("media").find({ deleted: false }, NOID).sort({ created_at: -1 }).limit(8).toArray()).map(publicMedia),
  });
}));
api.get("/admin/export", requireAdmin, H(async (req, res) => {
  const data = {};
  for (const c of ["settings", "categories", "projects", "services", "media", "enquiries", "stats"]) data[c] = await C(c).find({}, { projection: { _id: 0, password_hash: 0 } }).toArray();
  res.setHeader("Content-Disposition", `attachment; filename="portfolio-backup-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}.json"`);
  res.json(data);
}));
api.get("/admin/storage-check", requireAdmin, H(async (req, res) => {
  const r = await checkMedia(db, MEDIA_DIR);
  res.json({ media_dir: MEDIA_DIR, files_ok: r.files_ok, missing_count: r.missing.length, missing: r.missing.slice(0, 200) });
}));
const sitemap = H(async (req, res) => {
  const base = SITE_URL || `https://${req.headers["x-forwarded-host"] || req.headers.host}`;
  const urls = ["/", "/work", "/about", "/services", "/contact", ...(await publicCategories()).map((c) => `/work/${c.slug}`), ...(await publishedProjects({ visibility: "public" })).map((p) => `/project/${p.slug}`)];
  res.type("application/xml").send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((u) => `<url><loc>${base}${esc(u)}</loc></url>`).join("")}</urlset>`);
});
api.get("/sitemap.xml", sitemap);

app.use("/api", api);
app.use("/api", (req, res) => res.status(404).json({ detail: "Not Found" }));
app.get("/sitemap.xml", sitemap);

// ----- built React site + page-refresh routing -----
app.use(express.static(FRONTEND_DIR, { index: false, maxAge: "1y", setHeaders: (res, p) => { if (!p.includes(`${path.sep}static${path.sep}`)) res.setHeader("Cache-Control", "no-cache"); } }));
app.get(/^(?!\/api\/).*/, (req, res) => { res.setHeader("Cache-Control", "no-cache"); res.sendFile(path.join(FRONTEND_DIR, "index.html")); });

// ----- errors -----
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  if (err instanceof HttpError) return res.status(err.code).json({ detail: err.detail });
  if (err instanceof multer.MulterError) return res.status(err.code === "LIMIT_FILE_SIZE" ? 413 : 422).json({ detail: err.code === "LIMIT_FILE_SIZE" ? "File too large" : err.message });
  if (err.type === "entity.parse.failed") return res.status(422).json({ detail: "Invalid JSON body" });
  console.error(err);
  res.status(500).json({ detail: "Internal Server Error" });
});

// ----- startup -----
async function start() {
  await client.connect();
  const imp = process.env.IMPORT_DATA_FILE;
  if (imp && (await C("projects").countDocuments({})) === 0) {
    if (!fs.existsSync(imp)) throw new Error(`IMPORT_DATA_FILE not found: ${imp}. Fix the path (nothing was created, so the import can run on the next start).`);
    console.log("Importing portfolio data from", imp); await importData(db, imp);
  }
  await C("projects").createIndex({ slug: 1 });
  await C("media").createIndex({ id: 1 });
  await C("media").createIndex({ sha256: 1 });
  if (!(await C("admins").findOne({ email: ADMIN_EMAIL }))) {
    if (!process.env.ADMIN_PASSWORD) console.warn("No admin account yet: import your data or set ADMIN_PASSWORD for the first start.");
    else await C("admins").insertOne({ email: ADMIN_EMAIL, password_hash: bcrypt.hashSync(process.env.ADMIN_PASSWORD, 12), created_at: now() });
  }
  if (!(await C("settings").findOne({ _key: "site" }))) await C("settings").insertOne(defaultSettings());
  if ((await C("categories").countDocuments({})) === 0) {
    await C("categories").insertMany(SEED.categories.map(([name, pres], i) => ({ id: nid(), name, slug: slugify(name), description: "", presentation: pres, cover_media_id: null, hidden: false, parent_id: null, order: i })));
  }
  if ((await C("services").countDocuments({})) === 0) {
    await C("services").insertMany(SEED.services.map(([title, description, deliverables], i) => ({ id: nid(), title, description, deliverables, price: "", category_slugs: [], hidden: false, order: i })));
  }
  // remove abandoned chunked uploads older than a day
  for (const f of await fsp.readdir(TMP_DIR)) { const p = path.join(TMP_DIR, f); const st = await fsp.stat(p).catch(() => null); if (st && Date.now() - st.mtimeMs > 86400000) fsp.unlink(p).catch(() => {}); }
  const chk = await checkMedia(db, MEDIA_DIR);
  console.log(`Media check: ${chk.files_ok} files present, ${chk.missing.length} missing in ${MEDIA_DIR}`);
  app.listen(PORT, () => console.log(`Portfolio server on port ${PORT}`));
}
start().catch((e) => { console.error(e); process.exit(1); });

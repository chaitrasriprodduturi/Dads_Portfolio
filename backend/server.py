import asyncio
import hashlib
import json
import logging
import os
import re
import secrets
import time
import uuid
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from html import escape
from pathlib import Path
from typing import Any, Optional

import bcrypt
import jwt
from dotenv import load_dotenv
from fastapi import (APIRouter, BackgroundTasks, Depends, FastAPI, File, Form, HTTPException, Query, Request,
                     Response, UploadFile)
from fastapi.responses import FileResponse, JSONResponse
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool
from starlette.middleware.cors import CORSMiddleware

ROOT = Path(__file__).parent
load_dotenv(ROOT / ".env")

import media_proc as mp  # noqa: E402
from emailer import send_email  # noqa: E402
from seed_data import CATEGORIES, SERVICES, default_settings  # noqa: E402
from storage import APP_NAME, get_object, put_object  # noqa: E402

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("np")
client = AsyncIOMotorClient(os.environ["MONGO_URL"])
db = client[os.environ["DB_NAME"]]
JWT_SECRET = os.environ["JWT_SECRET"]
ADMIN_EMAIL = os.environ["ADMIN_EMAIL"].strip().lower()
CACHE = Path("/tmp/npcache")
CACHE.mkdir(exist_ok=True)

app = FastAPI()
api = APIRouter(prefix="/api")


def now():
    return datetime.now(timezone.utc).isoformat()


def nid():
    return uuid.uuid4().hex


def slugify(s: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", (s or "").lower()).strip("-")
    return s or nid()[:8]


NOID = {"_id": 0}

# ---------- rate limiting ----------
_hits: dict = defaultdict(list)


def rate_limit(key: str, limit: int, window: int):
    t = time.time()
    _hits[key] = [x for x in _hits[key] if t - x < window]
    if len(_hits[key]) >= limit:
        raise HTTPException(429, "Too many requests. Please try again shortly.")
    _hits[key].append(t)


def client_ip(req: Request) -> str:
    return (req.headers.get("x-forwarded-for") or (req.client.host if req.client else "")).split(",")[0].strip()


# ---------- auth ----------
def make_token(sub: str, kind: str = "admin", hours: int = 24 * 7) -> str:
    t = datetime.now(timezone.utc)
    return jwt.encode({"sub": sub, "k": kind, "iat": int(t.timestamp()), "exp": t + timedelta(hours=hours)}, JWT_SECRET, "HS256")


def read_claims(tok: str, kind: str = "admin") -> Optional[dict]:
    try:
        p = jwt.decode(tok, JWT_SECRET, algorithms=["HS256"])
        return p if p.get("k") == kind else None
    except Exception:  # noqa: BLE001
        return None


def read_token(tok: str, kind: str = "admin") -> Optional[str]:
    p = read_claims(tok, kind)
    return p["sub"] if p else None


async def is_admin(req: Request) -> bool:
    tok = req.cookies.get("np_admin") or (req.headers.get("authorization") or "").replace("Bearer ", "")
    c = read_claims(tok) if tok else None
    if not c:
        return False
    admin = await db.admins.find_one({"email": c["sub"]})
    return bool(admin and c.get("iat", 0) >= admin.get("pw_changed_at", 0))


async def require_admin(req: Request):
    if not await is_admin(req):
        raise HTTPException(401, "Not authenticated")
    return True


class LoginIn(BaseModel):
    email: str
    password: str


@api.post("/auth/login")
async def login(body: LoginIn, req: Request, res: Response):
    rate_limit(f"login:{client_ip(req)}", 8, 900)
    admin = await db.admins.find_one({"email": body.email.strip().lower()})
    if not admin or not bcrypt.checkpw(body.password.encode(), admin["password_hash"].encode()):
        raise HTTPException(401, "Invalid email or password")
    tok = make_token(admin["email"])
    res.set_cookie("np_admin", tok, httponly=True, secure=True, samesite="lax", max_age=7 * 86400, path="/")
    return {"ok": True, "email": admin["email"]}


@api.post("/auth/logout")
async def logout(res: Response):
    res.delete_cookie("np_admin", path="/")
    return {"ok": True}


@api.get("/auth/me")
async def me(req: Request):
    return {"admin": await is_admin(req)}


class PwIn(BaseModel):
    current: str
    new: str = Field(min_length=10)


async def set_password(new: str):
    await db.admins.update_one({"email": ADMIN_EMAIL}, {"$set": {"password_hash": bcrypt.hashpw(new.encode(), bcrypt.gensalt()).decode(),
                                                          "custom": True, "pw_changed_at": int(time.time())}})


@api.post("/admin/password", dependencies=[Depends(require_admin)])
async def change_password(body: PwIn, res: Response):
    admin = await db.admins.find_one({"email": ADMIN_EMAIL})
    if not bcrypt.checkpw(body.current.encode(), admin["password_hash"].encode()):
        raise HTTPException(400, "Current password is incorrect")
    await set_password(body.new)
    res.set_cookie("np_admin", make_token(ADMIN_EMAIL), httponly=True, secure=True, samesite="lax", max_age=7 * 86400, path="/")
    return {"ok": True}


def site_base(req: Request) -> str:
    """Reset links only ever point at this app: the visitor's origin if it is a known app host, else SITE_URL."""
    fallback = os.environ.get("SITE_URL", "").rstrip("/")
    origin = (req.headers.get("origin") or "").rstrip("/")
    host = origin.split("://", 1)[-1]
    allowed = {fallback.split("://", 1)[-1]} | {h.strip().split("://", 1)[-1].rstrip("/") for h in os.environ.get("CORS_ORIGINS", "").split(",") if h.strip() not in ("", "*")}
    if origin.startswith("https://") and (host in allowed or host.endswith((".emergentagent.com", ".emergent.host"))):
        return origin
    return fallback


@api.post("/auth/forgot")
async def forgot_password(req: Request):
    rate_limit(f"forgot:{client_ip(req)}", 1, 60)
    rate_limit("forgot:all", 5, 3600)
    base = site_base(req)
    if base:
        raw = secrets.token_urlsafe(32)
        await db.password_resets.update_many({"used": False}, {"$set": {"used": True}})
        await db.password_resets.insert_one({"hash": hashlib.sha256(raw.encode()).hexdigest(), "used": False,
                                             "expires": int(time.time()) + 1800, "created_at": now()})
        link = f"{base}/admin/reset?token={raw}"
        html = (f'<table width="100%" cellpadding="0" cellspacing="0" style="font-family:Arial,sans-serif;color:#141414"><tr><td style="padding:24px">'
                f'<p style="font-size:18px;font-weight:bold;margin:0 0 12px">Reset your admin password</p>'
                f'<p style="margin:0 0 20px;line-height:1.5">Someone asked to reset the admin password for your portfolio. The link works once and expires in 30 minutes.</p>'
                f'<p style="margin:0 0 24px"><a href="{escape(link)}" style="background:#141414;color:#ffffff;padding:12px 20px;text-decoration:none;display:inline-block">Set a new password</a></p>'
                f'<p style="margin:0;color:#666;font-size:13px">If you didn\'t ask for this, ignore this email; your password stays the same.</p>'
                f'<p style="margin:24px 0 0;color:#999;font-size:12px">Nithish Prodduturi Portfolio</p></td></tr></table>')
        await send_email(to=[ADMIN_EMAIL], subject="Reset your portfolio admin password", html=html)
    return {"ok": True}


class ResetIn(BaseModel):
    token: str
    new: str = Field(min_length=10, max_length=200)


@api.post("/auth/reset")
async def reset_password(body: ResetIn, req: Request, res: Response):
    rate_limit(f"reset:{client_ip(req)}", 10, 900)
    h = hashlib.sha256(body.token.encode()).hexdigest()
    r = await db.password_resets.find_one_and_update({"hash": h, "used": False, "expires": {"$gt": int(time.time())}}, {"$set": {"used": True}})
    if not r:
        raise HTTPException(400, "This reset link is invalid or has expired. Request a new one.")
    await set_password(body.new)
    res.set_cookie("np_admin", make_token(ADMIN_EMAIL), httponly=True, secure=True, samesite="lax", max_age=7 * 86400, path="/")
    return {"ok": True}


# ---------- media ----------
def media_paths(m: dict) -> dict:
    base, ext = m["base"], m["ext"]
    orig = f"{base}/original.{ext}"
    p = {"original": orig, "preview": f"{base}/preview.webp", "thumb": f"{base}/thumb.webp"}
    if m["kind"] in ("svg",):
        p["preview"] = p["thumb"] = orig
    if m["kind"] == "gif":
        p["preview"] = orig
    if m["kind"] == "video" and not m.get("has_poster"):
        p.pop("preview"); p.pop("thumb")
    return p


def cache_file(path: str) -> Path:
    return CACHE / hashlib.sha1(path.encode()).hexdigest()


async def store(path: str, data: bytes, ctype: str):
    await run_in_threadpool(put_object, path, data, ctype)
    cache_file(path).write_bytes(data)


def public_media(m: dict) -> dict:
    keys = ["id", "kind", "ext", "filename", "title", "alt", "width", "height", "duration", "v", "pdf", "size", "folder", "created_at", "total_bytes", "sha256"]
    out = {k: m.get(k) for k in keys if k in m}
    if out.get("pdf"):
        out["pdf"] = {k: v for k, v in out["pdf"].items()}
    out["has_poster"] = m.get("has_poster", m["kind"] != "video")
    return out


async def render_pdf_pages(mid: str, base: str, data: bytes, start: int = 0):
    try:
        doc = await run_in_threadpool(mp.pdf_open, data)
        n = doc.page_count
        for i in range(start, n):
            md = await run_in_threadpool(mp.render_page, doc, i, 1100)
            hd = await run_in_threadpool(mp.render_page, doc, i, 2400)
            await store(f"{base}/p{i}_md.webp", md, "image/webp")
            await store(f"{base}/p{i}_hd.webp", hd, "image/webp")
            await db.media.update_one({"id": mid}, {"$set": {"pdf.rendered": i + 1}, "$inc": {"total_bytes": len(md) + len(hd)}})
        await db.media.update_one({"id": mid}, {"$set": {"pdf.status": "ready"}})
        doc.close()
    except Exception as e:  # noqa: BLE001
        log.exception("pdf render failed")
        await db.media.update_one({"id": mid}, {"$set": {"pdf.status": "error", "pdf.error": str(e)[:200]}})


async def ingest(data: bytes, filename: str, folder: str, bg: BackgroundTasks, existing: dict | None = None) -> dict:
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    kind = mp.KIND_BY_EXT.get(ext)
    if not kind:
        raise HTTPException(415, f"Unsupported file type: .{ext or '?'}")
    if len(data) > mp.MAX_SIZE[kind]:
        raise HTTPException(413, f"File too large (max {mp.MAX_SIZE[kind] // mp.MB} MB for {kind})")
    if not mp.sniff_ok(ext, data):
        raise HTTPException(415, "File content does not match its extension")
    mid = existing["id"] if existing else nid()
    v = (existing.get("v", 1) + 1) if existing else 1
    base = f"{APP_NAME}/media/{mid}/v{v}"
    try:
        if kind == "image":
            info, variants = await run_in_threadpool(mp.process_image, data, ext)
        elif kind == "gif":
            info, variants = await run_in_threadpool(mp.process_gif, data)
        elif kind == "svg":
            data, info = await run_in_threadpool(mp.sanitize_svg, data)
            variants = {}
        elif kind == "video":
            info, variants = await run_in_threadpool(mp.process_video, data, ext)
        else:
            info, variants = await run_in_threadpool(mp.process_pdf, data)
    except HTTPException:
        raise
    except Exception as e:  # noqa: BLE001
        raise HTTPException(422, f"Could not process file: {str(e)[:120]}")
    sha = hashlib.sha256(data).hexdigest()
    try:
        await store(f"{base}/original.{ext}", data, mp.MIME[ext])
        for name, blob in variants.items():
            await store(f"{base}/{name}.webp", blob, "image/webp")
    except Exception as e:  # noqa: BLE001
        log.exception("storage failed")
        raise HTTPException(502, f"Storage unavailable: {str(e)[:100]}")
    title = re.sub(r"[_\-]+", " ", filename.rsplit(".", 1)[0]).strip()
    rec = {"id": mid, "kind": kind, "ext": ext, "mime": mp.MIME[ext], "filename": filename,
           "title": existing.get("title") if existing else title, "alt": existing.get("alt", "") if existing else "",
           "folder": existing.get("folder") if existing else (folder or "Uploads"),
           "size": len(data), "total_bytes": len(data) + sum(len(b) for b in variants.values()),
           "sha256": sha, "base": base, "v": v, "has_poster": kind != "video" or "preview" in variants,
           "deleted": False, "created_at": existing.get("created_at") if existing else now(), "updated_at": now(), **info}
    await db.media.replace_one({"id": mid}, rec, upsert=True)
    if kind == "pdf":
        bg.add_task(render_pdf_pages, mid, base, data)
    return public_media(rec)


@api.post("/admin/media", dependencies=[Depends(require_admin)])
async def upload_media(bg: BackgroundTasks, file: UploadFile = File(...), folder: str = Form("Uploads"), force: bool = Form(False)):
    data = await file.read()
    sha = hashlib.sha256(data).hexdigest()
    if not force:
        dup = await db.media.find_one({"sha256": sha, "deleted": False}, NOID)
        if dup:
            return {"duplicate": True, "media": public_media(dup)}
    return {"duplicate": False, "media": await ingest(data, file.filename or "file", folder, bg)}


@api.post("/admin/media/{mid}/replace", dependencies=[Depends(require_admin)])
async def replace_media(mid: str, bg: BackgroundTasks, file: UploadFile = File(...)):
    m = await db.media.find_one({"id": mid}, NOID)
    if not m:
        raise HTTPException(404, "Not found")
    return await ingest(await file.read(), file.filename or m["filename"], m["folder"], bg, existing=m)


async def associations() -> dict:
    assoc = defaultdict(list)
    async for p in db.projects.find({"deleted": {"$ne": True}}, {"_id": 0, "id": 1, "title": 1, "cover_media_id": 1, "blocks": 1}):
        for mid in collect_media_ids(p):
            assoc[mid].append({"id": p["id"], "title": p["title"]})
    s = await get_settings_doc()
    for k in ("resume_media_id", "portrait_media_id", "logo_media_id", "favicon_media_id"):
        if s.get(k):
            assoc[s[k]].append({"id": "settings", "title": f"Settings · {k.replace('_media_id', '')}"})
    async for c in db.categories.find({"cover_media_id": {"$ne": None}}, NOID):
        assoc[c["cover_media_id"]].append({"id": "category", "title": f"Category · {c['name']}"})
    return assoc


@api.get("/admin/media", dependencies=[Depends(require_admin)])
async def list_media(deleted: bool = False):
    items = [public_media(m) async for m in db.media.find({"deleted": deleted}, NOID).sort("created_at", -1)]
    assoc = await associations()
    shas = defaultdict(int)
    for m in items:
        shas[m.get("sha256")] += 1
    for m in items:
        m["used_in"] = assoc.get(m["id"], [])
        m["duplicate"] = shas[m.get("sha256")] > 1
    return items


class MediaPatch(BaseModel):
    title: Optional[str] = None
    alt: Optional[str] = None
    folder: Optional[str] = None
    deleted: Optional[bool] = None


@api.patch("/admin/media/{mid}", dependencies=[Depends(require_admin)])
async def patch_media(mid: str, body: MediaPatch):
    upd = {k: v for k, v in body.model_dump().items() if v is not None}
    await db.media.update_one({"id": mid}, {"$set": upd})
    return {"ok": True}


@api.get("/media-info/{mid}")
async def media_info(mid: str):
    m = await db.media.find_one({"id": mid, "deleted": False}, NOID)
    if not m:
        raise HTTPException(404, "Not found")
    return public_media(m)


@api.get("/media/{mid}/{variant}")
async def serve_media(mid: str, variant: str, download: bool = False):
    m = await db.media.find_one({"id": mid, "deleted": False}, NOID)
    if not m:
        raise HTTPException(404, "File not found")
    paths = media_paths(m)
    pm = re.fullmatch(r"p(\d+)_(md|hd)", variant)
    if pm and m["kind"] == "pdf":
        path, ctype = f"{m['base']}/{variant}.webp", "image/webp"
    elif variant in paths:
        path = paths[variant]
        ctype = m["mime"] if path.endswith("original." + m["ext"]) else "image/webp"
    else:
        raise HTTPException(404, "Variant not found")
    f = cache_file(path)
    if not f.exists():
        try:
            data, _ = await run_in_threadpool(get_object, path)
        except Exception:  # noqa: BLE001
            raise HTTPException(404, "File not available yet")
        f.write_bytes(data)
    headers = {"Cache-Control": "public, max-age=31536000, immutable"}
    if download:
        headers["Content-Disposition"] = f'attachment; filename="{re.sub(r"[^A-Za-z0-9._ -]", "_", m["filename"])}"'
    if m["kind"] == "svg":
        headers["Content-Security-Policy"] = "default-src 'none'; style-src 'unsafe-inline'"
    return FileResponse(f, media_type=ctype, headers=headers)


# ---------- settings ----------
async def get_settings_doc() -> dict:
    s = await db.settings.find_one({"_key": "site"}, NOID)
    return s or default_settings(ADMIN_EMAIL)


@api.get("/settings")
async def public_settings():
    s = await get_settings_doc()
    s.pop("notify", None)
    s.pop("_key", None)
    ids = [s.get(k) for k in ("resume_media_id", "portrait_media_id", "logo_media_id", "favicon_media_id") if s.get(k)]
    s["media"] = {m["id"]: public_media(m) async for m in db.media.find({"id": {"$in": ids}, "deleted": False}, NOID)}
    return s


@api.get("/admin/settings", dependencies=[Depends(require_admin)])
async def admin_settings():
    s = await get_settings_doc()
    s.pop("_key", None)
    return s


@api.put("/admin/settings", dependencies=[Depends(require_admin)])
async def put_settings(body: dict):
    body.pop("media", None)
    body["_key"] = "site"
    await db.settings.replace_one({"_key": "site"}, body, upsert=True)
    return {"ok": True}


# ---------- categories ----------
class CategoryIn(BaseModel):
    name: str
    slug: Optional[str] = None
    description: str = ""
    presentation: str = "gallery"
    cover_media_id: Optional[str] = None
    hidden: bool = False
    parent_id: Optional[str] = None
    order: Optional[int] = None


async def published_projects(extra: dict | None = None):
    q = {"status": "published", "deleted": {"$ne": True}, "visibility": {"$ne": "unlisted"}}
    q.update(extra or {})
    return [p async for p in db.projects.find(q, NOID).sort([("sort_order", 1), ("created_at", -1)])]


@api.get("/categories")
async def public_categories():
    cats = [c async for c in db.categories.find({"hidden": False}, NOID).sort("order", 1)]
    projects = await published_projects()
    out = []
    for c in cats:
        ps = [p for p in projects if c["id"] in p.get("category_ids", [])]
        if not ps:
            continue
        previews = [p["cover_media_id"] for p in ps if p.get("cover_media_id") and p.get("visibility") != "private"][:4]
        out.append({**c, "count": len(ps), "previews": previews})
    return out


@api.get("/admin/categories", dependencies=[Depends(require_admin)])
async def admin_categories():
    cats = [c async for c in db.categories.find({}, NOID).sort("order", 1)]
    counts = defaultdict(int)
    async for p in db.projects.find({"deleted": {"$ne": True}}, {"_id": 0, "category_ids": 1}):
        for cid in p.get("category_ids", []):
            counts[cid] += 1
    for c in cats:
        c["count"] = counts[c["id"]]
    return cats


@api.post("/admin/categories", dependencies=[Depends(require_admin)])
async def create_category(body: CategoryIn):
    last = await db.categories.find_one({}, sort=[("order", -1)])
    doc = {**body.model_dump(), "id": nid(), "slug": slugify(body.slug or body.name),
           "order": body.order if body.order is not None else (last["order"] + 1 if last else 0)}
    if await db.categories.find_one({"slug": doc["slug"]}):
        doc["slug"] += "-" + nid()[:4]
    await db.categories.insert_one(doc.copy())
    return doc


@api.put("/admin/categories/{cid}", dependencies=[Depends(require_admin)])
async def update_category(cid: str, body: CategoryIn):
    upd = body.model_dump()
    upd["slug"] = slugify(body.slug or body.name)
    if upd["order"] is None:
        upd.pop("order")
    await db.categories.update_one({"id": cid}, {"$set": upd})
    return {"ok": True}


@api.delete("/admin/categories/{cid}", dependencies=[Depends(require_admin)])
async def delete_category(cid: str):
    await db.categories.delete_one({"id": cid})
    await db.categories.update_many({"parent_id": cid}, {"$set": {"parent_id": None}})
    await db.projects.update_many({}, {"$pull": {"category_ids": cid}})
    return {"ok": True}


@api.post("/admin/categories/reorder", dependencies=[Depends(require_admin)])
async def reorder_categories(ids: list[str]):
    for i, cid in enumerate(ids):
        await db.categories.update_one({"id": cid}, {"$set": {"order": i}})
    return {"ok": True}


class MergeIn(BaseModel):
    source_id: str
    target_id: str


@api.post("/admin/categories/merge", dependencies=[Depends(require_admin)])
async def merge_categories(body: MergeIn):
    async for p in db.projects.find({"category_ids": body.source_id}, NOID):
        ids = [body.target_id if c == body.source_id else c for c in p["category_ids"]]
        await db.projects.update_one({"id": p["id"]}, {"$set": {"category_ids": list(dict.fromkeys(ids))}})
    await db.categories.delete_one({"id": body.source_id})
    return {"ok": True}


# ---------- projects ----------
def collect_media_ids(p: dict) -> list[str]:
    ids = []

    def walk(x):
        if isinstance(x, dict):
            for k, v in x.items():
                if k in ("media_id", "poster_media_id") and isinstance(v, str) and v:
                    ids.append(v)
                elif k == "media_ids" and isinstance(v, list):
                    ids.extend([i for i in v if isinstance(i, str)])
                else:
                    walk(v)
        elif isinstance(x, list):
            for i in x:
                walk(i)
    if p.get("cover_media_id"):
        ids.append(p["cover_media_id"])
    walk(p.get("blocks", []))
    return list(dict.fromkeys(ids))


def summary(p: dict) -> dict:
    keys = ["id", "slug", "title", "client", "year", "category_ids", "subcategory", "project_type", "software",
            "cover_media_id", "template", "visibility", "status", "sort_order", "created_at", "published_at",
            "description", "industry", "views", "recruiter", "deleted", "updated_at"]
    out = {k: p.get(k) for k in keys}
    out["locked"] = p.get("visibility") == "private"
    if out["locked"]:
        out["cover_media_id"] = p.get("cover_media_id") if p.get("show_locked_cover") else None
    return out


async def media_map(ids: list[str]) -> dict:
    return {m["id"]: public_media(m) async for m in db.media.find({"id": {"$in": ids}, "deleted": False}, NOID)}


@api.get("/projects")
async def list_projects():
    ps = await published_projects()
    items = [summary(p) for p in ps]
    return {"projects": items, "media": await media_map([p["cover_media_id"] for p in items if p.get("cover_media_id")])}


class UnlockIn(BaseModel):
    password: str


@api.post("/projects/{slug}/unlock")
async def unlock_project(slug: str, body: UnlockIn, req: Request):
    rate_limit(f"unlock:{client_ip(req)}", 10, 600)
    p = await db.projects.find_one({"slug": slug, "deleted": {"$ne": True}}, NOID)
    if not p or not p.get("password_hash") or not bcrypt.checkpw(body.password.encode(), p["password_hash"].encode()):
        raise HTTPException(401, "Incorrect password")
    return {"token": make_token(p["id"], "project", 12)}


@api.get("/projects/{slug}")
async def get_project(slug: str, req: Request):
    admin = await is_admin(req)
    p = await db.projects.find_one({"slug": slug, "deleted": {"$ne": True}}, NOID)
    if not p or (p.get("status") != "published" and not admin):
        raise HTTPException(404, "Project not found")
    locked = p.get("visibility") == "private" and not admin and read_token(req.headers.get("x-project-token", ""), "project") != p["id"]
    p.pop("password_hash", None)
    p["has_password"] = True if p.get("visibility") == "private" else False
    if locked:
        return {"project": {**summary(p), "locked": True}, "media": {}, "related": [], "prev": None, "next": None}
    allp = await published_projects()
    same = [x for x in allp if set(x.get("category_ids", [])) & set(p.get("category_ids", []))]
    if len(same) > 2:
        allp = same
    idx = next((i for i, x in enumerate(allp) if x["id"] == p["id"]), None)
    prev = summary(allp[idx - 1]) if idx is not None and len(allp) > 1 else None
    nxt = summary(allp[(idx + 1) % len(allp)]) if idx is not None and len(allp) > 1 else None
    if prev and nxt and prev["id"] == nxt["id"]:
        prev = None
    if not admin:
        p["blocks"] = [b for b in p.get("blocks", []) if not b.get("hidden")]
        cs = p.get("case")
        if isinstance(cs, dict):
            hid = set(cs.get("hidden") or [])
            p["case"] = {k: ([] if isinstance(v, list) else "") if k in hid else v for k, v in cs.items()}
            for c in p["case"].get("palette") or []:
                c.pop("review", None)
    related = [summary(x) for x in allp if x["id"] != p["id"] and set(x.get("category_ids", [])) & set(p.get("category_ids", [])) and x.get("visibility") != "private"][:3]
    ids = collect_media_ids(p) + [r["cover_media_id"] for r in related if r.get("cover_media_id")]
    for x in (prev, nxt):
        if x and x.get("cover_media_id"):
            ids.append(x["cover_media_id"])
    p["locked"] = False
    return {"project": p, "media": await media_map(ids), "related": related, "prev": prev, "next": nxt}


class ProjectIn(BaseModel):
    model_config = {"extra": "allow"}
    title: str
    slug: Optional[str] = None
    password: Optional[str] = None


async def unique_slug(base: str, pid: str | None = None) -> str:
    slug, n = base, 2
    while await db.projects.find_one({"slug": slug, "id": {"$ne": pid}}):
        slug, n = f"{base}-{n}", n + 1
    return slug


PROJECT_DEFAULTS = {"client": "", "year": "", "category_ids": [], "subcategory": "", "industry": "", "duration": "",
                    "role": "", "project_type": "", "description": "", "brief": "", "challenge": "", "research": "",
                    "concept": "", "workflow": "", "solution": "", "results": "", "software": [], "template": "gallery",
                    "cover_media_id": None, "blocks": [], "status": "draft", "visibility": "public", "recruiter": False,
                    "sort_order": 0, "views": 0, "deleted": False, "show_locked_cover": False, "seo_description": ""}


async def build_project(body: dict, existing: dict | None = None) -> dict:
    pw = body.pop("password", None)
    body.pop("id", None); body.pop("views", None); body.pop("locked", None); body.pop("has_password", None)
    doc = {**PROJECT_DEFAULTS, **(existing or {}), **body}
    doc["slug"] = await unique_slug(slugify(body.get("slug") or doc["title"]), existing and existing["id"])
    if pw:
        doc["password_hash"] = bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()
    for b in doc["blocks"]:
        b.setdefault("id", nid())
    if not doc.get("cover_media_id"):
        ids = collect_media_ids({"blocks": doc["blocks"]})
        doc["cover_media_id"] = ids[0] if ids else None
    if doc["status"] == "published" and not doc.get("published_at"):
        doc["published_at"] = now()
    doc["updated_at"] = now()
    return doc


@api.get("/admin/projects", dependencies=[Depends(require_admin)])
async def admin_projects(deleted: bool = False):
    q = {"deleted": True} if deleted else {"deleted": {"$ne": True}}
    ps = [p async for p in db.projects.find(q, NOID).sort([("sort_order", 1), ("created_at", -1)])]
    items = [{**summary(p), "cover_media_id": p.get("cover_media_id")} for p in ps]
    return {"projects": items, "media": await media_map([p["cover_media_id"] for p in items if p.get("cover_media_id")])}


@api.get("/admin/projects/{pid}", dependencies=[Depends(require_admin)])
async def admin_project(pid: str):
    p = await db.projects.find_one({"id": pid}, NOID)
    if not p:
        raise HTTPException(404, "Not found")
    p["has_password"] = bool(p.pop("password_hash", None))
    return {"project": p, "media": await media_map(collect_media_ids(p))}


@api.post("/admin/projects", dependencies=[Depends(require_admin)])
async def create_project(body: ProjectIn):
    doc = await build_project(body.model_dump())
    doc.update({"id": nid(), "created_at": now()})
    await db.projects.insert_one(doc.copy())
    doc.pop("password_hash", None)
    return doc


@api.put("/admin/projects/{pid}", dependencies=[Depends(require_admin)])
async def update_project(pid: str, body: ProjectIn):
    ex = await db.projects.find_one({"id": pid}, NOID)
    if not ex:
        raise HTTPException(404, "Not found")
    doc = await build_project(body.model_dump(), ex)
    if doc.get("visibility") != "private":
        doc.pop("password_hash", None)
        await db.projects.update_one({"id": pid}, {"$unset": {"password_hash": ""}})
    await db.projects.update_one({"id": pid}, {"$set": doc})
    doc.pop("password_hash", None)
    return doc


@api.post("/admin/projects/{pid}/duplicate", dependencies=[Depends(require_admin)])
async def duplicate_project(pid: str):
    p = await db.projects.find_one({"id": pid}, NOID)
    if not p:
        raise HTTPException(404, "Not found")
    p.update({"id": nid(), "title": p["title"] + " (copy)", "status": "draft", "views": 0, "created_at": now(), "published_at": None})
    p["slug"] = await unique_slug(slugify(p["title"]))
    await db.projects.insert_one(p.copy())
    return {"id": p["id"]}


@api.delete("/admin/projects/{pid}", dependencies=[Depends(require_admin)])
async def purge_project(pid: str):
    await db.projects.delete_one({"id": pid, "deleted": True})
    return {"ok": True}


class BulkIn(BaseModel):
    ids: list[str]
    action: str
    value: Any = None


@api.post("/admin/projects/bulk", dependencies=[Depends(require_admin)])
async def bulk_projects(body: BulkIn):
    q = {"id": {"$in": body.ids}}
    a = body.action
    if a == "publish":
        await db.projects.update_many(q, {"$set": {"status": "published"}})
        await db.projects.update_many({**q, "published_at": None}, {"$set": {"published_at": now()}})
    elif a == "unpublish":
        await db.projects.update_many(q, {"$set": {"status": "draft"}})
    elif a in ("delete", "restore"):
        await db.projects.update_many(q, {"$set": {"deleted": a == "delete"}})
    elif a == "add_category":
        await db.projects.update_many(q, {"$addToSet": {"category_ids": body.value}})
    elif a == "remove_category":
        await db.projects.update_many(q, {"$pull": {"category_ids": body.value}})
    elif a == "set_field" and isinstance(body.value, dict) and body.value.get("field") in ("year", "client", "template", "visibility", "project_type", "subcategory", "recruiter"):
        await db.projects.update_many(q, {"$set": {body.value["field"]: body.value.get("value")}})
    elif a == "reorder":
        for i, pid in enumerate(body.ids):
            await db.projects.update_one({"id": pid}, {"$set": {"sort_order": i}})
    else:
        raise HTTPException(400, "Unknown action")
    return {"ok": True}


class BatchIn(BaseModel):
    media_ids: list[str]
    mode: str = "individual"
    category_ids: list[str] = []
    title: str = ""
    status: str = "draft"
    year: str = ""
    client: str = ""


def auto_block(m: dict) -> dict:
    if m["kind"] == "pdf":
        mode = "flipbook" if (m.get("pdf") or {}).get("page_count", 1) > 1 else "single"
        return {"id": nid(), "type": "pdf", "hidden": False, "data": {"media_id": m["id"], "mode": mode, "allow_download": False}}
    if m["kind"] == "video":
        return {"id": nid(), "type": "video", "hidden": False, "data": {"media_id": m["id"]}}
    return {"id": nid(), "type": "image", "hidden": False, "data": {"media_id": m["id"], "size": "full"}}


def auto_template(kinds: set) -> str:
    if kinds == {"pdf"}:
        return "publication"
    if kinds == {"video"}:
        return "video"
    return "gallery"


@api.post("/admin/projects/batch", dependencies=[Depends(require_admin)])
async def batch_create(body: BatchIn):
    ms = {m["id"]: m async for m in db.media.find({"id": {"$in": body.media_ids}}, NOID)}
    ordered = [ms[i] for i in body.media_ids if i in ms]
    groups = [[m] for m in ordered] if body.mode == "individual" else [ordered]
    created = []
    for g in groups:
        if not g:
            continue
        imgs = [m for m in g if m["kind"] in ("image", "gif", "svg")]
        blocks = ([{"id": nid(), "type": "gallery", "hidden": False, "data": {"media_ids": [m["id"] for m in imgs], "layout": "masonry"}}] if len(imgs) > 1 else [auto_block(m) for m in imgs])
        blocks += [auto_block(m) for m in g if m["kind"] in ("pdf", "video")]
        title = body.title if body.mode == "grouped" and body.title else g[0]["title"]
        doc = await build_project({"title": title.strip().title() if title.islower() else title, "category_ids": body.category_ids, "blocks": blocks,
                                   "status": body.status, "year": body.year, "client": body.client,
                                   "template": auto_template({m["kind"] for m in g})})
        doc.update({"id": nid(), "created_at": now()})
        await db.projects.insert_one(doc.copy())
        created.append({"id": doc["id"], "title": doc["title"], "slug": doc["slug"]})
    return {"created": created}


# ---------- services ----------
@api.get("/services")
async def public_services():
    return [s async for s in db.services.find({"hidden": False}, NOID).sort("order", 1)]


@api.get("/admin/services", dependencies=[Depends(require_admin)])
async def admin_services():
    return [s async for s in db.services.find({}, NOID).sort("order", 1)]


@api.put("/admin/services", dependencies=[Depends(require_admin)])
async def save_services(items: list[dict]):
    keep = []
    for i, s in enumerate(items):
        s.update({"id": s.get("id") or nid(), "order": i})
        s.setdefault("hidden", False)
        keep.append(s["id"])
        await db.services.replace_one({"id": s["id"]}, s.copy(), upsert=True)
    await db.services.delete_many({"id": {"$nin": keep}})  # explicit admin removal only
    return {"ok": True}


# ---------- enquiries ----------
class EnquiryIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: str = Field(max_length=200)
    company: str = Field("", max_length=160)
    enquiry_type: str = Field("General enquiry", max_length=60)
    project_type: str = Field("", max_length=100)
    budget: str = Field("", max_length=60)
    description: str = Field(min_length=10, max_length=5000)
    timeline: str = Field("", max_length=100)
    position: str = Field("", max_length=120)
    work_location: str = Field("", max_length=120)
    website: str = ""
    elapsed_ms: int = 0


async def notify_enquiry(enq: dict):
    s = await get_settings_doc()
    n = s.get("notify") or {}
    if not n.get("enabled") or not n.get("email"):
        return
    rows = "".join(f'<tr><td style="padding:6px 12px 6px 0;color:#737373;font-size:12px;text-transform:uppercase;letter-spacing:1px">{escape(k)}</td><td style="padding:6px 0;color:#141414;font-size:14px">{escape(str(v) or "—")}</td></tr>'
                   for k, v in [("Name", enq["name"]), ("Email", enq["email"]), ("Company", enq["company"]), ("Type", enq["enquiry_type"]),
                                ("Project", enq["project_type"]), ("Position", enq.get("position", "")), ("Location", enq.get("work_location", "")), ("Budget", enq["budget"]), ("Timeline", enq["timeline"])])
    html = (f'<table role="presentation" width="100%" style="background:#F5F4F0"><tr><td style="padding:32px;font-family:Arial,sans-serif">'
            f'<p style="font-size:22px;font-weight:bold;color:#141414;margin:0 0 16px">New enquiry<span style="color:#FF4D00">.</span></p>'
            f'<table role="presentation">{rows}</table><p style="font-size:14px;color:#141414;line-height:1.6;white-space:pre-wrap;border-top:1px solid #D8D4CC;padding-top:16px">{escape(enq["description"])}</p>'
            f'<p style="font-size:12px;color:#737373">Sent by {escape("Nithish Prodduturi Portfolio")} — reply directly to respond.</p></td></tr></table>')
    ok = await send_email(to=[n["email"]], subject=f"New enquiry — {enq['enquiry_type']} from {enq['name'][:60]}", html=html,
                          reply_to=enq["email"], idempotency_key=f"enq-{enq['id']}")
    await db.enquiries.update_one({"id": enq["id"]}, {"$set": {"emailed": ok}})


@api.post("/enquiries")
async def create_enquiry(body: EnquiryIn, req: Request, bg: BackgroundTasks):
    if body.website:
        return {"ok": True}
    if 0 < body.elapsed_ms < 1200:
        raise HTTPException(429, "That was quick! Please check your details and send again.")
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", body.email.strip()):
        raise HTTPException(422, "Please enter a valid email address")
    rate_limit(f"enq:{client_ip(req)}", 5, 3600)
    enq = {**body.model_dump(exclude={"website", "elapsed_ms"}), "id": nid(), "read": False, "emailed": False, "created_at": now()}
    await db.enquiries.insert_one(enq.copy())
    bg.add_task(notify_enquiry, enq)
    return {"ok": True}


@api.get("/admin/enquiries", dependencies=[Depends(require_admin)])
async def list_enquiries():
    return [e async for e in db.enquiries.find({}, NOID).sort("created_at", -1)]


@api.patch("/admin/enquiries/{eid}", dependencies=[Depends(require_admin)])
async def patch_enquiry(eid: str, body: dict):
    await db.enquiries.update_one({"id": eid}, {"$set": {"read": bool(body.get("read"))}})
    return {"ok": True}


@api.delete("/admin/enquiries/{eid}", dependencies=[Depends(require_admin)])
async def delete_enquiry(eid: str):
    await db.enquiries.delete_one({"id": eid})
    return {"ok": True}


# ---------- analytics ----------
class TrackIn(BaseModel):
    type: str
    path: str = ""
    project_id: str = ""


@api.post("/track")
async def track(body: TrackIn, req: Request):
    rate_limit(f"trk:{client_ip(req)}", 120, 60)
    day = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    if body.type == "page":
        await db.stats.update_one({"key": "page_views", "day": day}, {"$inc": {"n": 1}}, upsert=True)
    elif body.type == "project" and body.project_id:
        await db.projects.update_one({"id": body.project_id}, {"$inc": {"views": 1}})
        await db.stats.update_one({"key": "project_views", "day": day}, {"$inc": {"n": 1}}, upsert=True)
    return {"ok": True}


@api.get("/resume")
async def resume(download: bool = True):
    s = await get_settings_doc()
    if not s.get("resume_media_id"):
        raise HTTPException(404, "Resume not configured")
    day = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    await db.stats.update_one({"key": "resume_downloads", "day": day}, {"$inc": {"n": 1}}, upsert=True)
    return await serve_media(s["resume_media_id"], "original", download=download)


@api.get("/admin/overview", dependencies=[Depends(require_admin)])
async def overview():
    async def total(key):
        r = await db.stats.aggregate([{"$match": {"key": key}}, {"$group": {"_id": None, "n": {"$sum": "$n"}}}]).to_list(1)
        return r[0]["n"] if r else 0
    nd = {"deleted": {"$ne": True}}
    usage = await db.media.aggregate([{"$match": {"deleted": False}}, {"$group": {"_id": None, "b": {"$sum": "$total_bytes"}, "n": {"$sum": 1}}}]).to_list(1)
    top = [summary(p) async for p in db.projects.find({**nd, "views": {"$gt": 0}}, NOID).sort("views", -1).limit(5)]
    recent = [public_media(m) async for m in db.media.find({"deleted": False}, NOID).sort("created_at", -1).limit(8)]
    return {
        "projects": await db.projects.count_documents(nd),
        "published": await db.projects.count_documents({**nd, "status": "published"}),
        "drafts": await db.projects.count_documents({**nd, "status": "draft"}),
        "categories": await db.categories.count_documents({}),
        "page_views": await total("page_views"), "project_views": await total("project_views"),
        "resume_downloads": await total("resume_downloads"),
        "enquiries": await db.enquiries.count_documents({}), "unread": await db.enquiries.count_documents({"read": False}),
        "storage_bytes": usage[0]["b"] if usage else 0, "media_count": usage[0]["n"] if usage else 0,
        "top_projects": top, "recent_uploads": recent,
    }


@api.get("/admin/export", dependencies=[Depends(require_admin)])
async def export():
    data = {}
    for c in ("settings", "categories", "projects", "services", "media", "enquiries", "stats"):
        data[c] = [d async for d in db[c].find({}, {"_id": 0, "password_hash": 0})]
    return JSONResponse(data, headers={"Content-Disposition": f'attachment; filename="portfolio-backup-{datetime.now().strftime("%Y%m%d")}.json"'})


MIGRATION_DIR = Path("/root/np-deploy/out")


@api.get("/admin/migration/files", dependencies=[Depends(require_admin)])
async def migration_files():
    files = sorted(MIGRATION_DIR.glob("*.zip")) if MIGRATION_DIR.exists() else []
    return [{"name": f.name, "size": f.stat().st_size} for f in files]


@api.get("/admin/migration/files/{name}", dependencies=[Depends(require_admin)])
async def migration_file(name: str):
    f = MIGRATION_DIR / name
    if not re.fullmatch(r"[A-Za-z0-9._-]+\.zip", name) or not f.is_file():
        raise HTTPException(404, "Not found")
    return FileResponse(f, media_type="application/zip", filename=name, headers={"Cache-Control": "no-store"})


@api.get("/sitemap.xml")
async def sitemap(req: Request):
    host = req.headers.get("x-forwarded-host") or req.headers.get("host")
    base = f"https://{host}"
    urls = ["/", "/work", "/about", "/services", "/contact"]
    urls += [f"/work/{c['slug']}" for c in await public_categories()]
    urls += [f"/project/{p['slug']}" for p in await published_projects({"visibility": "public"})]
    body = "".join(f"<url><loc>{base}{escape(u)}</loc></url>" for u in urls)
    return Response(f'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{body}</urlset>', media_type="application/xml")


@api.get("/")
async def root():
    return {"ok": True}


app.include_router(api)
app.add_middleware(CORSMiddleware, allow_credentials=True, allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
                   allow_methods=["*"], allow_headers=["*"])


async def resume_pdf_renders():
    async for m in db.media.find({"kind": "pdf", "deleted": False, "pdf.status": "processing"}, NOID):
        try:
            data, _ = await run_in_threadpool(get_object, f"{m['base']}/original.{m['ext']}")
            await render_pdf_pages(m["id"], m["base"], data, m["pdf"].get("rendered", 0))
        except Exception:  # noqa: BLE001
            log.exception("resume render failed")


@app.on_event("startup")
async def startup():
    asyncio.create_task(resume_pdf_renders())
    await db.projects.create_index("slug")
    await db.media.create_index("id")
    await db.media.create_index("sha256")
    if not await db.admins.find_one({"email": ADMIN_EMAIL}):
        pw = os.environ["ADMIN_PASSWORD"]
        await db.admins.insert_one({"email": ADMIN_EMAIL, "password_hash": bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode(), "created_at": now()})
    if not await db.settings.find_one({"_key": "site"}):
        await db.settings.insert_one(default_settings(ADMIN_EMAIL))
    if await db.categories.count_documents({}) == 0:
        for i, (name, pres) in enumerate(CATEGORIES):
            await db.categories.insert_one({"id": nid(), "name": name, "slug": slugify(name), "description": "", "presentation": pres,
                                            "cover_media_id": None, "hidden": False, "parent_id": None, "order": i})
    if await db.services.count_documents({}) == 0:
        for i, (t, d, dl) in enumerate(SERVICES):
            await db.services.insert_one({"id": nid(), "title": t, "description": d, "deliverables": dl, "price": "",
                                          "category_slugs": [], "hidden": False, "order": i})


@app.on_event("shutdown")
async def shutdown():
    client.close()

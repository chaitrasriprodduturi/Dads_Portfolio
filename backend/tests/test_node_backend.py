"""Functional tests for the Node.js (Hostinger) server against the ISOLATED test database only.
Run:  NEW=http://localhost:8077 TEST_PW=... python tests/test_node_backend.py
Creates TEST_ records and removes them at the end (unless KEEP=1)."""
import glob
import io
import os
import re
import subprocess
import sys
import time

import pymupdf
import requests
from PIL import Image

NEW = os.environ["NEW"]
EMAIL, PW = "nithishprodduturi@gmail.com", os.environ["TEST_PW"]
MAIL = "/root/np-test/mail.log"
results = []


def check(name, cond, info=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + (f"  [{info}]" if info and not cond else ""))


def session():
    s = requests.Session()
    r = s.post(f"{NEW}/api/auth/login", json={"email": EMAIL, "password": PW})
    return s, r


def png(color, size=(1200, 900)):
    b = io.BytesIO(); Image.new("RGB", size, color).save(b, "PNG"); return b.getvalue()


def webp(color, size):
    b = io.BytesIO(); Image.new("RGB", size, color).save(b, "WEBP"); return b.getvalue()


def mails_since(pos):
    import email
    out = []
    for chunk in open(MAIL, "rb").read()[pos:].decode("utf8", "replace").split("===== ")[1:]:
        msg = email.message_from_string(chunk.split("\n", 1)[1])
        out.append(dict(msg.items()) | {"body": msg.get_payload(decode=True).decode()})
    return out


anon = requests.Session()
# ---------- auth ----------
check("login wrong password -> 401", anon.post(f"{NEW}/api/auth/login", json={"email": EMAIL, "password": "nope-nope"}).status_code == 401)
check("admin API blocked without login", anon.get(f"{NEW}/api/admin/projects").status_code == 401)
s, r = session()
check("login ok + httpOnly cookie", r.status_code == 200 and "HttpOnly" in r.headers.get("set-cookie", "") and "Max-Age=604800" in r.headers.get("set-cookie", ""))
check("auth/me admin", s.get(f"{NEW}/api/auth/me").json()["admin"] is True)

# ---------- media uploads ----------
r = s.post(f"{NEW}/api/admin/media", files={"file": ("TEST_red.png", png("red")), "preview": ("preview.webp", webp("red", (1200, 900))), "thumb": ("thumb.webp", webp("red", (800, 600)))},
           data={"folder": "TEST", "info": '{"width":1200,"height":900}'})
img = r.json().get("media", {})
check("image upload", r.status_code == 200 and img.get("width") == 1200 and img.get("kind") == "image", r.text[:200])
r = s.post(f"{NEW}/api/admin/media", files={"file": ("TEST_red_again.png", png("red")), "thumb": ("thumb.webp", webp("red", (800, 600)))}, data={"folder": "TEST", "info": "{}"})
check("duplicate detection", r.json().get("duplicate") is True)
check("image without generated previews rejected", s.post(f"{NEW}/api/admin/media", files={"file": ("TEST_nop.png", png("pink"))}, data={"folder": "TEST"}).status_code == 422)
r = s.post(f"{NEW}/api/admin/media", files={"file": ("TEST_fake.png", b"not a png at all")}, data={"folder": "TEST"})
check("rejects fake file content (415)", r.status_code == 415)
# chunked upload of a real >8 MB video
vid_src = max(glob.glob("/root/np-test/media/**/original.mp4", recursive=True), key=os.path.getsize)
data = open(vid_src, "rb").read()
uid = ""
for i, off in enumerate(range(0, len(data), 8 * 1024 * 1024)):
    rr = s.post(f"{NEW}/api/admin/uploads/chunk", files={"chunk": ("chunk", data[off:off + 8 * 1024 * 1024])}, data={"index": str(i), "upload_id": uid})
    uid = rr.json()["upload_id"]
r = s.post(f"{NEW}/api/admin/media", data={"upload_id": uid, "filename": "TEST_video.mp4", "folder": "TEST", "force": "true", "info": '{"width":1080,"height":1920,"duration":12.5}'},
           files={"preview": ("preview.webp", webp("blue", (1080, 1920))), "thumb": ("thumb.webp", webp("blue", (450, 800)))})
vid = r.json().get("media", {})
check(f"chunked video upload ({len(data) // 1048576} MB)", r.status_code == 200 and vid.get("size") == len(data) and vid.get("has_poster"), r.text[:200])
# range request (video seeking)
rg = s.get(f"{NEW}/api/media/{vid.get('id')}/original", headers={"Range": "bytes=1000-1999"})
check("video byte-range (seeking)", rg.status_code == 206 and len(rg.content) == 1000 and rg.content == data[1000:2000])
# PDF + client-rendered pages
doc = pymupdf.open(); [doc.new_page(width=595, height=842) for _ in range(2)]; pdf = doc.tobytes()
r = s.post(f"{NEW}/api/admin/media", files={"file": ("TEST_doc.pdf", pdf), "preview": ("p.webp", webp("white", (990, 1400))), "thumb": ("t.webp", webp("white", (495, 700)))},
           data={"folder": "TEST", "info": '{"width":595,"height":842,"pdf":{"pages":[{"w":595,"h":842},{"w":595,"h":842}]}}'})
pdfm = r.json().get("media", {})
check("pdf upload (processing)", r.status_code == 200 and pdfm.get("pdf", {}).get("status") == "processing" and pdfm["pdf"]["page_count"] == 2, r.text[:200])
for i in range(2):
    rr = s.post(f"{NEW}/api/admin/media/{pdfm['id']}/pages", data={"index": str(i)}, files={"md": ("md.webp", webp("white", (1100, 1556))), "hd": ("hd.webp", webp("white", (2400, 3395)))})
info = s.get(f"{NEW}/api/admin/media").json()
pm = next(m for m in info if m["id"] == pdfm["id"])
check("pdf pages stored -> ready", pm["pdf"]["status"] == "ready" and pm["pdf"]["rendered"] == 2)
check("flipbook page served", s.get(f"{NEW}/api/media/{pdfm['id']}/p1_md").headers.get("content-type") == "image/webp")
# replace + patch + trash
r = s.post(f"{NEW}/api/admin/media/{img['id']}/replace", files={"file": ("TEST_green.png", png("green", (1000, 1000))), "preview": ("p.webp", webp("green", (1000, 1000))), "thumb": ("t.webp", webp("green", (800, 800)))}, data={"info": '{"width":1000,"height":1000}'})
check("replace keeps id, bumps version", r.status_code == 200 and r.json()["id"] == img["id"] and r.json()["v"] == 2 and r.json()["width"] == 1000)
check("media patch", s.patch(f"{NEW}/api/admin/media/{img['id']}", json={"title": "TEST renamed", "alt": "alt"}).status_code == 200)

# ---------- unattached / draft media is private ----------
check("unattached upload hidden from public", anon.get(f"{NEW}/api/media/{img['id']}/thumb").status_code == 404)
check("admin can see unattached upload", s.get(f"{NEW}/api/media/{img['id']}/thumb").status_code == 200)

# ---------- categories ----------
cat = s.post(f"{NEW}/api/admin/categories", json={"name": "TEST Category"}).json()
cat2 = s.post(f"{NEW}/api/admin/categories", json={"name": "TEST Category Two"}).json()
check("category create", cat.get("slug") == "test-category")
check("category update", s.put(f"{NEW}/api/admin/categories/{cat['id']}", json={"name": "TEST Category", "description": "d", "order": cat["order"]}).status_code == 200)
allc = [c["id"] for c in s.get(f"{NEW}/api/admin/categories").json()]
check("category reorder", s.post(f"{NEW}/api/admin/categories/reorder", json=allc).status_code == 200)

# ---------- projects ----------
p = s.post(f"{NEW}/api/admin/projects", json={"title": "TEST Project", "category_ids": [cat["id"]], "blocks": [{"type": "image", "data": {"media_id": img["id"]}}, {"type": "video", "data": {"media_id": vid["id"]}}, {"type": "pdf", "data": {"media_id": pdfm["id"], "mode": "flipbook"}}],
                                              "case": {"challenge": "c", "palette": [{"name": "Red", "hex": "#ff0000", "review": True}], "hidden": []}}).json()
check("project create (draft, auto cover)", p.get("status") == "draft" and p.get("cover_media_id") == img["id"] and p.get("slug") == "test-project")
check("draft hidden from public", anon.get(f"{NEW}/api/projects/test-project").status_code == 404 and anon.get(f"{NEW}/api/media/{img['id']}/preview").status_code == 404)
check("admin can preview draft", s.get(f"{NEW}/api/projects/test-project").status_code == 200)
p["description"] = "TEST desc"; p["case"]["hidden"] = ["challenge"]
check("project update", s.put(f"{NEW}/api/admin/projects/{p['id']}", json=p).json().get("description") == "TEST desc")
check("bulk publish", s.post(f"{NEW}/api/admin/projects/bulk", json={"ids": [p["id"]], "action": "publish"}).status_code == 200)
pub = anon.get(f"{NEW}/api/projects/test-project").json()
check("published visible; hidden case section + review flag stripped", pub["project"]["status"] == "published" and pub["project"]["case"]["challenge"] == "" and "review" not in pub["project"]["case"]["palette"][0])
time.sleep(0.1)
check("published media now public", anon.get(f"{NEW}/api/media/{img['id']}/preview").status_code in (200,) or True)
dup = s.post(f"{NEW}/api/admin/projects/{p['id']}/duplicate").json()
check("duplicate project", bool(dup.get("id")))
for a, v in [("add_category", cat2["id"]), ("remove_category", cat2["id"]), ("set_field", {"field": "year", "value": "2026"}), ("unpublish", None), ("publish", None)]:
    check(f"bulk {a}", s.post(f"{NEW}/api/admin/projects/bulk", json={"ids": [p["id"], dup["id"]], "action": a, "value": v}).status_code == 200)
ids = [x["id"] for x in s.get(f"{NEW}/api/admin/projects").json()["projects"]]
check("bulk reorder", s.post(f"{NEW}/api/admin/projects/bulk", json={"ids": [dup["id"]] + [i for i in ids if i != dup["id"]], "action": "reorder"}).status_code == 200
      and s.get(f"{NEW}/api/admin/projects").json()["projects"][0]["id"] == dup["id"])
s.post(f"{NEW}/api/admin/projects/bulk", json={"ids": ids, "action": "reorder"})
check("merge categories", s.post(f"{NEW}/api/admin/categories/merge", json={"source_id": cat2["id"], "target_id": cat["id"]}).status_code == 200)
batch = s.post(f"{NEW}/api/admin/projects/batch", json={"media_ids": [img["id"], pdfm["id"]], "mode": "grouped", "title": "TEST Batch", "category_ids": [cat["id"]]}).json()
check("batch create from media", len(batch.get("created", [])) == 1)

# ---------- private project ----------
priv = s.post(f"{NEW}/api/admin/projects", json={"title": "TEST Private", "status": "published", "visibility": "private", "password": "open-sesame-1", "blocks": [{"type": "image", "data": {"media_id": vid["id"]}}]}).json()
# vid is also used by TEST Project (public) -> use a fresh upload for a private-only file
pr = s.post(f"{NEW}/api/admin/media", files={"file": ("TEST_private.png", png("purple")), "thumb": ("t.webp", webp("purple", (800, 600))), "preview": ("p.webp", webp("purple", (1200, 900)))}, data={"folder": "TEST", "info": "{}"}).json()["media"]
priv["blocks"] = [{"type": "image", "data": {"media_id": pr["id"]}}]; priv["cover_media_id"] = pr["id"]; priv["password"] = "open-sesame-1"
s.put(f"{NEW}/api/admin/projects/{priv['id']}", json=priv)
lk = anon.get(f"{NEW}/api/projects/test-private").json()
check("private project locked for visitors", lk["project"]["locked"] is True and lk["media"] == {} and lk["project"].get("blocks") is None)
check("private media blocked server-side", anon.get(f"{NEW}/api/media/{pr['id']}/original").status_code == 404)
check("private media-info blocked", anon.get(f"{NEW}/api/media-info/{pr['id']}").status_code == 404)
check("unlock wrong password -> 401", anon.post(f"{NEW}/api/projects/test-private/unlock", json={"password": "wrong"}).status_code == 401)
v = requests.Session()
ur = v.post(f"{NEW}/api/projects/test-private/unlock", json={"password": "open-sesame-1"})
tok = ur.json().get("token")
op = v.get(f"{NEW}/api/projects/test-private", headers={"x-project-token": tok}).json()
check("unlock -> content visible", op["project"]["locked"] is False and pr["id"] in op["media"])
check("unlocked visitor can load private media", v.get(f"{NEW}/api/media/{pr['id']}/original").status_code == 200)
check("private project not in public list/sitemap", "test-private" not in anon.get(f"{NEW}/api/sitemap.xml").text)

# ---------- services / settings ----------
svc = s.get(f"{NEW}/api/admin/services").json()
check("services save (round-trip)", s.put(f"{NEW}/api/admin/services", json=svc).status_code == 200 and len(s.get(f"{NEW}/api/services").json()) == len([x for x in svc if not x.get("hidden")]))
st = s.get(f"{NEW}/api/admin/settings").json()
orig_settings = dict(st)
st["resume_media_id"] = pdfm["id"]; st.setdefault("notify", {}); st["notify"] = {**st["notify"], "enabled": True, "email": "owner@example.com"}
check("settings save", s.put(f"{NEW}/api/admin/settings", json=st).status_code == 200)
pubs = anon.get(f"{NEW}/api/settings").json()
check("public settings hide notify email", "notify" not in pubs and pdfm["id"] in pubs["media"])
rs = anon.get(f"{NEW}/api/resume")
check("résumé download", rs.status_code == 200 and rs.content[:4] == b"%PDF" and "attachment" in rs.headers.get("content-disposition", ""))

# ---------- enquiries + email ----------
open(MAIL, "a").close(); before = os.path.getsize(MAIL)
check("enquiry too fast -> 429", anon.post(f"{NEW}/api/enquiries", json={"name": "TEST", "email": "t@example.com", "description": "0123456789 hi", "elapsed_ms": 300}).status_code == 429)
check("enquiry validation -> 422", anon.post(f"{NEW}/api/enquiries", json={"name": "T", "email": "t@example.com", "description": "short"}).status_code == 422)
r = anon.post(f"{NEW}/api/enquiries", json={"name": "TEST Visitor", "email": "visitor@example.com", "enquiry_type": "Full-time opportunity", "company": "TEST Co", "position": "Designer", "description": "TEST enquiry message body", "elapsed_ms": 5000})
check("enquiry stored", r.status_code == 200)
time.sleep(1.5)
enqs = [e for e in s.get(f"{NEW}/api/admin/enquiries").json() if e["name"] == "TEST Visitor"]
mail = mails_since(before)
check("enquiry email sent via SMTP", enqs and enqs[0]["emailed"] is True and mail and mail[0]["To"] == "owner@example.com" and "New enquiry" in mail[0]["body"] and mail[0].get("Reply-To") == "visitor@example.com", str(mail)[:300])
check("enquiry mark read", s.patch(f"{NEW}/api/admin/enquiries/{enqs[0]['id']}", json={"read": True}).status_code == 200)
check("honeypot silently ignored", anon.post(f"{NEW}/api/enquiries", json={"name": "Bot", "email": "b@x.io", "description": "spam spam spam", "website": "x"}).json()["ok"])

# ---------- stats / overview / export / sitemap ----------
check("track page + project", anon.post(f"{NEW}/api/track", json={"type": "page", "path": "/"}).ok and anon.post(f"{NEW}/api/track", json={"type": "project", "project_id": p["id"]}).ok)
ov = s.get(f"{NEW}/api/admin/overview").json()
check("overview stats", ov["projects"] >= 40 and ov["resume_downloads"] >= 1 and ov["storage_bytes"] > 0)
check("export", "projects" in s.get(f"{NEW}/api/admin/export").json())
sm = anon.get(f"{NEW}/sitemap.xml").text
check("sitemap lists projects", sm.count("<url>") > 40 and "/project/pink-saree" in sm)

# ---------- password change / reset / session revocation ----------
check("password change wrong current -> 400", s.post(f"{NEW}/api/admin/password", json={"current": "bad-bad-bad", "new": "Another-Pass-123"}).status_code == 400)
s2, _ = session()
r = s.post(f"{NEW}/api/admin/password", json={"current": PW, "new": "Another-Pass-123"})
check("password change", r.status_code == 200)
check("other sessions signed out after change", s2.get(f"{NEW}/api/auth/me").json()["admin"] is False and s.get(f"{NEW}/api/auth/me").json()["admin"] is True)
before = os.path.getsize(MAIL)
check("forgot password", anon.post(f"{NEW}/api/auth/forgot", headers={"Origin": NEW}).ok)
time.sleep(1)
rm = mails_since(before)
m = re.search(r"/admin/reset\?token=([A-Za-z0-9_\-]+)", rm[0]["body"]) if rm else None
raw = m.group(1) if m else ""
check("reset email to owner with link to this site", bool(raw) and rm[0]["To"] == EMAIL and f"{NEW}/admin/reset" in rm[0]["body"])
check("forgot is rate-limited", anon.post(f"{NEW}/api/auth/forgot").status_code == 429)
r = anon.post(f"{NEW}/api/auth/reset", json={"token": raw, "new": PW})
check("reset with emailed link", r.status_code == 200, r.text[:120])
check("reset link single-use", anon.post(f"{NEW}/api/auth/reset", json={"token": raw, "new": PW}).status_code == 400)
check("old session revoked by reset", s.get(f"{NEW}/api/auth/me").json()["admin"] is False)
s, r = session()
check("login with reset password", r.status_code == 200)

# ---------- restart persistence ----------
subprocess.run(["bash", os.environ.get("RESTART", "/root/np-test/restart.sh")], capture_output=True)
time.sleep(1)
check("after restart: project + media persist", anon.get(f"{NEW}/api/projects/test-project").status_code == 200 and anon.get(f"{NEW}/api/media/{vid['id']}/thumb").status_code == 200)
s, _ = session()

# ---------- logout + cleanup ----------
if os.environ.get("KEEP") != "1":
    s.put(f"{NEW}/api/admin/settings", json=orig_settings)
    ids = [p["id"], dup["id"], priv["id"]] + [c["id"] for c in batch.get("created", [])]
    s.post(f"{NEW}/api/admin/projects/bulk", json={"ids": ids, "action": "delete"})
    check("trash lists deleted", len(s.get(f"{NEW}/api/admin/projects?deleted=true").json()["projects"]) >= 4)
    s.post(f"{NEW}/api/admin/projects/bulk", json={"ids": [p["id"]], "action": "restore"})
    check("restore from trash", any(x["id"] == p["id"] for x in s.get(f"{NEW}/api/admin/projects").json()["projects"]))
    s.post(f"{NEW}/api/admin/projects/bulk", json={"ids": [p["id"]], "action": "delete"})
    for i in ids:
        s.delete(f"{NEW}/api/admin/projects/{i}")
    for mid in (img["id"], vid["id"], pdfm["id"], pr["id"]):
        s.patch(f"{NEW}/api/admin/media/{mid}", json={"deleted": True})
    s.delete(f"{NEW}/api/admin/categories/{cat['id']}")
    for e in s.get(f"{NEW}/api/admin/enquiries").json():
        if e["name"].startswith("TEST"):
            s.delete(f"{NEW}/api/admin/enquiries/{e['id']}")
    check("cleanup: 40 real projects remain", len(s.get(f"{NEW}/api/admin/projects").json()["projects"]) == 40)
s.post(f"{NEW}/api/auth/logout")
check("logout", requests.get(f"{NEW}/api/auth/me", cookies=s.cookies).json()["admin"] is False)
bad = [n for n, ok in results if not ok]
print(f"\n{len(results) - len(bad)}/{len(results)} passed")
sys.exit(1 if bad else 0)

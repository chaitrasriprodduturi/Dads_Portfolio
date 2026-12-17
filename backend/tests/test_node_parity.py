"""Parity check: the Node.js server (isolated copy of the data) must return the same JSON as the original FastAPI server.
Run:  OLD=http://localhost:8001 NEW=http://localhost:8077 TEST_PW=... python tests/test_node_parity.py
The original server is only read from (admin GETs use a short-lived token signed with its own secret; no password is used or changed)."""
import hashlib
import json
import os
import sys
import time
from pathlib import Path

import jwt
import requests
from dotenv import dotenv_values

OLD, NEW = os.environ["OLD"], os.environ["NEW"]
EMAIL, PW = "nithishprodduturi@gmail.com", os.environ["TEST_PW"]


def token(base):
    if base == OLD:
        sec = dotenv_values(Path(__file__).parents[1] / ".env")["JWT_SECRET"]
        t = int(time.time())
        return jwt.encode({"sub": EMAIL, "k": "admin", "iat": t, "exp": t + 3600}, sec, "HS256")
    r = requests.post(f"{base}/api/auth/login", json={"email": EMAIL, "password": PW})
    r.raise_for_status()
    return r.headers["set-cookie"].split("np_admin=")[1].split(";")[0]


def norm(x):
    return json.loads(json.dumps(x, sort_keys=True))


def first_diff(a, b, p=""):
    if p.endswith(".views") or p.endswith(".views_total"):
        return None
    if isinstance(a, (int, float)) and isinstance(b, (int, float)) and not isinstance(a, bool):
        return None if a == b else f"{p}: {a} != {b}"
    if type(a) is not type(b):
        return f"{p}: {json.dumps(a)[:120]} != {json.dumps(b)[:120]}"
    if isinstance(a, dict):
        for k in sorted(set(a) | set(b)):
            if k not in a or k not in b:
                return f"{p}.{k}: missing on {'old' if k not in a else 'new'}"
            d = first_diff(a[k], b[k], f"{p}.{k}")
            if d:
                return d
    elif isinstance(a, list):
        if len(a) != len(b):
            return f"{p}: len {len(a)} != {len(b)}"
        for i, (x, y) in enumerate(zip(a, b)):
            d = first_diff(x, y, f"{p}[{i}]")
            if d:
                return d
    elif a != b:
        return f"{p}: {json.dumps(a)[:120]} != {json.dumps(b)[:120]}"
    return None


fails = []


def same(path, admin=False, ignore=()):
    h_old = {"Authorization": f"Bearer {T_OLD}"} if admin else {}
    h_new = {"Authorization": f"Bearer {T_NEW}"} if admin else {}
    a, b = requests.get(OLD + path, headers=h_old), requests.get(NEW + path, headers=h_new)
    if a.status_code != b.status_code:
        fails.append(f"{path}: status {a.status_code} vs {b.status_code}")
        return None
    ja, jb = norm(a.json()), norm(b.json())
    for k in ignore:
        if isinstance(ja, dict):
            ja.pop(k, None); jb.pop(k, None)
    if ja != jb and first_diff(ja, jb):
        fails.append(f"{path}{' (admin)' if admin else ''}: {first_diff(ja, jb)}")
    return ja


T_OLD, T_NEW = token(OLD), token(NEW)
for p in ["/api/settings", "/api/categories", "/api/services", "/api/auth/me"]:
    same(p)
projects = same("/api/projects")
for pr in projects["projects"]:
    same(f"/api/projects/{pr['slug']}")
    same(f"/api/projects/{pr['slug']}", admin=True)
for p in ["/api/admin/projects", "/api/admin/settings", "/api/admin/categories", "/api/admin/services", "/api/admin/enquiries", "/api/admin/media", "/api/admin/projects?deleted=true", "/api/admin/media?deleted=true"]:
    same(p, admin=True)
same("/api/admin/overview", admin=True, ignore=("page_views", "project_views", "top_projects"))
admin_ps = requests.get(NEW + "/api/admin/projects", headers={"Authorization": f"Bearer {T_NEW}"}).json()["projects"]
for pr in admin_ps:
    same(f"/api/admin/projects/{pr['id']}", admin=True)
# byte-identical media for every variant
media = requests.get(NEW + "/api/admin/media", headers={"Authorization": f"Bearer {T_NEW}"}).json()
n = 0
for m in media:
    vs = ["original", "thumb"] + ([f"p{i}_md" for i in range((m.get("pdf") or {}).get("rendered", 0))] if m["kind"] == "pdf" else [])
    for v in vs:
        if v == "thumb" and not m.get("has_poster"):
            continue
        a = requests.get(f"{OLD}/api/media/{m['id']}/{v}", headers={"Authorization": f"Bearer {T_OLD}"})
        b = requests.get(f"{NEW}/api/media/{m['id']}/{v}", headers={"Authorization": f"Bearer {T_NEW}"})
        n += 1
        if a.status_code != b.status_code or hashlib.sha256(a.content).digest() != hashlib.sha256(b.content).digest():
            fails.append(f"media {m['id']}/{v}: {a.status_code}/{b.status_code} bytes differ")
print(f"projects={len(projects['projects'])} admin_projects={len(admin_ps)} media_files_compared={n}")
print("FAILS:", len(fails))
for f in fails[:40]:
    print(" -", f)
sys.exit(1 if fails else 0)

"""One-off: import case studies from the owner's markdown into existing projects (matched by slug).
Backs up every project document first. Titles, overview, brand, deliverable and the case-study dict are set;
slugs, IDs, media and blocks are untouched. HEX values are sampled from the project's own artwork."""
import asyncio, io, json, os, re, sys
from datetime import datetime, timezone
import requests
from PIL import Image
from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient

load_dotenv()
db = AsyncIOMotorClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
LOCAL = "http://localhost:8001/api/media"

REF = {"white": "#FFFFFF", "black": "#111111", "red": "#D0202A", "gold": "#C9A13B", "yellow": "#F2C81E", "blue": "#2363C9",
       "orange": "#EE7A1F", "navy": "#1B2A55", "charcoal": "#2E2E30", "pink": "#E87AA4", "green": "#3A9A47", "deep green": "#1F5A33",
       "cream": "#F1E6CC", "brown": "#7A4A2A", "pale grey": "#D9D9D6", "lime": "#A6CE39", "ivory": "#F6F1E3", "forest green": "#2C5E2E",
       "amber": "#E8A317", "violet": "#7A4BB5", "turquoise": "#2BB3B1", "teal": "#1E7F7E", "tan": "#C8A27A", "soft pink": "#F2C4CF",
       "soft gold": "#D8BE7A", "sage green": "#9CB08A", "plum": "#6E2F5A", "peach": "#F6B99A", "pale gold": "#E6D39A",
       "pale blue": "#BBD7EE", "off-white": "#F4F1EA", "mint green": "#A9DCC2", "light green": "#C5E3A6", "leaf green": "#5DA83A",
       "lavender": "#B9A7D9", "honey gold": "#D99A2B", "grey": "#8C8C8C", "deep red": "#8E1B1F", "deep brown": "#4A2A18",
       "dark brown": "#3E2416", "crimson": "#B3122E", "coral": "#F0735E", "burgundy": "#6D1A2A", "blush pink": "#F1B9B9"}


def lab(rgb):
    def f(c):
        c /= 255
        return ((c + 0.055) / 1.055) ** 2.4 if c > 0.04045 else c / 12.92
    r, g, b = (f(x) for x in rgb)
    x, y, z = (r * .4124 + g * .3576 + b * .1805) / .95047, r * .2126 + g * .7152 + b * .0722, (r * .0193 + g * .1192 + b * .9505) / 1.08883
    t = lambda v: v ** (1 / 3) if v > .008856 else 7.787 * v + 16 / 116
    return 116 * t(y) - 16, 500 * (t(x) - t(y)), 200 * (t(y) - t(z))


def de(a, b):
    return sum((p - q) ** 2 for p, q in zip(lab(a), lab(b))) ** .5


hx = lambda rgb: "#%02X%02X%02X" % tuple(rgb)
unhx = lambda h: tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def parse(md: str):
    out = []
    for chunk in re.split(r"\n---\n", md):
        m = re.search(r"^# \d+ — (.+)$", chunk, re.M)
        u = re.search(r"/project/([\w-]+)\)", chunk)
        if not m or not u:
            continue
        field = lambda k: (re.search(rf"^\*\*{k}\*\* · (.+?)\s*$", chunk, re.M) or [None, ""])[1].strip()
        secs = dict(re.findall(r"^### (.+?)\n(.*?)(?=^### |\Z)", chunk, re.M | re.S))
        sec = lambda k: re.sub(r"\s*\n\s*", " ", secs.get(k, "").strip())
        pal_txt = secs.get("Colour Palette", "")
        palette = [{"name": a.strip(), "purpose": b.strip()} for a, b in re.findall(r"^\| ([^|]+?) \| ([^|]+?) \|$", pal_txt, re.M)
                   if a.strip() not in ("Colour", "---")]
        principles = [x.strip() for x in sec("Design Principles Applied").strip("*").split("·") if x.strip()]
        out.append({"slug": u[1], "title": m[1].strip(), "category": field("Category"), "brand": field("Brand"),
                    "deliverable": field("Deliverable"), "overview": sec("Project Overview"), "challenge": sec("Creative Challenge"),
                    "approach": sec("Design Approach"), "palette": palette, "client_palette": "client-specified palette" in pal_txt.lower(),
                    "typography": sec("Typography"), "layout": sec("Layout & Composition"), "principles": principles,
                    "outcome": sec("Design Outcome")})
    return out


def artwork_ids(p, media):
    from server import collect_media_ids
    ids = [i for i in collect_media_ids({"blocks": p.get("blocks", [])}) if i in media] or ([p["cover_media_id"]] if p.get("cover_media_id") in media else [])
    return ids


def fetch_images(ids, media):
    imgs = []
    for i in ids[:6]:
        m = media[i]
        if m["kind"] == "video":
            import glob, subprocess, tempfile, imageio_ffmpeg
            d = tempfile.mkdtemp()
            subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), "-loglevel", "error", "-i", f"{LOCAL}/{i}/original", "-vf", "fps=1/2,scale=200:-1", "-frames:v", "10", f"{d}/f%02d.png"], timeout=120)
            imgs += [Image.open(f).convert("RGB") for f in sorted(glob.glob(f"{d}/*.png"))]
            continue
        variants = ["preview"] if m["kind"] == "image" else [f"p{k}_md" for k in range(min(4, (m.get("pdf") or {}).get("page_count", 1)))] if m["kind"] == "pdf" else (["preview"] if m.get("has_poster") else [])
        for v in variants:
            r = requests.get(f"{LOCAL}/{i}/{v}", timeout=60)
            if r.ok and r.headers.get("content-type", "").startswith("image"):
                im = Image.open(io.BytesIO(r.content)).convert("RGB"); im.thumbnail((260, 260)); imgs.append(im)
    return imgs


def clusters(imgs):
    if not imgs:
        return []
    w = sum(i.width for i in imgs); h = max(i.height for i in imgs)
    sheet = Image.new("RGB", (w, h), (1, 2, 3)); x = 0
    mask_px = 0
    for i in imgs:
        sheet.paste(i, (x, 0)); x += i.width; mask_px += i.width * (h - i.height)
    q = sheet.quantize(colors=32, method=Image.Quantize.MEDIANCUT)
    pal = q.getpalette(); total = w * h - mask_px
    res = []
    for cnt, idx in q.getcolors():
        rgb = tuple(pal[idx * 3: idx * 3 + 3])
        if rgb == (1, 2, 3):
            continue
        res.append((rgb, cnt / max(total, 1)))
    return [c for c in res if c[1] >= 0.002]


def assign(palette, cl):
    used = set()
    for c in palette:
        ref = unhx(REF.get(c["name"].lower(), "#888888"))
        best = sorted(((de(ref, rgb) - 6 * min(share, .3), rgb) for rgb, share in cl if hx(rgb) not in used), key=lambda t: t[0])
        if best and best[0][0] < 24:
            c["hex"] = hx(best[0][1]); c["review"] = False; used.add(c["hex"])
        else:
            c["hex"] = REF.get(c["name"].lower(), "#888888"); c["review"] = True
    return palette


async def main(path):
    cases = parse(open(path, encoding="utf-8").read())
    assert len(cases) == 39, len(cases)
    os.makedirs("/app/backend/backups", exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S")
    allp = [p async for p in db.projects.find({}, {"_id": 0})]
    if not os.listdir("/app/backend/backups"):
        json.dump(allp, open(f"/app/backend/backups/projects-{stamp}.json", "w"), default=str, indent=1)
    media = {m["id"]: m async for m in db.media.find({"deleted": False}, {"_id": 0})}
    for c in cases:
        if len(sys.argv) > 2 and c["slug"] not in sys.argv[2:]:
            continue
        p = await db.projects.find_one({"slug": c["slug"], "deleted": {"$ne": True}}, {"_id": 0})
        if not p:
            print("MISSING", c["slug"]); continue
        cl = clusters(fetch_images(artwork_ids(p, media), media))
        pal = assign(c["palette"], cl)
        case = {"category": c["category"], "challenge": c["challenge"], "approach": c["approach"], "palette": pal,
                "client_palette": c["client_palette"], "typography": c["typography"], "layout": c["layout"], "fonts": [],
                "principles": c["principles"], "outcome": c["outcome"], "hidden": []}
        await db.projects.update_one({"id": p["id"]}, {"$set": {"title": c["title"], "client": c["brand"], "deliverables": c["deliverable"],
                                                              "description": c["overview"], "seo_description": c["overview"][:160], "case": case,
                                                              "updated_at": datetime.now(timezone.utc).isoformat()}})
        print(f"{c['slug']:34} {c['title'][:40]:40} " + " ".join(f"{x['name']}={x['hex']}{'?' if x['review'] else ''}" for x in pal))


asyncio.run(main(sys.argv[1]))

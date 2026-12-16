import io
import os
import re
import subprocess
import tempfile
import xml.etree.ElementTree as ET

import imageio_ffmpeg
import pymupdf
from PIL import Image, ImageOps

Image.MAX_IMAGE_PIXELS = 500_000_000

KIND_BY_EXT = {"jpg": "image", "jpeg": "image", "png": "image", "webp": "image", "gif": "gif",
               "svg": "svg", "mp4": "video", "webm": "video", "pdf": "pdf"}
MIME = {"jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png", "webp": "image/webp",
        "gif": "image/gif", "svg": "image/svg+xml", "mp4": "video/mp4", "webm": "video/webm",
        "pdf": "application/pdf"}
MB = 1024 * 1024
MAX_SIZE = {"image": 60 * MB, "gif": 40 * MB, "svg": 5 * MB, "video": 200 * MB, "pdf": 150 * MB}


def sniff_ok(ext: str, data: bytes) -> bool:
    h = data[:16]
    if ext in ("jpg", "jpeg"):
        return h[:3] == b"\xff\xd8\xff"
    if ext == "png":
        return h[:8] == b"\x89PNG\r\n\x1a\n"
    if ext == "webp":
        return h[:4] == b"RIFF" and h[8:12] == b"WEBP"
    if ext == "gif":
        return h[:4] == b"GIF8"
    if ext == "pdf":
        return b"%PDF" in data[:1024]
    if ext == "mp4":
        return data[4:8] == b"ftyp"
    if ext == "webm":
        return h[:4] == b"\x1a\x45\xdf\xa3"
    if ext == "svg":
        return b"<svg" in data[:4096].lower()
    return False


def to_webp(img: Image.Image, max_side: int, q: int = 82) -> bytes:
    im = img.copy()
    im.thumbnail((max_side, max_side), Image.LANCZOS)
    if im.mode not in ("RGB", "RGBA"):
        im = im.convert("RGBA" if "A" in im.getbands() or im.mode == "P" else "RGB")
    buf = io.BytesIO()
    im.save(buf, "WEBP", quality=q, method=4)
    return buf.getvalue()


def process_image(data: bytes, ext: str):
    img = Image.open(io.BytesIO(data))
    w, h = img.size
    if ext in ("jpg", "jpeg"):
        img.draft("RGB", (2400, 2400))
    img = ImageOps.exif_transpose(img)
    if img.size[0] < img.size[1] and w > h:  # rotated by EXIF
        w, h = h, w
    return {"width": w, "height": h}, {"preview": to_webp(img, 2200), "thumb": to_webp(img, 800)}


def process_gif(data: bytes):
    img = Image.open(io.BytesIO(data))
    w, h = img.size
    img.seek(0)
    return {"width": w, "height": h}, {"thumb": to_webp(img.convert("RGBA"), 800)}


_BAD_TAGS = {"script", "foreignobject", "iframe", "embed", "object", "handler", "listener"}


def sanitize_svg(data: bytes):
    text = data.decode("utf-8", errors="replace")
    if re.search(r"<!(ENTITY|DOCTYPE)", text, re.I):
        raise ValueError("SVG with DOCTYPE/ENTITY is not allowed")
    root = ET.fromstring(text)

    def clean(el):
        for child in list(el):
            tag = child.tag.split("}")[-1].lower()
            if tag in _BAD_TAGS:
                el.remove(child)
            else:
                clean(child)
        for k in list(el.attrib):
            v = el.attrib[k].strip().lower()
            if k.split("}")[-1].lower().startswith("on") or (k.endswith("href") and (v.startswith("javascript:") or v.startswith("data:text"))):
                del el.attrib[k]
    clean(root)
    ET.register_namespace("", "http://www.w3.org/2000/svg")
    out = ET.tostring(root, encoding="utf-8")
    w = h = None
    vb = root.attrib.get("viewBox")
    if vb:
        parts = re.split(r"[ ,]+", vb.strip())
        if len(parts) == 4:
            w, h = float(parts[2]), float(parts[3])
    if not w:
        try:
            w = float(re.sub(r"[^\d.]", "", root.attrib.get("width", "")) or 0) or 1000
            h = float(re.sub(r"[^\d.]", "", root.attrib.get("height", "")) or 0) or 1000
        except ValueError:
            w = h = 1000
    return out, {"width": int(w), "height": int(h)}


def process_video(data: bytes, ext: str):
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    with tempfile.TemporaryDirectory() as d:
        src = os.path.join(d, f"in.{ext}")
        with open(src, "wb") as f:
            f.write(data)
        probe = subprocess.run([ff, "-i", src], capture_output=True, text=True, timeout=60).stderr
        m = re.search(r"Video:.*?(\d{2,5})x(\d{2,5})", probe)
        w, h = (int(m.group(1)), int(m.group(2))) if m else (1920, 1080)
        rot = re.search(r"rotate\s*:\s*(-?\d+)|rotation of (-?\d+)", probe)
        if rot and abs(int(rot.group(1) or rot.group(2))) in (90, 270):
            w, h = h, w
        dm = re.search(r"Duration: (\d+):(\d+):([\d.]+)", probe)
        dur = int(dm.group(1)) * 3600 + int(dm.group(2)) * 60 + float(dm.group(3)) if dm else 0
        out = os.path.join(d, "poster.jpg")
        for ss in (str(min(1.0, dur / 3 if dur else 0)), "0"):
            subprocess.run([ff, "-y", "-ss", ss, "-i", src, "-frames:v", "1", "-q:v", "3", out],
                           capture_output=True, timeout=60)
            if os.path.exists(out):
                break
        variants = {}
        if os.path.exists(out):
            img = Image.open(out)
            img.load()
            variants = {"preview": to_webp(img, 1920), "thumb": to_webp(img, 800)}
    return {"width": w, "height": h, "duration": round(dur, 2)}, variants


def pdf_open(data: bytes):
    doc = pymupdf.open(stream=data, filetype="pdf")
    if doc.needs_pass or doc.is_encrypted:
        raise ValueError("Password-protected PDFs are not supported")
    if doc.page_count < 1:
        raise ValueError("PDF has no pages")
    return doc


def render_page(doc, i: int, width: int) -> bytes:
    page = doc[i]
    zoom = width / max(page.rect.width, 1)
    if page.rect.height * zoom > 3400:
        zoom = 3400 / page.rect.height
    pix = page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), alpha=False)
    return pix.pil_tobytes(format="WEBP", quality=84)


def process_pdf(data: bytes):
    doc = pdf_open(data)
    pages = [{"w": round(p.rect.width, 1), "h": round(p.rect.height, 1)} for p in doc]
    first = pages[0]
    orient = "landscape" if first["w"] > first["h"] * 1.05 else ("portrait" if first["h"] > first["w"] * 1.05 else "square")
    cover = Image.open(io.BytesIO(render_page(doc, 0, 1400)))
    variants = {"preview": to_webp(cover, 1400), "thumb": to_webp(cover, 700)}
    info = {"width": int(first["w"]), "height": int(first["h"]),
            "pdf": {"page_count": doc.page_count, "pages": pages, "orientation": orient, "rendered": 0, "status": "processing"}}
    doc.close()
    return info, variants

"""Download every stored media object (originals + previews + posters + flipbook pages) to a local folder.
Usage: python backup_media.py /root/np-backup/media   (re-runnable; skips files already downloaded)"""
import asyncio
import json
import os
import sys
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).parent / ".env")
from motor.motor_asyncio import AsyncIOMotorClient  # noqa: E402

from storage import get_object  # noqa: E402

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else "/root/np-backup/media")


def keys(m: dict) -> list[str]:
    b = m["base"]
    k = [f"{b}/original.{m['ext']}"]
    if m["kind"] in ("image", "pdf") or m.get("has_poster"):
        k += [f"{b}/preview.webp", f"{b}/thumb.webp"]
    if m["kind"] == "pdf":
        n = (m.get("pdf") or {}).get("rendered") or 0
        k += [f"{b}/p{i}_{s}.webp" for i in range(n) for s in ("md", "hd")]
    return k


async def main():
    db = AsyncIOMotorClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
    media = await db.media.find({"deleted": {"$ne": True}}, {"_id": 0}).to_list(None)
    report = {"ok": 0, "missing": [], "bytes": 0}
    for m in media:
        for key in keys(m):
            dest = OUT / key
            if dest.exists():
                report["ok"] += 1; report["bytes"] += dest.stat().st_size
                continue
            try:
                data, _ = get_object(key)
            except Exception as e:  # noqa: BLE001
                report["missing"].append({"media": m["id"], "key": key, "error": str(e)[:120]})
                continue
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(data)
            report["ok"] += 1; report["bytes"] += len(data)
    (OUT / "inventory.json").write_text(json.dumps({"media": len(media), **report}, indent=1))
    print(len(media), "media,", report["ok"], "files,", round(report["bytes"] / 1e6, 1), "MB, missing:", len(report["missing"]))
    for x in report["missing"][:20]:
        print(" missing", x)


asyncio.run(main())

"""Export the whole portfolio database (incl. the admin account) to one JSON file for the Hostinger migration.
Usage: python export_data.py /root/np-deploy/private/portfolio-data.json"""
import asyncio
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

from bson import json_util
from dotenv import load_dotenv

load_dotenv(Path(__file__).parent / ".env")
from motor.motor_asyncio import AsyncIOMotorClient  # noqa: E402

COLLECTIONS = ["admins", "settings", "categories", "projects", "services", "media", "enquiries", "stats"]


async def main():
    db = AsyncIOMotorClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
    out = {"exported_at": datetime.now(timezone.utc).isoformat(), "collections": {}}
    for c in COLLECTIONS:
        out["collections"][c] = await db[c].find({}).to_list(None)
    dest = Path(sys.argv[1])
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text(json_util.dumps(out, json_options=json_util.CANONICAL_JSON_OPTIONS, indent=1))
    print({c: len(v) for c, v in out["collections"].items()}, "->", dest)


asyncio.run(main())

#!/bin/bash
# Build the Hostinger deployment package + private data + media parts into /root/np-deploy/out
# Usage: bash /app/node-backend/scripts/package.sh
set -euo pipefail
OUT=/root/np-deploy/out
APP=/root/np-deploy/app
mkdir -p "$OUT"
rm -rf "$APP" && mkdir -p "$APP"

# 1) built frontend that talks to its own server (same origin)
cd /app/frontend
REACT_APP_BACKEND_URL= GENERATE_SOURCEMAP=false CI=false yarn build > /tmp/np-build.log 2>&1 || { tail -30 /tmp/np-build.log; exit 1; }
if grep -rq "emergentagent" build/static/js; then echo "ERROR: build still points at Emergent"; exit 1; fi

# 2) app ZIP (no node_modules, no .env, no data)
cd /app/node-backend
cp -r server.js package.json package-lock.json seed.json .env.example HOSTINGER-SETUP.md "$APP"/
mkdir -p "$APP/scripts" && cp scripts/import-data.js "$APP/scripts/"
cp -r /app/frontend/build "$APP/frontend-build"
rm -f "$OUT/nithish-portfolio-hostinger.zip"
(cd "$APP" && zip -qr "$OUT/nithish-portfolio-hostinger.zip" .)

# 3) private data ZIP: fresh export + raw database dump
cd /app/backend
python3 export_data.py /root/np-deploy/private/portfolio-data.json
set -a; . ./.env; set +a
rm -f /root/np-deploy/private/db-*.archive.gz
mongodump --quiet --uri="$MONGO_URL" --db="$DB_NAME" --archive=/root/np-deploy/private/db-$(date +%F).archive.gz --gzip
rm -f "$OUT/nithish-portfolio-PRIVATE-data.zip"
(cd /root/np-deploy/private && zip -qr "$OUT/nithish-portfolio-PRIVATE-data.zip" .)

# 4) media: refresh the copy from storage, then split into ZIP parts of about 190 MB
python3 backup_media.py /root/np-backup/media
rm -f "$OUT"/nithish-portfolio-media-part*.zip
python3 - <<'EOF'
import os, zipfile, json
root = "/root/np-backup/media"
dirs = sorted(os.path.join("nithish-portfolio/media", d) for d in os.listdir(os.path.join(root, "nithish-portfolio/media")))
size = lambda d: sum(os.path.getsize(os.path.join(p, f)) for p, _, fs in os.walk(os.path.join(root, d)) for f in fs)
parts, cur, cur_b = [], [], 0
for d in dirs:
    b = size(d)
    if cur and cur_b + b > 190 * 1024 * 1024:
        parts.append(cur); cur, cur_b = [], 0
    cur.append(d); cur_b += b
parts.append(cur)
for i, group in enumerate(parts, 1):
    with zipfile.ZipFile(f"/root/np-deploy/out/nithish-portfolio-media-part{i}.zip", "w", zipfile.ZIP_STORED) as z:
        if i == 1:
            z.write(os.path.join(root, "inventory.json"), "inventory.json")
        for d in group:
            for p, _, fs in os.walk(os.path.join(root, d)):
                for f in fs:
                    full = os.path.join(p, f)
                    z.write(full, os.path.relpath(full, root))
print(len(parts), "media parts")
EOF
ls -la "$OUT"

# Hosting the portfolio on Hostinger (Premium Web Hosting)

This package runs the complete website and admin panel on Hostinger's Node.js hosting. It needs no Emergent services.

| Part | What it is | Where it runs | Cost |
|---|---|---|---|
| Website + admin + API | `server.js` (Node.js + Express), serves the built React site | Hostinger Node.js web app | included |
| Database | MongoDB (same structure as today) | **MongoDB Atlas free M0** cluster (512 MB; your data is under 1 MB) | free |
| Artwork, videos, PDFs, flipbook pages | normal files on disk (~0.7 GB of your 20 GB) | `storage/media` folder in your Hostinger account | included |
| Email (enquiry alerts, password reset) | your Hostinger mailbox over SMTP | Hostinger Email | included |

Previews, video posters and flipbook pages for new uploads are made in your browser when you upload in Admin, at the same sizes and quality as before. The server only stores files.

---

## The files you received

1. **`nithish-portfolio-hostinger.zip`**: the app to upload to Hostinger. It contains source, `package.json`, `package-lock.json` and the built site in `frontend-build/`. It contains no passwords.
2. **`nithish-portfolio-PRIVATE-data.zip`**: `portfolio-data.json` (all projects, case studies, categories, palettes, services, settings, statistics and your admin login) plus a raw database backup. **Keep it private. Never put it on GitHub or in `public_html`.**
3. **`nithish-portfolio-media-part1.zip` and any further parts**: every original file plus every preview and flipbook page, with `inventory.json`.

---

## 1. Create the free database (MongoDB Atlas), about 10 minutes

1. Sign up at https://www.mongodb.com/cloud/atlas/register and create a **free M0** cluster. Pick the region closest to India, e.g. Mumbai.
2. **Database Access** → *Add new database user*. Username `portfolio`, choose a strong password, role *Read and write to any database*.
3. **Network Access** → *Add IP address* → **Allow access from anywhere (0.0.0.0/0)**. Shared hosting has no fixed outgoing IP. The strong password protects the database.
4. **Connect** → *Drivers* → copy the connection string, e.g.
   `mongodb+srv://portfolio:<password>@cluster0.abcde.mongodb.net/?retryWrites=true&w=majority`
   Replace `<password>` with your password. This is your `MONGODB_URI`.

Hostinger's Node.js dashboard also has a *Database Connect Wizard* for Atlas. You can use it instead of steps 2–4.

## 2. Create the mailbox, about 5 minutes

hPanel → **Emails** → create a mailbox on your domain, e.g. `hello@yourdomain.com`. You need:
- SMTP server `smtp.hostinger.com`, port `465` (SSL)
- username = the full mailbox address, password = the mailbox password

## 3. Upload the media into permanent storage

Files inside `public_html` and `hbuilds` are **replaced on every deployment**. Your media must live outside them.

1. hPanel → **File Manager**. Open `domains/yourdomain.com/` (one level *above* `public_html`) and create a folder `storage`, then inside it `media`.
2. Upload each `nithish-portfolio-media-partN.zip` into `storage/media` and **Extract** it there. Afterwards you should have `storage/media/nithish-portfolio/media/<id>/v1/...`.
   - If the File Manager refuses a large ZIP, use FTP instead (hPanel → *Files → FTP Accounts*; e.g. FileZilla). Unzip on your computer and upload the `nithish-portfolio` folder into `storage/media`.
3. Upload `portfolio-data.json` (from the PRIVATE zip) into `storage/` (not into `public_html`).
4. Note the full path shown by File Manager. It looks like `/home/u123456789/domains/yourdomain.com/storage`.

## 4. Create the Node.js website

1. hPanel → **Websites → Add website → Node.js Apps** (or *Deploy Node.js app*). Choose **Upload your files** and select `nithish-portfolio-hostinger.zip`.
   - GitHub works too: push the contents of the ZIP to a **private** repository and connect it. The ZIP route avoids any GitHub connection problems.
2. Build settings:
   - **Framework:** Express (or "Other")
   - **Node.js version:** 22 (20 also works)
   - **Root directory:** `/` (the ZIP root, where `server.js` is)
   - **Entry file:** `server.js`
   - **Build command:** none / leave empty (the site is already built)
   - **Install command:** `npm ci` (or `npm install`)
   - **Start command:** `npm start` (= `node server.js`)
   - **Output directory:** leave empty
3. **Environment variables**: add every variable from `.env.example`, with your real values:
   `MONGODB_URI`, `DB_NAME=portfolio`, `JWT_SECRET` (a long random string), `ADMIN_EMAIL=nithishprodduturi@gmail.com`,
   `MEDIA_DIR=/home/u…/domains/yourdomain.com/storage/media`, `SITE_URL=https://yourdomain.com`,
   `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `MAIL_FROM_NAME`,
   `IMPORT_DATA_FILE=/home/u…/domains/yourdomain.com/storage/portfolio-data.json`
4. **Deploy.** On first start the server imports `portfolio-data.json` into Atlas, because the database is empty, and logs a media check. Open the build/runtime logs. You should see
   `projects: 40 (inserted 40 …)` and `Media check: 217 files present, 0 missing`.
5. Remove the `IMPORT_DATA_FILE` variable afterwards. Leaving it is harmless, because it only imports into an empty database.

## 5. Domain and HTTPS

- If the domain is registered at Hostinger, attach it to this website in hPanel. Otherwise point its nameservers or A record as hPanel shows. **Only do this when you are ready to switch the live site.**
- hPanel → **Security → SSL** → install the free SSL certificate and enable *Force HTTPS*. Admin sign-in needs HTTPS because cookies are marked Secure.

## 6. Check the live site, about 10 minutes

1. Open `/`, `/work`, a few `/project/...` pages, a video and a flipbook on phone and desktop.
2. Sign in at `/admin/login` with **your current admin password**, the same one as today.
3. While signed in, open `/api/admin/storage-check` → `missing_count` must be `0`.
4. Upload a small test image in Admin → Media, then move it to trash.
5. Send yourself an enquiry from `/contact`. It appears in Admin → Enquiries and as an email to the address in Admin → Settings → notifications.
6. Admin login → *Forgot password?* → the email arrives at nithishprodduturi@gmail.com.
7. **Redeploy once** (hPanel → Redeploy). Confirm images still load and the test enquiry is still there. This proves storage survives deployments.

---

## Running the import manually (optional)

If you prefer, run the import from any computer with Node.js 20+:
```
npm ci
MONGODB_URI="mongodb+srv://..." DB_NAME=portfolio node scripts/import-data.js portfolio-data.json --media /path/to/unzipped/media
```
It is repeatable. Records are matched by their original IDs, nothing is deleted, and running it again changes nothing.

## Backups

- **Database:** Admin → Settings → Security → *Download backup* (JSON). Atlas M0 also lets you download data with MongoDB Compass or `mongodump --uri "<MONGODB_URI>"`.
- **Media:** hPanel → **Files → Backups** includes `domains/yourdomain.com/storage`. You can also download the `storage` folder from File Manager or FTP now and then.
- Keep the three ZIPs you received. They are a complete snapshot from migration day.

## Rollback

- **Bad code deployment:** hPanel → your Node.js site → **Deployments**. Redeploy the previous build, or upload the previous ZIP. Data and media are not touched, because they live in Atlas and `storage/`.
- **Bad data change:** re-import `portfolio-data.json` with the command above. That restores those records to migration-day values without deleting newer ones. For a full restore, use the raw backup `db-YYYY-MM-DD.archive.gz` with `mongorestore --uri "<MONGODB_URI>" --gzip --archive=db-....archive.gz --nsFrom "test_database.*" --nsTo "portfolio.*" --drop` (this replaces the database with the snapshot).
- **Switching back to the Emergent-hosted site:** point the domain back. The Emergent copy is unchanged.

## Limits worth knowing

- **Atlas free M0:** 512 MB storage and shared performance, which is more than enough here. Atlas pauses free clusters only after long inactivity with no connections. A live site keeps it awake.
- **Hostinger:** Node.js apps may sleep when idle and wake on the next visit, so the first request can take a few seconds. Disk use counts toward your 20 GB; the media is about 0.7 GB today.
- **Uploads:** up to 60 MB per image, 200 MB per video and 150 MB per PDF, the same as before. Large files are sent in 8 MB pieces, so Hostinger's request limits don't block them.
- **Hostinger mailbox sending limits:** the daily limit on Premium is far above what enquiry alerts need.

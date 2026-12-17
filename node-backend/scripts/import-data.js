/* Import the exported portfolio data into MongoDB (e.g. a free MongoDB Atlas cluster).
   Command line:  node scripts/import-data.js /path/to/portfolio-data.json [--media /path/to/media-folder]
   The server also runs this automatically on start when IMPORT_DATA_FILE is set and the database has no projects yet.
   - Repeatable: every document is upserted by its original _id, so IDs, ordering, visibility and links stay identical.
   - Nothing is deleted. Running it twice gives the same result. */
const fs = require("fs");
const path = require("path");
const { MongoClient, BSON } = require("mongodb");

async function importData(db, file, log = console.log) {
  const data = BSON.EJSON.parse(fs.readFileSync(file, "utf8"), { relaxed: false });
  for (const [name, docs] of Object.entries(data.collections)) {
    if (!docs.length) { log(`${name}: 0`); continue; }
    const r = await db.collection(name).bulkWrite(docs.map((d) => ({ replaceOne: { filter: { _id: d._id }, replacement: d, upsert: true } })));
    log(`${name}: ${docs.length} (inserted ${r.upsertedCount}, updated ${r.modifiedCount})`);
  }
}

function mediaKeys(m) {
  const keys = [`${m.base}/original.${m.ext}`];
  if (["image", "pdf"].includes(m.kind) || (m.kind === "video" && m.has_poster)) keys.push(`${m.base}/preview.webp`, `${m.base}/thumb.webp`);
  if (m.kind === "gif") keys.push(`${m.base}/thumb.webp`);
  if (m.kind === "pdf") for (let i = 0; i < (m.pdf?.rendered || 0); i++) keys.push(`${m.base}/p${i}_md.webp`, `${m.base}/p${i}_hd.webp`);
  return keys;
}
async function checkMedia(db, mediaDir) {
  let ok = 0; const missing = [];
  for (const m of await db.collection("media").find({ deleted: false }).toArray()) for (const k of mediaKeys(m)) (fs.existsSync(path.join(mediaDir, k)) ? ok++ : missing.push(k));
  return { files_ok: ok, missing };
}
module.exports = { importData, checkMedia };

if (require.main === module) {
  require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
  (async () => {
    const file = process.argv[2];
    if (!file) { console.error("Usage: node scripts/import-data.js portfolio-data.json [--media folder]"); process.exit(1); }
    const mi = process.argv.indexOf("--media");
    const mediaDir = mi > 0 ? process.argv[mi + 1] : process.env.MEDIA_DIR;
    const client = new MongoClient(process.env.MONGODB_URI);
    await client.connect();
    const db = client.db(process.env.DB_NAME);
    await importData(db, file);
    if (mediaDir) {
      const r = await checkMedia(db, mediaDir);
      console.log(`media files present: ${r.files_ok}, missing: ${r.missing.length}`);
      r.missing.slice(0, 30).forEach((k) => console.log("  missing", k));
    }
    await client.close();
  })().catch((e) => { console.error(e); process.exit(1); });
}

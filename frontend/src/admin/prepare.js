// Admin uploads. On the Hostinger (Node.js) server, previews, video posters and flipbook pages are made here in the
// browser before upload, at the same sizes and quality the original server produced. Elsewhere the file is sent as-is.
import { api } from "../lib/api";

const CHUNK = 8 * 1024 * 1024;
let caps = null;
const capabilities = () => (caps ||= api.get("/").then((r) => !!r.data?.client_processing).catch((e) => { caps = null; throw e; }));

const toBlob = (canvas, q) => new Promise((ok) => canvas.toBlob((b) => {
  if (b && b.type === "image/webp") return ok(b);
  canvas.toBlob(ok, "image/jpeg", q);
}, "image/webp", q));

function draw(src, w, h, maxSide) {
  const k = Math.min(1, maxSide / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  const ctx = c.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return c;
}
const variants = async (src, w, h, sizes, q = 0.82) => Object.fromEntries(await Promise.all(Object.entries(sizes).map(async ([k, s]) => [k, await toBlob(draw(src, w, h, s), q)])));

async function prepImage(file, gif) {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const out = { info: { width: bmp.width, height: bmp.height }, files: await variants(bmp, bmp.width, bmp.height, gif ? { thumb: 800 } : { preview: 2200, thumb: 800 }) };
  bmp.close?.();
  return out;
}

function prepVideo(file) {
  return new Promise((ok) => {
    const v = document.createElement("video");
    const url = URL.createObjectURL(file);
    let info = {};
    const done = (files = {}) => { clearTimeout(t); URL.revokeObjectURL(url); v.removeAttribute("src"); v.load(); ok({ info, files }); };
    const t = setTimeout(() => done(), 30000);
    v.muted = true; v.playsInline = true; v.preload = "auto";
    v.onloadedmetadata = () => {
      info = { width: v.videoWidth || 1920, height: v.videoHeight || 1080, duration: Number.isFinite(v.duration) ? v.duration : 0 };
      v.currentTime = Math.min(1, info.duration ? info.duration / 3 : 0);
    };
    v.onseeked = async () => {
      try { done(v.videoWidth ? await variants(v, v.videoWidth, v.videoHeight, { preview: 1920, thumb: 800 }) : {}); } catch { done(); }
    };
    v.onerror = () => done();
    v.src = url;
  });
}

let pdfjs = null;
async function loadPdf(file) {
  if (!pdfjs) {
    pdfjs = await import("pdfjs-dist/legacy/build/pdf");
    pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.js", import.meta.url).toString();
  }
  return pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
}
async function renderPage(doc, i, width) {
  const page = await doc.getPage(i + 1);
  const vp1 = page.getViewport({ scale: 1 });
  let zoom = width / Math.max(vp1.width, 1);
  if (vp1.height * zoom > 3400) zoom = 3400 / vp1.height;
  const vp = page.getViewport({ scale: zoom });
  const c = document.createElement("canvas");
  c.width = Math.round(vp.width); c.height = Math.round(vp.height);
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  page.cleanup();
  return c;
}
async function prepPdf(file) {
  const doc = await loadPdf(file);
  if (doc.numPages < 1) throw new Error("PDF has no pages");
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const vp = (await doc.getPage(i)).getViewport({ scale: 1 });
    pages.push({ w: Math.round(vp.width * 10) / 10, h: Math.round(vp.height * 10) / 10 });
  }
  const cover = await renderPage(doc, 0, 1400);
  const files = await variants(cover, cover.width, cover.height, { preview: 1400, thumb: 700 });
  return { doc, info: { width: Math.round(pages[0].w), height: Math.round(pages[0].h), pdf: { pages } }, files };
}

async function sendOriginal(file, fd, onProgress) {
  if (file.size <= CHUNK) { fd.append("file", file); return; }
  let uid = "";
  for (let i = 0, off = 0; off < file.size; i++, off += CHUNK) {
    const part = new FormData();
    part.append("chunk", file.slice(off, off + CHUNK), "chunk"); part.append("index", String(i)); part.append("upload_id", uid);
    const r = await api.post("/admin/uploads/chunk", part, { timeout: 0 });
    uid = r.data.upload_id;
    onProgress?.(Math.round((Math.min(off + CHUNK, file.size) / file.size) * 90));
  }
  fd.append("upload_id", uid); fd.append("filename", file.name);
}

export async function uploadMedia({ file, folder = "Uploads", force = false, replaceId = null, onProgress, onStage }) {
  const url = replaceId ? `/admin/media/${replaceId}/replace` : "/admin/media";
  const fd = new FormData();
  if (!replaceId) { fd.append("folder", folder); fd.append("force", force ? "true" : "false"); }
  if (!(await capabilities())) {
    fd.append("file", file);
    const r = await api.post(url, fd, { onUploadProgress: (e) => onProgress?.(e.total ? Math.round((e.loaded / e.total) * 100) : 0), timeout: 0 });
    return r.data;
  }
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  onStage?.("preparing");
  const prep = ext === "pdf" ? await prepPdf(file) : ["mp4", "webm"].includes(ext) ? await prepVideo(file)
    : ext === "svg" ? { info: {}, files: {} } : await prepImage(file, ext === "gif");
  fd.append("info", JSON.stringify(prep.info));
  Object.entries(prep.files).forEach(([k, b]) => b && fd.append(k, b, `${k}.webp`));
  onStage?.("uploading");
  await sendOriginal(file, fd, onProgress);
  const r = await api.post(url, fd, { onUploadProgress: (e) => file.size <= CHUNK && onProgress?.(e.total ? Math.round((e.loaded / e.total) * 95) : 0), timeout: 0 });
  const media = replaceId ? r.data : r.data.media;
  if (prep.doc && !(r.data.duplicate && !replaceId)) {
    const n = prep.doc.numPages;
    try {
      for (let i = 0; i < n; i++) {
        onStage?.(`pages ${i + 1}/${n}`);
        const md = await renderPage(prep.doc, i, 1100);
        const hd = await renderPage(prep.doc, i, 2400);
        const pf = new FormData();
        pf.append("index", String(i)); pf.append("md", await toBlob(md, 0.84), "md.webp"); pf.append("hd", await toBlob(hd, 0.84), "hd.webp");
        await api.post(`/admin/media/${media.id}/pages`, pf, { timeout: 0 });
      }
    } catch (e) {
      const ef = new FormData(); ef.append("status", "error"); ef.append("error", String(e?.message || e));
      await api.post(`/admin/media/${media.id}/pages`, ef).catch(() => {});
      throw e;
    } finally { prep.doc.destroy(); }
    if (media.pdf) Object.assign(media.pdf, { rendered: n, status: "ready" });
  }
  onProgress?.(100);
  return r.data;
}

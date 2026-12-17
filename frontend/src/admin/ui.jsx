import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { errMsg } from "../lib/api";
import { uploadMedia } from "./prepare";

export const ACCEPT = ".jpg,.jpeg,.png,.webp,.svg,.gif,.mp4,.webm,.pdf";
const EXT = ACCEPT.replaceAll(".", "").split(",");
const MAXMB = { pdf: 150, mp4: 200, webm: 200, gif: 40, svg: 5 };

export function Field({ label, children, className = "" }) {
  return <label className={`block ${className}`}><span className="a-label">{label}</span>{children}</label>;
}

export function Input({ value, onChange, ...p }) {
  return <input className="a-input" value={value ?? ""} onChange={(e) => onChange(e.target.value)} {...p} />;
}

export function Area({ value, onChange, rows = 4, ...p }) {
  return <textarea className="a-input resize-y" rows={rows} value={value ?? ""} onChange={(e) => onChange(e.target.value)} {...p} />;
}

export function Tags({ value = [], onChange, placeholder = "Comma separated" }) {
  const [t, setT] = useState((value || []).join(", "));
  useEffect(() => { setT((value || []).join(", ")); }, [value]);
  return <input className="a-input" value={t} placeholder={placeholder} onChange={(e) => setT(e.target.value)} onBlur={() => onChange(t.split(",").map((s) => s.trim()).filter(Boolean))} />;
}

export function Modal({ title, onClose, children, wide }) {
  useEffect(() => { document.body.style.overflow = "hidden"; return () => { document.body.style.overflow = ""; }; }, []);
  return createPortal(
    <div className="fixed inset-0 z-[75] bg-black/60 flex items-start justify-center p-3 sm:p-8 overflow-y-auto" data-lenis-prevent onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`bg-paper text-ink w-full ${wide ? "max-w-6xl" : "max-w-2xl"} border border-line`} role="dialog" aria-modal="true">
        <div className="flex items-center justify-between px-5 py-4 border-b border-line"><h3 className="font-display text-lg">{title}</h3><button onClick={onClose} aria-label="Close" data-testid="modal-close"><X size={18} /></button></div>
        <div className="p-5">{children}</div>
      </div>
    </div>, document.body);
}

export function useSortable(list, onChange) {
  const from = useRef(null);
  return (i) => ({
    draggable: true,
    onDragStart: (e) => { from.current = i; e.dataTransfer.effectAllowed = "move"; },
    onDragOver: (e) => e.preventDefault(),
    onDrop: (e) => { e.preventDefault(); const f = from.current; if (f === null || f === i) return; const n = [...list]; const [x] = n.splice(f, 1); n.splice(i, 0, x); onChange(n); from.current = null; },
  });
}

export function ListEditor({ items = [], onChange, fields, addLabel = "Add", empty }) {
  const drag = useSortable(items, onChange);
  const upd = (i, k, v) => onChange(items.map((it, j) => (j === i ? { ...it, [k]: v } : it)));
  return (
    <div className="space-y-2">
      {items.map((it, i) => (
        <div key={i} {...drag(i)} draggable={false} className="border border-line p-3 grid gap-2 bg-paper" style={{ gridTemplateColumns: `16px repeat(${fields.length}, minmax(0,1fr)) auto` }}>
          <span className="cursor-grab text-mute select-none self-center" title="Drag to reorder" draggable onDragStart={drag(i).onDragStart}>⋮⋮</span>
          {fields.map(([k, ph, type]) => type === "area"
            ? <textarea key={k} className="a-input" rows={2} placeholder={ph} value={it[k] ?? ""} onChange={(e) => upd(i, k, e.target.value)} />
            : <input key={k} className="a-input" type={type || "text"} placeholder={ph} value={it[k] ?? ""} onChange={(e) => upd(i, k, e.target.value)} />)}
          <button type="button" onClick={() => onChange(items.filter((_, j) => j !== i))} className="a-btn !px-2" aria-label="Remove row"><X size={14} /></button>
        </div>
      ))}
      {!items.length && empty && <p className="text-sm text-mute">{empty}</p>}
      <button type="button" className="a-btn" onClick={() => onChange([...items, Object.fromEntries(fields.map(([k]) => [k, ""]))])}>+ {addLabel}</button>
    </div>
  );
}

export function fmtBytes(b = 0) {
  if (b < 1024) return `${b} B`;
  if (b < 1048576) return `${(b / 1024).toFixed(0)} KB`;
  if (b < 1073741824) return `${(b / 1048576).toFixed(1)} MB`;
  return `${(b / 1073741824).toFixed(2)} GB`;
}

export function useUploader(folder = "Uploads") {
  const [items, setItems] = useState([]);
  const running = useRef(0);
  const queue = useRef([]);
  const patch = (id, p) => setItems((l) => l.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const run = useCallback(() => {
    while (running.current < 2 && queue.current.length) {
      const it = queue.current.shift();
      running.current += 1;
      patch(it.id, { status: "uploading", progress: 0, error: "", stage: "" });
      uploadMedia({ file: it.file, folder, force: it.force, onProgress: (p) => patch(it.id, { progress: p }), onStage: (s) => patch(it.id, { stage: s }) })
        .then((d) => patch(it.id, { status: d.duplicate ? "duplicate" : "done", media: d.media, progress: 100, stage: "" }))
        .catch((e) => patch(it.id, { status: "failed", error: errMsg(e) }))
        .finally(() => { running.current -= 1; run(); });
    }
  }, [folder]);
  const enqueue = (it) => { queue.current.push(it); run(); };
  const add = (files) => {
    const next = [...files].map((file) => {
      const ext = (file.name.split(".").pop() || "").toLowerCase();
      const id = Math.random().toString(36).slice(2);
      let error = "";
      if (!EXT.includes(ext)) error = "Unsupported file type";
      else if (file.size > (MAXMB[ext] || 60) * 1048576) error = `Too large (max ${MAXMB[ext] || 60} MB)`;
      return { id, file, name: file.webkitRelativePath || file.name, size: file.size, status: error ? "failed" : "queued", error, progress: 0, fatal: !!error };
    });
    setItems((l) => [...l, ...next]);
    next.filter((x) => !x.error).forEach(enqueue);
  };
  const retry = (id) => { const it = items.find((x) => x.id === id); if (it && !it.fatal) enqueue(it); };
  const force = (id) => { const it = items.find((x) => x.id === id); if (it) enqueue({ ...it, force: true }); };
  const remove = (id) => { queue.current = queue.current.filter((x) => x.id !== id); setItems((l) => l.filter((x) => x.id !== id)); };
  const clear = () => setItems([]);
  return { items, add, retry, force, remove, clear, busy: items.some((x) => ["queued", "uploading"].includes(x.status)) };
}

export function DropZone({ onFiles, compact }) {
  const [over, setOver] = useState(false);
  const fileRef = useRef(null), dirRef = useRef(null);
  return (
    <div onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); onFiles(e.dataTransfer.files); }}
      className={`border border-dashed ${over ? "border-signal bg-signal/5" : "border-line"} ${compact ? "p-5" : "p-10"} text-center transition-colors`} data-testid="dropzone">
      <p className="font-display text-xl">Drop files here</p>
      <p className="text-sm text-mute mt-1">JPG, PNG, WebP, SVG, GIF, MP4, WebM, PDF · originals are preserved</p>
      <div className="flex justify-center gap-2 mt-4">
        <button type="button" className="a-btn a-btn-p" onClick={() => fileRef.current.click()} data-testid="choose-files-btn">Choose files</button>
        <button type="button" className="a-btn" onClick={() => dirRef.current.click()} data-testid="choose-folder-btn">Upload folder</button>
      </div>
      <input ref={fileRef} type="file" multiple accept={ACCEPT} hidden onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }} data-testid="file-input" />
      <input ref={dirRef} type="file" multiple hidden webkitdirectory="" directory="" onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }} />
    </div>
  );
}

export function UploadList({ up }) {
  if (!up.items.length) return null;
  return (
    <ul className="divide-y divide-[var(--line)] border border-line mt-4 max-h-72 overflow-y-auto" data-testid="upload-list">
      {up.items.map((it) => (
        <li key={it.id} className="flex items-center gap-3 px-3 py-2 text-sm">
          <span className="flex-1 truncate">{it.name}</span>
          <span className="meta text-mute w-16 text-right">{fmtBytes(it.size)}</span>
          <span className="w-28">
            {it.status === "uploading" && it.stage && it.stage !== "uploading" && <span className="meta text-mute block" data-testid="upload-stage">{it.stage === "preparing" ? "Preparing previews…" : `Rendering ${it.stage}`}</span>}
            {it.status === "uploading" && <span className="block h-1 bg-line"><span className="block h-1 bg-signal transition-[width]" style={{ width: `${it.progress}%` }} /></span>}
            {it.status === "done" && <span className="text-[#1f9a4f] meta">Uploaded</span>}
            {it.status === "queued" && <span className="meta text-mute">Queued</span>}
            {it.status === "duplicate" && <span className="meta text-signal" title="Identical file already in the library — existing copy will be used">Duplicate</span>}
            {it.status === "failed" && <span className="meta text-[#d33]" title={it.error}>Failed</span>}
          </span>
          {it.status === "failed" && !it.fatal && <button className="a-btn !py-1" onClick={() => up.retry(it.id)}>Retry</button>}
          {it.status === "duplicate" && <button className="a-btn !py-1" onClick={() => up.force(it.id)}>Upload anyway</button>}
          <button onClick={() => up.remove(it.id)} aria-label="Remove file"><X size={14} /></button>
          {it.error && <span className="sr-only">{it.error}</span>}
        </li>
      ))}
    </ul>
  );
}

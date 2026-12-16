import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Check, Download, FileText, Film, RefreshCw, Search, Trash2 } from "lucide-react";
import { api, errMsg, mediaUrl } from "../lib/api";
import { Thumb } from "../components/media/Img";
import { DropZone, Field, Input, Modal, UploadList, fmtBytes, useUploader } from "./ui";
import { PageTitle } from "./AdminApp";

const KINDS = [["", "All"], ["image", "Images"], ["svg", "SVG"], ["gif", "GIF"], ["video", "Video"], ["pdf", "PDF"]];

function Tile({ m, selected, onClick }) {
  return (
    <button onClick={onClick} className={`relative text-left group border ${selected ? "border-signal" : "border-transparent"}`} data-testid={`media-${m.id}`}>
      <div className="relative aspect-square bg-surface overflow-hidden">
        <Thumb m={m} className="absolute inset-0 w-full h-full !object-contain" />
        {m.kind === "video" && <Film size={14} className="absolute top-1.5 left-1.5 text-white drop-shadow" />}
        {m.kind === "pdf" && <span className="absolute top-1.5 left-1.5 bg-ink text-paper meta !text-[10px] px-1">PDF · {m.pdf?.page_count}p</span>}
        {selected && <span className="absolute top-1.5 right-1.5 w-5 h-5 bg-signal text-white grid place-items-center"><Check size={12} /></span>}
        {m.duplicate && <span className="absolute bottom-1.5 left-1.5 bg-signal text-white meta !text-[9px] px-1">Duplicate</span>}
      </div>
      <p className="text-xs truncate mt-1">{m.title || m.filename}</p>
    </button>
  );
}

export function useMedia() {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const load = () => api.get("/admin/media").then((r) => setList(r.data || [])).catch(() => {}).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);
  return { list, load, loading };
}

function Browser({ list, selected, onToggle, folder, setFolder }) {
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("");
  const folders = useMemo(() => [...new Set(list.map((m) => m.folder || "Uploads"))].sort(), [list]);
  const shown = list.filter((m) => (!kind || m.kind === kind) && (!folder || (m.folder || "Uploads") === folder) && (!q || `${m.title} ${m.filename}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <div>
      <div className="flex flex-wrap gap-2 items-center mb-4">
        <label className="relative"><Search size={14} className="absolute left-2.5 top-2.5 text-mute" /><input className="a-input !pl-8 w-56" placeholder="Search media" value={q} onChange={(e) => setQ(e.target.value)} data-testid="media-search" /></label>
        <select className="a-input !w-auto" value={kind} onChange={(e) => setKind(e.target.value)} data-testid="media-kind-filter">{KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <select className="a-input !w-auto" value={folder} onChange={(e) => setFolder(e.target.value)} data-testid="media-folder-filter"><option value="">All folders</option>{folders.map((f) => <option key={f}>{f}</option>)}</select>
        <span className="meta text-mute ml-auto">{shown.length} files</span>
      </div>
      <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-8 gap-3">{shown.map((m) => <Tile key={m.id} m={m} selected={selected.includes(m.id)} onClick={() => onToggle(m)} />)}</div>
    </div>
  );
}

export function MediaPicker({ onPick, onClose, multiple, kinds }) {
  const { list, load } = useMedia();
  const [sel, setSel] = useState([]);
  const [folder, setFolder] = useState("");
  const up = useUploader(folder || "Uploads");
  const done = up.items.filter((x) => x.media && ["done", "duplicate"].includes(x.status)).length;
  useEffect(() => { if (done) load(); }, [done]); // eslint-disable-line react-hooks/exhaustive-deps
  const avail = kinds ? list.filter((m) => kinds.includes(m.kind)) : list;
  const toggle = (m) => setSel((s) => (multiple ? (s.includes(m.id) ? s.filter((x) => x !== m.id) : [...s, m.id]) : [m.id]));
  return (
    <Modal title="Select media" onClose={onClose} wide>
      <DropZone compact onFiles={up.add} /><UploadList up={up} />
      <div className="mt-6 max-h-[55vh] overflow-y-auto"><Browser list={avail} selected={sel} onToggle={toggle} folder={folder} setFolder={setFolder} /></div>
      <div className="flex justify-end gap-2 mt-5 pt-4 border-t border-line">
        <button className="a-btn" onClick={onClose}>Cancel</button>
        <button className="a-btn a-btn-p" disabled={!sel.length} onClick={() => { onPick(sel.map((id) => list.find((m) => m.id === id)).filter(Boolean)); onClose(); }} data-testid="media-picker-confirm">Use {sel.length || ""} selected</button>
      </div>
    </Modal>
  );
}

function Detail({ m, onChange, onClose }) {
  const [f, setF] = useState({ title: m.title, alt: m.alt, folder: m.folder });
  const rep = useRef(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setF({ title: m.title, alt: m.alt, folder: m.folder }); }, [m]);
  const save = async () => { await api.patch(`/admin/media/${m.id}`, f); toast("Saved"); onChange(); };
  const replace = async (file) => {
    const fd = new FormData(); fd.append("file", file); setBusy(true);
    try { await api.post(`/admin/media/${m.id}/replace`, fd, { timeout: 0 }); toast("File replaced everywhere it is used"); onChange(); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  const del = async () => {
    const used = m.used_in?.length ? `\n\nUsed in: ${m.used_in.map((u) => u.title).join(", ")}. It will disappear from those places.` : "";
    if (!window.confirm(`Move "${m.title}" to trash?${used}`)) return;
    await api.patch(`/admin/media/${m.id}`, { deleted: true }); toast("Moved to trash"); onClose(); onChange();
  };
  return (
    <aside className="border border-line p-4 space-y-4 lg:sticky lg:top-6 self-start" data-testid="media-detail">
      <div className="bg-surface aspect-[4/3] grid place-items-center overflow-hidden">
        {m.kind === "video" ? <video src={mediaUrl(m, "original")} controls className="max-h-full max-w-full" /> : m.kind === "pdf" ? <a href={mediaUrl(m, "original")} target="_blank" rel="noreferrer" className="h-full"><Thumb m={m} className="h-full w-auto" /></a> : <Thumb m={m} className="max-h-full max-w-full object-contain" />}
      </div>
      <dl className="grid grid-cols-2 gap-2 text-xs">
        <div><dt className="a-label">Dimensions</dt><dd>{m.width} × {m.height}</dd></div><div><dt className="a-label">Size</dt><dd>{fmtBytes(m.size)}</dd></div>
        <div><dt className="a-label">Type</dt><dd>{m.ext?.toUpperCase()}{m.duration ? ` · ${m.duration}s` : ""}</dd></div>
        {m.pdf && <div><dt className="a-label">Pages</dt><dd>{m.pdf.page_count} · {m.pdf.status === "ready" ? "flipbook ready" : `${m.pdf.status} ${m.pdf.rendered}/${m.pdf.page_count}`}</dd></div>}
      </dl>
      <Field label="Title"><Input value={f.title} onChange={(v) => setF({ ...f, title: v })} data-testid="media-title-input" /></Field>
      <Field label="Alt text"><Input value={f.alt} onChange={(v) => setF({ ...f, alt: v })} /></Field>
      <Field label="Folder"><Input value={f.folder} onChange={(v) => setF({ ...f, folder: v })} /></Field>
      <div><p className="a-label">Used in</p><p className="text-sm">{m.used_in?.length ? m.used_in.map((u) => u.title).join(", ") : "Not used yet"}</p></div>
      <div className="flex flex-wrap gap-2">
        <button className="a-btn a-btn-p" onClick={save} data-testid="media-save">Save</button>
        <button className="a-btn" disabled={busy} onClick={() => rep.current.click()}><RefreshCw size={13} />{busy ? "Replacing…" : "Replace"}</button>
        <a className="a-btn" href={mediaUrl(m, "original") + "&download=1"}><Download size={13} />Original</a>
        <button className="a-btn" onClick={del} data-testid="media-delete"><Trash2 size={13} /></button>
        <input ref={rep} type="file" hidden onChange={(e) => e.target.files[0] && replace(e.target.files[0])} />
      </div>
    </aside>
  );
}

export default function MediaLibrary() {
  const { list, load, loading } = useMedia();
  const [sel, setSel] = useState(null);
  const [folder, setFolder] = useState("");
  const up = useUploader(folder || "Uploads");
  const finished = up.items.filter((x) => ["done", "duplicate"].includes(x.status)).length;
  useEffect(() => { if (finished) load(); }, [finished]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = list.reduce((a, m) => a + (m.total_bytes || m.size || 0), 0);
  const cur = sel && list.find((m) => m.id === sel);
  return (
    <div data-testid="admin-media">
      <PageTitle title="Media library"><span className="meta text-mute self-center">Storage used · {fmtBytes(total)}</span></PageTitle>
      <DropZone onFiles={up.add} /><UploadList up={up} />
      <div className={`grid gap-6 mt-8 ${cur ? "lg:grid-cols-[minmax(0,1fr)_340px]" : ""}`}>
        {loading ? <div className="skeleton h-64" /> : list.length ? <Browser list={list} selected={sel ? [sel] : []} onToggle={(m) => setSel(m.id === sel ? null : m.id)} folder={folder} setFolder={setFolder} /> : <p className="text-mute py-10 text-center"><FileText className="mx-auto mb-2" />No media yet — drop files above.</p>}
        {cur && <Detail m={cur} onChange={load} onClose={() => setSel(null)} />}
      </div>
    </div>
  );
}

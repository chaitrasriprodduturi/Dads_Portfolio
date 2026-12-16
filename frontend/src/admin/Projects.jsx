import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Copy, Eye, Lock, Pencil } from "lucide-react";
import { api, errMsg } from "../lib/api";
import { Thumb } from "../components/media/Img";
import { DropZone, Field, Input, Modal, UploadList, useSortable, useUploader } from "./ui";
import { PageTitle } from "./AdminApp";

function BulkUpload({ cats, onClose, onDone }) {
  const up = useUploader("Bulk uploads");
  const [o, setO] = useState({ mode: "individual", title: "", category_ids: [], status: "draft", year: "", client: "" });
  const [busy, setBusy] = useState(false);
  const ready = up.items.filter((x) => x.media && ["done", "duplicate"].includes(x.status));
  const create = async () => {
    setBusy(true);
    try {
      const r = await api.post("/admin/projects/batch", { ...o, media_ids: [...new Set(ready.map((x) => x.media.id))] });
      toast(`${r.data.created.length} project${r.data.created.length === 1 ? "" : "s"} created`); onDone();
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <Modal title="Bulk upload" onClose={onClose} wide>
      <DropZone onFiles={up.add} /><UploadList up={up} />
      <div className="grid sm:grid-cols-3 gap-4 mt-6">
        <Field label="Create as"><select className="a-input" value={o.mode} onChange={(e) => setO({ ...o, mode: e.target.value })} data-testid="bulk-mode"><option value="individual">One project per file</option><option value="grouped">One grouped project</option></select></Field>
        {o.mode === "grouped" && <Field label="Project title"><Input value={o.title} onChange={(v) => setO({ ...o, title: v })} placeholder="Uses first filename if empty" /></Field>}
        <Field label="Status"><select className="a-input" value={o.status} onChange={(e) => setO({ ...o, status: e.target.value })} data-testid="bulk-status"><option value="draft">Save as drafts</option><option value="published">Publish immediately</option></select></Field>
        <Field label="Year"><Input value={o.year} onChange={(v) => setO({ ...o, year: v })} /></Field>
        <Field label="Client"><Input value={o.client} onChange={(v) => setO({ ...o, client: v })} /></Field>
      </div>
      <p className="a-label mt-5">Assign categories</p>
      <div className="flex flex-wrap gap-1.5">{cats.map((c) => { const on = o.category_ids.includes(c.id); return <button key={c.id} type="button" onClick={() => setO({ ...o, category_ids: on ? o.category_ids.filter((x) => x !== c.id) : [...o.category_ids, c.id] })} className={`text-xs px-2 py-1 border ${on ? "bg-ink text-paper border-ink" : "border-line"}`}>{c.name}</button>; })}</div>
      <div className="flex justify-between items-center mt-6 pt-4 border-t border-line">
        <span className="text-sm text-mute">{ready.length} file{ready.length === 1 ? "" : "s"} ready · titles come from filenames · PDFs become flipbooks automatically</span>
        <button className="a-btn a-btn-p" disabled={!ready.length || up.busy || busy} onClick={create} data-testid="bulk-create-btn">{busy ? "Creating…" : "Create projects"}</button>
      </div>
    </Modal>
  );
}

export default function Projects() {
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const [data, setData] = useState({ projects: [], media: {} });
  const [cats, setCats] = useState([]);
  const [trash, setTrash] = useState(false);
  const [sel, setSel] = useState([]);
  const [q, setQ] = useState("");
  const [bulkCat, setBulkCat] = useState("");
  const load = () => api.get(`/admin/projects?deleted=${trash}`).then((r) => setData(r.data)).catch(() => {});
  useEffect(() => { load(); setSel([]); }, [trash]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { api.get("/admin/categories").then((r) => setCats(r.data || [])); }, []);
  const [attn, setAttn] = useState(false);
  const needs = (p) => /^(\d|ad post|artboard|video \d|untitled)|\(untitled\)|^\d+(st|nd|rd|th) /i.test(p.title) || !p.description || !(p.category_ids || []).length || !p.cover_media_id;
  const list = useMemo(() => data.projects.filter((p) => (!q || p.title.toLowerCase().includes(q.toLowerCase())) && (!attn || needs(p))), [data, q, attn]); // eslint-disable-line react-hooks/exhaustive-deps
  const catName = (id) => cats.find((c) => c.id === id)?.name;
  const bulk = async (action, value) => {
    if (!sel.length) return;
    if (action === "delete" && !window.confirm(`Move ${sel.length} project(s) to trash?`)) return;
    await api.post("/admin/projects/bulk", { ids: sel, action, value }); toast("Updated"); setSel([]); load();
  };
  const reorder = async (n) => { setData({ ...data, projects: n }); await api.post("/admin/projects/bulk", { ids: n.map((p) => p.id), action: "reorder" }); };
  const drag = useSortable(list, reorder);
  const dup = async (p) => { const r = await api.post(`/admin/projects/${p.id}/duplicate`); nav(`/admin/projects/${r.data.id}`); };
  const purge = async (p) => { if (window.confirm(`Permanently delete "${p.title}"? This cannot be undone.`)) { await api.delete(`/admin/projects/${p.id}`); load(); } };
  const all = sel.length === list.length && list.length > 0;

  return (
    <div data-testid="admin-projects">
      <PageTitle title="Projects">
        <button className="a-btn" onClick={() => setSp({ upload: "1" })} data-testid="open-bulk-upload">Bulk upload</button>
        <Link to="/admin/projects/new" className="a-btn a-btn-p" data-testid="new-project-btn">New project</Link>
      </PageTitle>
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <div className="flex border border-line">{[[false, "Active"], [true, "Trash"]].map(([v, l]) => <button key={l} onClick={() => setTrash(v)} className={`px-3 py-1.5 text-sm ${trash === v ? "bg-ink text-paper" : ""}`} data-testid={`tab-${l.toLowerCase()}`}>{l}</button>)}</div>
        <input className="a-input !w-56" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} data-testid="admin-project-search" />
        <label className="flex items-center gap-2 text-sm ml-2"><input type="checkbox" checked={attn} onChange={(e) => setAttn(e.target.checked)} data-testid="needs-attention-toggle" />Needs details ({data.projects.filter(needs).length})</label>
        {sel.length > 0 && (
          <div className="flex flex-wrap gap-2 items-center ml-auto" data-testid="bulk-actions">
            <span className="meta">{sel.length} selected</span>
            {trash ? <button className="a-btn" onClick={() => bulk("restore")}>Restore</button> : <>
              <button className="a-btn" onClick={() => bulk("publish")} data-testid="bulk-publish">Publish</button>
              <button className="a-btn" onClick={() => bulk("unpublish")} data-testid="bulk-unpublish">Unpublish</button>
              <select className="a-input !w-auto" value={bulkCat} onChange={(e) => setBulkCat(e.target.value)}><option value="">Category…</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
              <button className="a-btn" disabled={!bulkCat} onClick={() => bulk("add_category", bulkCat)}>Add</button>
              <button className="a-btn" disabled={!bulkCat} onClick={() => bulk("remove_category", bulkCat)}>Remove</button>
              <button className="a-btn" onClick={() => bulk("delete")} data-testid="bulk-delete">Trash</button>
            </>}
          </div>
        )}
      </div>
      <div className="border-t border-line overflow-x-auto">
        <table className="w-full text-sm min-w-[860px] table-fixed">
          <thead><tr className="text-left text-[12.5px] font-semibold text-mute"><th className="p-2 w-10"><input type="checkbox" checked={all} onChange={() => setSel(all ? [] : list.map((p) => p.id))} aria-label="Select all" /></th><th className="p-2 w-16" /><th className="p-2">Title</th><th className="p-2 w-28">Status</th><th className="p-2 w-52">Categories</th><th className="p-2 w-16">Year</th><th className="p-2 w-16">Views</th><th className="p-2 w-32" /></tr></thead>
          <tbody>
            {list.map((p, i) => (
              <tr key={p.id} {...(!trash && !q && !attn ? drag(i) : {})} className="border-t border-line hover:bg-surface" data-testid={`admin-project-row-${p.slug}`}>
                <td className="p-2"><input type="checkbox" checked={sel.includes(p.id)} onChange={() => setSel(sel.includes(p.id) ? sel.filter((x) => x !== p.id) : [...sel, p.id])} aria-label={`Select ${p.title}`} /></td>
                <td className="p-2"><Thumb m={data.media[p.cover_media_id]} className="w-11 h-11" /></td>
                <td className="p-2"><Link to={`/admin/projects/${p.id}`} className="font-medium hover:text-signal">{p.title}</Link>{p.visibility === "private" && <Lock size={12} className="inline ml-1.5" />}{needs(p) && <span className="ml-2 text-[11px] text-signal" title="Temporary-looking title, or missing description, category or thumbnail">needs details</span>}</td>
                <td className="p-2"><span className={`meta !text-[10px] px-1.5 py-0.5 ${p.status === "published" ? "bg-[#1f9a4f] text-white" : "bg-surface"}`}>{p.status}</span>{p.visibility === "unlisted" && <span className="meta !text-[10px] ml-1">unlisted</span>}</td>
                <td className="p-2 text-mute max-w-[220px] truncate">{(p.category_ids || []).map(catName).filter(Boolean).join(", ")}</td>
                <td className="p-2">{p.year}</td><td className="p-2 tnum">{p.views || 0}</td>
                <td className="p-2"><div className="flex gap-1 justify-end">
                  {trash ? <button className="a-btn !py-1" onClick={() => purge(p)}>Delete forever</button> : <>
                    <Link to={`/admin/projects/${p.id}`} className="a-btn !px-2 !py-1" aria-label="Edit"><Pencil size={13} /></Link>
                    <a href={`/project/${p.slug}`} target="_blank" rel="noreferrer" className="a-btn !px-2 !py-1" aria-label="Preview"><Eye size={13} /></a>
                    <button className="a-btn !px-2 !py-1" onClick={() => dup(p)} aria-label="Duplicate"><Copy size={13} /></button>
                  </>}
                </div></td>
              </tr>
            ))}
          </tbody>
        </table>
        {!list.length && <p className="text-center text-mute py-12">{trash ? "Trash is empty." : "No projects yet — start with a bulk upload."}</p>}
      </div>
      {!trash && <p className="text-xs text-mute mt-3">Drag rows to set the curated order shown on the Work page.</p>}
      {sp.get("upload") && <BulkUpload cats={cats} onClose={() => setSp({})} onDone={() => { setSp({}); load(); }} />}
    </div>
  );
}

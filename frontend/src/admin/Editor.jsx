import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Copy, Eye, EyeOff, Trash2, X } from "lucide-react";
import { api, errMsg } from "../lib/api";
import { Thumb } from "../components/media/Img";
import { Area, Field, Input, ListEditor, Tags, useSortable } from "./ui";
import { MediaPicker } from "./MediaLibrary";
import { CaseEditor } from "./CaseEditor";

const TEMPLATES = [["gallery", "Simple gallery"], ["case", "Detailed case study"], ["fullscreen", "Fullscreen media"], ["screens", "DOOH / 3D screen showcase (dark)"], ["cinema", "Cinema (dark screening room)"]];
const BLOCKS = {
  heading: ["Heading", { text: "", eyebrow: "" }], text: ["Rich text", { text: "" }], image: ["Image", { media_id: null, caption: "", size: "full" }],
  gallery: ["Image gallery", { media_ids: [], layout: "masonry" }], carousel: ["Carousel", { media_ids: [] }], video: ["Video", { media_id: null, url: "", cinema: false, caption: "" }],
  pdf: ["PDF flipbook", { media_id: null, mode: "flipbook", allow_download: false }], compare: ["Comparison slider", { media_ids: [], labels: [] }],
  palette: ["Colour palette", { colors: [] }], typography: ["Typography", { fonts: [] }], views: ["Mockup / screen switcher", { items: [], frame: "none" }],
  process: ["Process stages", { items: [] }], timeline: ["Process timeline", { items: [] }], divider: ["Divider", {}], spacer: ["Spacing", { size: "m" }],
};
const uid = () => Math.random().toString(36).slice(2, 12);
const EMPTY = { title: "", client: "", year: "", category_ids: [], subcategory: "", industry: "", duration: "", role: "", project_type: "", description: "", brief: "", challenge: "", research: "", concept: "", workflow: "", solution: "", results: "", deliverables: "", case: null, software: [], template: "gallery", cover_media_id: null, blocks: [], status: "draft", visibility: "public", recruiter: false, seo_description: "", show_locked_cover: false };

function MediaList({ ids = [], media, onChange, pick, kinds }) {
  const drag = useSortable(ids, onChange);
  return (
    <div className="flex flex-wrap gap-2">
      {ids.map((id, i) => (
        <div key={id + i} {...drag(i)} className="relative w-20 h-20 border border-line cursor-grab">
          <Thumb m={media[id]} className="w-full h-full !object-contain" />
          <button type="button" onClick={() => onChange(ids.filter((_, j) => j !== i))} className="absolute -top-2 -right-2 w-5 h-5 bg-ink text-paper grid place-items-center" aria-label="Remove"><X size={11} /></button>
        </div>
      ))}
      <button type="button" onClick={() => pick({ multiple: true, kinds, onPick: (ms) => onChange([...ids, ...ms.map((m) => m.id)]) })} className="w-20 h-20 border border-dashed border-line text-xs text-mute hover:border-ink" data-testid="add-media-btn">+ Add</button>
    </div>
  );
}

function MediaSlot({ id, media, onChange, pick, kinds, label = "Choose" }) {
  return (
    <div className="flex items-center gap-3">
      {id && <Thumb m={media[id]} className="w-16 h-16 border border-line !object-contain" />}
      <button type="button" className="a-btn" onClick={() => pick({ multiple: false, kinds, onPick: (ms) => onChange(ms[0]?.id || null) })} data-testid="choose-media-btn">{id ? "Change" : label}</button>
      {id && <button type="button" className="a-btn" onClick={() => onChange(null)}>Remove</button>}
    </div>
  );
}

function StageItems({ items = [], media, onChange, pick, labelPh = "Label" }) {
  const drag = useSortable(items, onChange);
  return (
    <div className="space-y-2">
      {items.map((it, i) => (
        <div key={i} {...drag(i)} draggable={false} className="flex items-center gap-2 border border-line p-2">
          <span className="text-mute cursor-grab" draggable onDragStart={drag(i).onDragStart}>⋮⋮</span>
          <Thumb m={media[it.media_id]} className="w-12 h-12 !object-contain" />
          <input className="a-input" placeholder={labelPh} value={it.label || ""} onChange={(e) => onChange(items.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
          <button type="button" onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label="Remove"><X size={14} /></button>
        </div>
      ))}
      <button type="button" className="a-btn" onClick={() => pick({ multiple: true, onPick: (ms) => onChange([...items, ...ms.map((m) => ({ media_id: m.id, label: "" }))]) })}>+ Add images</button>
    </div>
  );
}

function BlockForm({ b, set, media, pick }) {
  const d = b.data;
  const u = (k) => (v) => set({ ...d, [k]: v });
  switch (b.type) {
    case "heading": return <div className="grid sm:grid-cols-3 gap-3"><Field label="Eyebrow"><Input value={d.eyebrow} onChange={u("eyebrow")} /></Field><Field label="Heading" className="sm:col-span-2"><Input value={d.text} onChange={u("text")} /></Field></div>;
    case "text": return <Field label="Text (blank line = new paragraph)"><Area rows={6} value={d.text} onChange={u("text")} /></Field>;
    case "image": return <div className="grid sm:grid-cols-3 gap-3 items-end"><MediaSlot id={d.media_id} media={media} onChange={u("media_id")} pick={pick} /><Field label="Caption"><Input value={d.caption} onChange={u("caption")} /></Field><Field label="Width"><select className="a-input" value={d.size} onChange={(e) => u("size")(e.target.value)}><option value="full">Full</option><option value="inset">Inset</option></select></Field></div>;
    case "gallery": return <><Field label="Layout" className="mb-3 max-w-xs"><select className="a-input" value={d.layout} onChange={(e) => u("layout")(e.target.value)}><option value="masonry">Masonry (original proportions)</option><option value="grid">Even grid</option><option value="logos">Logo exhibition</option><option value="social">Social grid</option></select></Field><MediaList ids={d.media_ids} media={media} onChange={u("media_ids")} pick={pick} /></>;
    case "carousel": return <MediaList ids={d.media_ids} media={media} onChange={u("media_ids")} pick={pick} />;
    case "video": return <div className="grid sm:grid-cols-2 gap-3"><div><p className="a-label">Uploaded video (MP4/WebM)</p><MediaSlot id={d.media_id} media={media} onChange={u("media_id")} pick={pick} kinds={["video"]} /></div><Field label="…or YouTube / Vimeo URL"><Input value={d.url} onChange={u("url")} placeholder="https://youtu.be/…" /></Field><div><p className="a-label">Custom poster image</p><MediaSlot id={d.poster_media_id} media={media} onChange={u("poster_media_id")} pick={pick} kinds={["image"]} /></div><Field label="Caption"><Input value={d.caption} onChange={u("caption")} /></Field><label className="flex gap-2 text-sm"><input type="checkbox" checked={!!d.cinema} onChange={(e) => u("cinema")(e.target.checked)} />Cinema viewing frame</label></div>;
    case "pdf": return <div className="grid sm:grid-cols-3 gap-3 items-end"><MediaSlot id={d.media_id} media={media} onChange={u("media_id")} pick={pick} kinds={["pdf"]} label="Choose PDF" /><Field label="Presentation"><select className="a-input" value={d.mode} onChange={(e) => u("mode")(e.target.value)}><option value="flipbook">Flipbook</option><option value="standard">Standard PDF</option><option value="slideshow">Slideshow</option><option value="single">Single-page artwork</option></select></Field><label className="flex gap-2 text-sm"><input type="checkbox" checked={!!d.allow_download} onChange={(e) => u("allow_download")(e.target.checked)} />Allow PDF download</label></div>;
    case "compare": return <><p className="text-xs text-mute mb-2">First image = before, last = after; add more for transformation stages.</p><MediaList ids={d.media_ids} media={media} onChange={u("media_ids")} pick={pick} /><Field label="Stage labels" className="mt-3"><Tags value={d.labels} onChange={u("labels")} placeholder="Original, Retouched, Final" /></Field></>;
    case "palette": return <ListEditor items={d.colors} onChange={u("colors")} fields={[["name", "Name"], ["hex", "#FF4D00"]]} addLabel="Add colour" />;
    case "typography": return <ListEditor items={d.fonts} onChange={u("fonts")} fields={[["name", "Typeface name"], ["usage", "Usage"], ["sample", "Sample text"]]} addLabel="Add typeface" />;
    case "views": return <><Field label="Frame" className="mb-3 max-w-xs"><select className="a-input" value={d.frame} onChange={(e) => u("frame")(e.target.value)}><option value="none">None</option><option value="screen">Digital screen / LED</option><option value="billboard">Billboard / hoarding</option><option value="phone">Phone</option></select></Field><StageItems items={d.items} media={media} onChange={u("items")} pick={pick} labelPh="e.g. Original creative / Mockup / Installation" /></>;
    case "process": return <StageItems items={d.items} media={media} onChange={u("items")} pick={pick} labelPh="e.g. Sketch / Line art / Colour / Final" />;
    case "timeline": return <ListEditor items={d.items} onChange={u("items")} fields={[["label", "Step"], ["text", "Description", "area"]]} addLabel="Add step" />;
    case "spacer": return <select className="a-input max-w-xs" value={d.size} onChange={(e) => u("size")(e.target.value)}><option value="s">Small</option><option value="m">Medium</option><option value="l">Large</option></select>;
    default: return null;
  }
}

export default function Editor() {
  const { id } = useParams();
  const nav = useNavigate();
  const isNew = id === "new";
  const [p, setP] = useState(EMPTY);
  const [media, setMedia] = useState({});
  const [cats, setCats] = useState([]);
  const [picker, setPicker] = useState(null);
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    api.get("/admin/categories").then((r) => setCats(r.data || []));
    if (!isNew) api.get(`/admin/projects/${id}`).then((r) => { setP({ ...EMPTY, ...r.data.project }); setMedia(r.data.media || {}); }).catch(() => toast.error("Project not found"));
  }, [id, isNew]);
  const set = (k) => (v) => setP((x) => ({ ...x, [k]: v }));
  const pick = (opts) => setPicker({ ...opts, onPick: (ms) => { setMedia((m) => ({ ...m, ...Object.fromEntries(ms.map((x) => [x.id, x])) })); opts.onPick(ms); } });
  const blocks = p.blocks || [];
  const setBlocks = (b) => set("blocks")(b);
  const drag = useSortable(blocks, setBlocks);
  const move = (i, d) => { const n = [...blocks]; const j = i + d; if (j < 0 || j >= n.length) return; [n[i], n[j]] = [n[j], n[i]]; setBlocks(n); };
  const save = async (status) => {
    if (!p.title.trim()) return toast.error("Add a title first");
    if (p.visibility === "private" && !p.has_password && !password) return toast.error("Set a password for this private project");
    setSaving(true);
    const body = { ...p, status: status || p.status, ...(password ? { password } : {}) };
    try {
      const r = isNew ? await api.post("/admin/projects", body) : await api.put(`/admin/projects/${id}`, body);
      setP({ ...EMPTY, ...r.data, has_password: p.has_password || !!password }); setPassword("");
      toast(status === "published" ? "Published" : "Saved");
      if (isNew) nav(`/admin/projects/${r.data.id}`, { replace: true });
    } catch (e) { toast.error(errMsg(e)); } finally { setSaving(false); }
  };
  const trash = async () => { if (!window.confirm("Move this project to trash? You can restore it later.")) return; await api.post("/admin/projects/bulk", { ids: [id], action: "delete" }); nav("/admin/projects"); };

  return (
    <div data-testid="project-editor">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-8 sticky top-0 bg-paper z-20 py-3 border-b border-line">
        <div><Link to="/admin/projects" className="meta text-mute">← Projects</Link><h1 className="font-display text-3xl tracking-tight">{p.title || "Untitled project"}</h1></div>
        <div className="flex flex-wrap gap-2">
          {!isNew && <a className="a-btn" href={`/project/${p.slug}`} target="_blank" rel="noreferrer" data-testid="editor-preview"><Eye size={14} />Preview</a>}
          {!isNew && <button className="a-btn" onClick={trash}><Trash2 size={14} /></button>}
          <button className="a-btn" disabled={saving} onClick={() => save()} data-testid="editor-save">Save {p.status === "draft" ? "draft" : ""}</button>
          {p.status === "published" ? <button className="a-btn" disabled={saving} onClick={() => save("draft")}>Unpublish</button> : <button className="a-btn a-btn-p" disabled={saving} onClick={() => save("published")} data-testid="editor-publish">Publish</button>}
        </div>
      </div>
      <div className="grid xl:grid-cols-[minmax(0,1fr)_360px] gap-8">
        <div className="space-y-8 min-w-0">
          <section className="grid sm:grid-cols-2 gap-4">
            <Field label="Title" className="sm:col-span-2"><Input value={p.title} onChange={set("title")} data-testid="editor-title" /></Field>
            <Field label="Project overview" className="sm:col-span-2"><Area rows={3} value={p.description} onChange={set("description")} data-testid="editor-overview" /></Field>
            {[["client", "Brand"], ["deliverables", "Deliverable"], ["year", "Year"], ["industry", "Industry"], ["duration", "Project duration"], ["role", "My role"], ["project_type", "Project type"], ["subcategory", "Subcategory"]].map(([k, l]) => <Field key={k} label={l}><Input value={Array.isArray(p[k]) ? p[k].join(", ") : p[k]} onChange={set(k)} data-testid={`editor-${k}`} /></Field>)}
            <Field label="Software used"><Tags value={p.software} onChange={set("software")} placeholder="Photoshop, Illustrator" /></Field>
          </section>
          <CaseEditor value={p.case} onChange={set("case")} />
          <details className="border border-line p-4"><summary className="cursor-pointer a-label !mb-0">Additional long-form sections (optional)</summary>
            <div className="grid gap-4 mt-4">{[["brief", "Creative brief"], ["direction", "Creative direction"], ["challenge", "Challenge"], ["research", "Research"], ["concept", "Concept development"], ["process", "Design process"], ["workflow", "Creative workflow"], ["solution", "Design solution"], ["execution", "Final execution"], ["application", "Real-world application"], ["results", "Results (real data only)"], ["credits", "Credits"]].map(([k, l]) => <Field key={k} label={l}><Area rows={3} value={p[k]} onChange={set(k)} /></Field>)}</div>
          </details>
          <section>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3"><h2 className="a-label !mb-0">Content blocks — drag to reorder</h2>
              <select className="a-input !w-auto" value="" onChange={(e) => e.target.value && setBlocks([...blocks, { id: uid(), type: e.target.value, hidden: false, data: JSON.parse(JSON.stringify(BLOCKS[e.target.value][1])) }])} data-testid="add-block-select">
                <option value="">+ Add block</option>{Object.entries(BLOCKS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
              </select></div>
            <div className="space-y-3">
              {blocks.map((b, i) => (
                <div key={b.id} {...drag(i)} draggable={false} className={`border border-line bg-paper ${b.hidden ? "opacity-50" : ""}`} data-testid={`block-${b.type}-${i}`}>
                  <div draggable onDragStart={drag(i).onDragStart} className="flex items-center gap-2 px-3 py-2 border-b border-line bg-surface cursor-grab">
                    <span className="cursor-grab text-mute">⋮⋮</span><span className="text-sm font-medium flex-1">{BLOCKS[b.type]?.[0] || b.type}</span>
                    <button onClick={() => move(i, -1)} aria-label="Move up"><ArrowUp size={14} /></button><button onClick={() => move(i, 1)} aria-label="Move down"><ArrowDown size={14} /></button>
                    <button onClick={() => setBlocks([...blocks.slice(0, i + 1), { ...JSON.parse(JSON.stringify(b)), id: uid() }, ...blocks.slice(i + 1)])} aria-label="Duplicate block"><Copy size={14} /></button>
                    <button onClick={() => setBlocks(blocks.map((x, j) => (j === i ? { ...x, hidden: !x.hidden } : x)))} aria-label="Hide block">{b.hidden ? <EyeOff size={14} /> : <Eye size={14} />}</button>
                    <button onClick={() => setBlocks(blocks.filter((_, j) => j !== i))} aria-label="Remove block"><Trash2 size={14} /></button>
                  </div>
                  <div className="p-3"><BlockForm b={b} media={media} pick={pick} set={(data) => setBlocks(blocks.map((x, j) => (j === i ? { ...x, data } : x)))} /></div>
                </div>
              ))}
              {!blocks.length && <p className="text-sm text-mute border border-dashed border-line p-6 text-center">A simple project only needs a title and an image block.</p>}
            </div>
          </section>
        </div>
        <aside className="space-y-5 xl:sticky xl:top-24 self-start">
          <Field label="Cover / thumbnail (also the video poster in galleries)"><MediaSlot id={p.cover_media_id} media={media} onChange={set("cover_media_id")} pick={pick} label="Choose cover" /></Field>
          <Field label="Presentation template"><select className="a-input" value={p.template} onChange={(e) => set("template")(e.target.value)} data-testid="editor-template">{TEMPLATES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <Field label="Visibility"><select className="a-input" value={p.visibility} onChange={(e) => set("visibility")(e.target.value)} data-testid="editor-visibility"><option value="public">Public</option><option value="unlisted">Unlisted (link only)</option><option value="private">Password protected</option></select></Field>
          {p.visibility === "private" && <Field label={p.has_password ? "New password (leave blank to keep)" : "Project password"}><input className="a-input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} data-testid="editor-password" /></Field>}
          <div><p className="a-label">Categories</p><div className="flex flex-wrap gap-1.5">{cats.map((c) => { const on = (p.category_ids || []).includes(c.id); return <button key={c.id} type="button" onClick={() => set("category_ids")(on ? p.category_ids.filter((x) => x !== c.id) : [...(p.category_ids || []), c.id])} className={`text-xs px-2 py-1 border ${on ? "bg-ink text-paper border-ink" : "border-line"}`}>{c.name}</button>; })}</div></div>
          <Field label="SEO description"><Area rows={2} value={p.seo_description} onChange={set("seo_description")} /></Field>
          <Field label="URL slug"><Input value={p.slug} onChange={set("slug")} placeholder="auto from title" /></Field>
        </aside>
      </div>
      {picker && <MediaPicker multiple={picker.multiple} kinds={picker.kinds} onPick={picker.onPick} onClose={() => setPicker(null)} />}
    </div>
  );
}

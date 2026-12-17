import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { api, BASE, errMsg } from "../lib/api";
import { useSite } from "../lib/api";
import { Thumb } from "../components/media/Img";
import { Area, Field, Input, ListEditor, Tags, fmtBytes } from "./ui";
import { MediaPicker } from "./MediaLibrary";
import { PageTitle } from "./AdminApp";

const TABS = ["Profile", "Homepage", "About", "Categories", "Services", "Brand & SEO", "Notifications", "Security"];
const PRESENTATIONS = ["gallery", "logos", "posters", "social", "publications", "screens", "cinema", "motion", "case"];

function Categories() {
  const [list, setList] = useState([]);
  const [picker, setPicker] = useState(null);
  const [merge, setMerge] = useState({ source_id: "", target_id: "" });
  const load = () => api.get("/admin/categories").then((r) => setList(r.data || []));
  useEffect(() => { load(); }, []);
  const save = async (c) => { await api.put(`/admin/categories/${c.id}`, c); toast("Category saved"); load(); };
  const upd = (i, k, v) => setList(list.map((c, j) => (j === i ? { ...c, [k]: v } : c)));
  const move = async (i, d) => { const n = [...list]; const j = i + d; if (j < 0 || j >= n.length) return; [n[i], n[j]] = [n[j], n[i]]; setList(n); await api.post("/admin/categories/reorder", n.map((c) => c.id)); };
  const add = async () => { const name = window.prompt("New category name"); if (name) { await api.post("/admin/categories", { name }); load(); } };
  const del = async (c) => { if (window.confirm(`Delete "${c.name}"? Projects stay, they just lose this category.`)) { await api.delete(`/admin/categories/${c.id}`); load(); } };
  const doMerge = async () => { if (!merge.source_id || !merge.target_id || merge.source_id === merge.target_id) return; if (!window.confirm("Merge categories? The source category is removed.")) return; await api.post("/admin/categories/merge", merge); toast("Merged"); load(); };
  return (
    <div className="space-y-2" data-testid="settings-categories">
      <div className="flex flex-wrap gap-2 items-end mb-4">
        <button className="a-btn a-btn-p" onClick={add} data-testid="add-category-btn">+ New category</button>
        <span className="text-sm text-mute ml-4">Merge</span>
        <select className="a-input !w-auto" value={merge.source_id} onChange={(e) => setMerge({ ...merge, source_id: e.target.value })}><option value="">from…</option>{list.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <select className="a-input !w-auto" value={merge.target_id} onChange={(e) => setMerge({ ...merge, target_id: e.target.value })}><option value="">into…</option>{list.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <button className="a-btn" onClick={doMerge}>Merge</button>
      </div>
      {list.map((c, i) => (
        <div key={c.id} className="border border-line p-3 grid grid-cols-12 gap-2 items-center">
          <div className="col-span-12 md:col-span-1 flex md:flex-col gap-1"><button onClick={() => move(i, -1)} aria-label="Up"><ArrowUp size={14} /></button><button onClick={() => move(i, 1)} aria-label="Down"><ArrowDown size={14} /></button></div>
          <input className="a-input col-span-6 md:col-span-3" value={c.name} onChange={(e) => upd(i, "name", e.target.value)} />
          <select className="a-input col-span-6 md:col-span-2" value={c.presentation} onChange={(e) => upd(i, "presentation", e.target.value)}>{PRESENTATIONS.map((p) => <option key={p}>{p}</option>)}</select>
          <select className="a-input col-span-6 md:col-span-2" value={c.parent_id || ""} onChange={(e) => upd(i, "parent_id", e.target.value || null)}><option value="">Top level</option>{list.filter((x) => x.id !== c.id).map((x) => <option key={x.id} value={x.id}>Sub of {x.name}</option>)}</select>
          <label className="col-span-3 md:col-span-1 text-xs flex gap-1 items-center"><input type="checkbox" checked={c.hidden} onChange={(e) => upd(i, "hidden", e.target.checked)} />Hidden</label>
          <span className="col-span-3 md:col-span-1 meta text-mute">{c.count} proj.</span>
          <div className="col-span-12 md:col-span-2 flex gap-1 justify-end">
            <button className="a-btn !px-2" onClick={() => setPicker(i)} title="Custom cover">{c.cover_media_id ? "Cover ✓" : "Cover"}</button>
            <button className="a-btn a-btn-p" onClick={() => save(c)}>Save</button>
            <button className="a-btn !px-2" onClick={() => del(c)} aria-label="Delete"><Trash2 size={13} /></button>
          </div>
          <input className="a-input col-span-12" placeholder="Short description shown on the category page" value={c.description || ""} onChange={(e) => upd(i, "description", e.target.value)} />
        </div>
      ))}
      {picker !== null && <MediaPicker kinds={["image", "svg", "gif"]} onPick={(ms) => upd(picker, "cover_media_id", ms[0]?.id)} onClose={() => setPicker(null)} />}
    </div>
  );
}

function Services() {
  const [list, setList] = useState([]);
  useEffect(() => { api.get("/admin/services").then((r) => setList(r.data || [])); }, []);
  const save = async () => { await api.put("/admin/services", list); toast("Services saved"); };
  const upd = (i, k, v) => setList(list.map((s, j) => (j === i ? { ...s, [k]: v } : s)));
  return (
    <div className="space-y-3" data-testid="settings-services">
      {list.map((s, i) => (
        <div key={s.id || i} className="border border-line p-3 grid sm:grid-cols-2 gap-3">
          <Field label="Title"><Input value={s.title} onChange={(v) => upd(i, "title", v)} /></Field>
          <Field label="Price (optional, hidden if empty)"><Input value={s.price} onChange={(v) => upd(i, "price", v)} /></Field>
          <Field label="Description" className="sm:col-span-2"><Area rows={2} value={s.description} onChange={(v) => upd(i, "description", v)} /></Field>
          <Field label="Deliverables"><Tags value={s.deliverables} onChange={(v) => upd(i, "deliverables", v)} /></Field>
          <Field label="Related category slugs"><Tags value={s.category_slugs} onChange={(v) => upd(i, "category_slugs", v)} placeholder="logo-design, posters" /></Field>
          <div className="flex gap-3 items-center sm:col-span-2">
            <label className="text-sm flex gap-1.5"><input type="checkbox" checked={!!s.hidden} onChange={(e) => upd(i, "hidden", e.target.checked)} />Hidden</label>
            <button className="a-btn" onClick={() => { const n = [...list]; if (i > 0) { [n[i - 1], n[i]] = [n[i], n[i - 1]]; setList(n); } }}><ArrowUp size={13} /></button>
            <button className="a-btn ml-auto" onClick={() => setList(list.filter((_, j) => j !== i))}><Trash2 size={13} /> Remove</button>
          </div>
        </div>
      ))}
      <div className="flex gap-2"><button className="a-btn" onClick={() => setList([...list, { title: "", description: "", deliverables: [], price: "", category_slugs: [], hidden: false }])}>+ Add service</button><button className="a-btn a-btn-p" onClick={save} data-testid="save-services">Save services</button></div>
    </div>
  );
}

function MediaSetting({ label, id, onChange, kinds, media }) {
  const [open, setOpen] = useState(false);
  return (
    <Field label={label}>
      <div className="flex items-center gap-3">{id && <Thumb m={media[id] || { id, kind: "image" }} className="w-14 h-14 border border-line !object-contain" />}
        <button type="button" className="a-btn" onClick={() => setOpen(true)} data-testid={`pick-${label.toLowerCase().replace(/\s/g, "-")}`}>{id ? "Change" : "Choose"}</button>{id && <button type="button" className="a-btn" onClick={() => onChange(null)}>Remove</button>}</div>
      {open && <MediaPicker kinds={kinds} onPick={(ms) => onChange(ms[0]?.id || null, ms[0])} onClose={() => setOpen(false)} />}
    </Field>
  );
}

function Security() {
  const [f, setF] = useState({ current: "", new: "" });
  const change = async () => { try { await api.post("/admin/password", f); toast("Password updated"); setF({ current: "", new: "" }); } catch (e) { toast.error(errMsg(e)); } };
  return (
    <div className="grid md:grid-cols-2 gap-8">
      <div className="space-y-3"><h3 className="font-display text-xl">Change password</h3>
        <Field label="Current password"><input type="password" className="a-input" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} /></Field>
        <Field label="New password (10+ characters)"><input type="password" className="a-input" value={f.new} onChange={(e) => setF({ ...f, new: e.target.value })} /></Field>
        <button className="a-btn a-btn-p" onClick={change} data-testid="change-password-btn">Update password</button></div>
      <div className="space-y-3"><h3 className="font-display text-xl">Backup</h3><p className="text-sm text-mute">Download every project, category, setting, enquiry and media record as JSON. Media files stay safely in persistent storage.</p>
        <a className="a-btn" href={`${BASE}/api/admin/export`} data-testid="export-backup">Download backup</a></div>
      <MigrationFiles />
    </div>
  );
}

function MigrationFiles() {
  const [files, setFiles] = useState([]);
  useEffect(() => { api.get("/admin/migration/files").then((r) => setFiles(Array.isArray(r.data) ? r.data : [])).catch(() => {}); }, []);
  if (!files.length) return null;
  return (
    <div className="space-y-3 md:col-span-2" data-testid="migration-files"><h3 className="font-display text-xl">Hostinger package</h3>
      <p className="text-sm text-mute">Everything needed to host this site yourself. The PRIVATE file contains your data and login, so keep it out of GitHub and public folders.</p>
      <ul className="divide-y divide-line border border-line">{files.map((f) => (
        <li key={f.name} className="flex items-center justify-between gap-3 px-4 py-3 text-sm"><span className="break-all">{f.name}</span>
          <span className="flex items-center gap-3 shrink-0"><span className="text-mute">{fmtBytes(f.size)}</span><a className="a-btn !py-1" href={`${BASE}/api/admin/migration/files/${f.name}`} data-testid={`download-${f.name}`}>Download</a></span></li>))}</ul>
    </div>
  );
}

export default function Settings() {
  const { reload } = useSite();
  const [tab, setTab] = useState("Profile");
  const [s, setS] = useState(null);
  const [media, setMedia] = useState({});
  const [projects, setProjects] = useState([]);
  useEffect(() => {
    api.get("/admin/settings").then((r) => setS(r.data));
    api.get("/settings").then((r) => setMedia(r.data?.media || {}));
    api.get("/admin/projects").then((r) => setProjects(r.data?.projects || []));
  }, []);
  if (!s) return <div className="skeleton h-64" />;
  const set = (path, v) => setS((x) => { const n = JSON.parse(JSON.stringify(x)); const ks = path.split("."); let o = n; ks.slice(0, -1).forEach((k) => { o[k] = o[k] || {}; o = o[k]; }); o[ks[ks.length - 1]] = v; return n; });
  const get = (path) => path.split(".").reduce((o, k) => o?.[k], s);
  const I = (path, label, props = {}) => <Field label={label}><Input value={get(path)} onChange={(v) => set(path, v)} {...props} /></Field>;
  const M = (key, label, kinds) => <MediaSetting label={label} id={s[key]} media={media} kinds={kinds} onChange={(id, m) => { set(key, id); if (m) setMedia((x) => ({ ...x, [m.id]: m })); }} />;
  const save = async () => { try { await api.put("/admin/settings", s); toast("Settings saved"); reload(); } catch (e) { toast.error(errMsg(e)); } };
  const rec = s.recruiter?.project_ids || [];
  return (
    <div data-testid="admin-settings">
      <PageTitle title="Settings">{!["Categories", "Services", "Security"].includes(tab) && <button className="a-btn a-btn-p" onClick={save} data-testid="save-settings">Save settings</button>}</PageTitle>
      <div className="flex gap-1 overflow-x-auto no-scrollbar border-b border-line mb-6">{TABS.map((t) => <button key={t} onClick={() => setTab(t)} className={`px-3 py-2 text-sm whitespace-nowrap border-b-2 ${tab === t ? "border-signal" : "border-transparent text-mute"}`} data-testid={`settings-tab-${t.toLowerCase().replace(/[^a-z]/g, "")}`}>{t}</button>)}</div>
      {tab === "Profile" && <div className="grid sm:grid-cols-2 gap-4">
        {I("full_name", "Full name")}{I("title", "Professional title")}{I("specialisation", "Specialisation")}{I("location", "Location")}{I("experience", "Experience")}{I("company", "Current company")}{I("designation", "Designation")}{I("education_summary", "Education")}
        {I("phone", "Phone")}{I("whatsapp", "WhatsApp")}{I("email", "Email")}{I("socials.linkedin", "LinkedIn URL")}{I("socials.instagram", "Instagram URL")}{I("socials.behance", "Behance URL")}
        <Field label="Availability"><label className="flex gap-2 text-sm items-center"><input type="checkbox" checked={!!s.availability?.enabled} onChange={(e) => set("availability.enabled", e.target.checked)} data-testid="availability-toggle" />Show availability indicator</label></Field>
        {I("availability.label", "Availability text")}
        {M("resume_media_id", "Resume PDF", ["pdf"])}{M("portrait_media_id", "Profile photograph", ["image"])}
      </div>}
      {tab === "Homepage" && <div className="grid sm:grid-cols-2 gap-4">{I("home.first", "First line (name)")}{I("home.last", "Second line (surname)")}{I("home.tagline", "Tagline")}{I("home.roles", "Roles line")}{I("home.location_line", "Location line")}
        <Field label="Name weight (300–700)"><input type="range" min={300} max={700} step={10} value={s.home?.weight || 600} onChange={(e) => set("home.weight", Number(e.target.value))} className="w-full accent-[#FF4D00]" /><span className="meta">{s.home?.weight || 600}</span></Field></div>}
      {tab === "About" && <div className="space-y-5">
        {I("about.headline", "Headline")}
        <Field label="Introduction (one paragraph per block, separated by a blank line)"><Area rows={7} value={(s.about?.intro || []).join("\n\n")} onChange={(v) => set("about.intro", v.split(/\n{2,}/).map((x) => x.trim()).filter(Boolean))} /></Field>
        <Field label="Creative approach"><Area rows={3} value={s.about?.approach} onChange={(v) => set("about.approach", v)} /></Field>
        <div><p className="a-label">Work experience / career timeline</p><ListEditor items={s.experience_list} onChange={(v) => set("experience_list", v)} fields={[["role", "Role"], ["company", "Company"], ["period", "Period"], ["text", "Notes"]]} addLabel="Add role" /></div>
        <div><p className="a-label">Education</p><ListEditor items={s.education} onChange={(v) => set("education", v)} fields={[["degree", "Degree"], ["school", "Institution"], ["year", "Year"]]} addLabel="Add education" /></div>
        <Field label="Clients (real clients only)"><Tags value={s.clients} onChange={(v) => set("clients", v)} /></Field>
        <Field label="Software expertise"><Tags value={s.software} onChange={(v) => set("software", v)} /></Field>
        <Field label="Core competencies"><Tags value={s.competencies} onChange={(v) => set("competencies", v)} /></Field>
      </div>}
      {tab === "Recruiter" && <div className="space-y-4">
        <Field label="Professional overview"><Area rows={3} value={s.recruiter?.overview} onChange={(v) => set("recruiter.overview", v)} /></Field>
        <p className="a-label">Curated projects ({rec.length}/10) — in selection order</p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-1">{projects.filter((p) => p.status === "published").map((p) => { const on = rec.includes(p.id); return <label key={p.id} className={`flex gap-2 text-sm p-2 border ${on ? "border-signal" : "border-line"}`}><input type="checkbox" checked={on} disabled={!on && rec.length >= 10} onChange={() => set("recruiter.project_ids", on ? rec.filter((x) => x !== p.id) : [...rec, p.id])} />{on && <span className="meta text-signal">{rec.indexOf(p.id) + 1}</span>}{p.title}</label>; })}</div>
      </div>}
      {tab === "Categories" && <Categories />}
      {tab === "Services" && <Services />}
      {tab === "Brand & SEO" && <div className="grid sm:grid-cols-2 gap-4">
        {M("logo_media_id", "Logo / monogram (replaces NP mark)", ["svg", "image"])}{M("favicon_media_id", "Favicon", ["svg", "image"])}
        {I("accent", "Accent colour", { type: "color" })}{I("footer.note", "Footer note")}
        {I("seo.title", "SEO title")}<Field label="SEO meta description"><Area rows={3} value={s.seo?.description} onChange={(v) => set("seo.description", v)} /></Field>
        <div className="sm:col-span-2"><p className="a-label">Navigation</p><ListEditor items={s.nav} onChange={(v) => set("nav", v)} fields={[["label", "Label"], ["path", "/path"]]} addLabel="Add link" /></div>
      </div>}
      {tab === "Notifications" && <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Email alerts"><label className="flex gap-2 text-sm items-center"><input type="checkbox" checked={!!s.notify?.enabled} onChange={(e) => set("notify.enabled", e.target.checked)} />Email me when a new enquiry arrives</label></Field>
        {I("notify.email", "Send alerts to")}<p className="text-sm text-mute sm:col-span-2">Enquiries are always saved to the inbox first, even if email delivery is unavailable.</p>
      </div>}
      {tab === "Security" && <Security />}
    </div>
  );
}

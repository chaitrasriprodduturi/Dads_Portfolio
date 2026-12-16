import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Mail, Trash2 } from "lucide-react";
import { api, waHref } from "../lib/api";
import { PageTitle } from "./AdminApp";

export default function Enquiries() {
  const [list, setList] = useState([]);
  const [sel, setSel] = useState(null);
  const load = () => api.get("/admin/enquiries").then((r) => setList(r.data || [])).catch(() => {});
  useEffect(() => { load(); }, []);
  const open = (e) => { setSel(e); if (!e.read) api.patch(`/admin/enquiries/${e.id}`, { read: true }).then(load); };
  const toggle = async (e) => { await api.patch(`/admin/enquiries/${e.id}`, { read: !e.read }); setSel({ ...e, read: !e.read }); load(); };
  const del = async (e) => { if (!window.confirm("Delete this enquiry permanently?")) return; await api.delete(`/admin/enquiries/${e.id}`); setSel(null); load(); toast("Enquiry deleted"); };
  return (
    <div data-testid="admin-enquiries">
      <PageTitle title="Enquiries"><span className="meta text-mute self-center">{list.filter((e) => !e.read).length} unread</span></PageTitle>
      <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-6">
        <ul className="border-t border-line">
          {!list.length && <p className="text-mute py-10 text-center">No enquiries yet. Submissions from the contact page appear here.</p>}
          {list.map((e) => (
            <li key={e.id}><button onClick={() => open(e)} className={`w-full text-left py-3 px-3 border-b border-line flex gap-3 ${sel?.id === e.id ? "bg-surface" : "hover:bg-surface"}`} data-testid={`enquiry-${e.id}`}>
              <span className={`mt-1.5 w-2 h-2 shrink-0 ${e.read ? "bg-transparent" : "bg-signal"}`} />
              <span className="min-w-0 flex-1"><span className="flex justify-between gap-2"><span className={`truncate ${e.read ? "" : "font-semibold"}`}>{e.name}</span><span className="meta text-mute shrink-0">{new Date(e.created_at).toLocaleDateString()}</span></span>
                <span className="block text-sm text-mute truncate">{e.enquiry_type} — {e.description}</span></span>
            </button></li>
          ))}
        </ul>
        {sel && (
          <article className="border border-line p-6" data-testid="enquiry-detail">
            <div className="flex justify-between gap-4"><div><h2 className="font-display text-2xl">{sel.name}</h2><a href={`mailto:${sel.email}`} className="text-signal">{sel.email}</a></div>
              <div className="flex gap-2"><button className="a-btn" onClick={() => toggle(sel)} data-testid="enquiry-toggle-read">Mark {sel.read ? "unread" : "read"}</button><button className="a-btn" onClick={() => del(sel)} aria-label="Delete"><Trash2 size={14} /></button></div></div>
            <dl className="grid grid-cols-2 gap-4 mt-6 text-sm">{[["Type", sel.enquiry_type], ["Company", sel.company], ["Project", sel.project_type], ["Budget", sel.budget], ["Timeline", sel.timeline], ["Received", new Date(sel.created_at).toLocaleString()], ["Email alert", sel.emailed ? "Sent" : "Not sent"]].map(([k, v]) => <div key={k}><dt className="a-label">{k}</dt><dd>{v || "—"}</dd></div>)}</dl>
            <p className="mt-6 whitespace-pre-wrap leading-relaxed border-t border-line pt-5">{sel.description}</p>
            <div className="flex gap-2 mt-6"><a className="a-btn a-btn-p" href={`mailto:${sel.email}?subject=${encodeURIComponent("Re: your enquiry")}`}><Mail size={14} /> Reply by email</a></div>
            <span className="hidden">{waHref("")}</span>
          </article>
        )}
      </div>
    </div>
  );
}

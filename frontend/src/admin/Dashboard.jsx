import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { Thumb } from "../components/media/Img";
import { fmtBytes } from "./ui";
import { PageTitle } from "./AdminApp";

export default function Dashboard() {
  const [d, setD] = useState(null);
  useEffect(() => { api.get("/admin/overview").then((r) => setD(r.data)).catch(() => {}); }, []);
  if (!d) return <div className="skeleton h-64" />;
  const stats = [["Total projects", d.projects], ["Published", d.published], ["Drafts", d.drafts], ["Categories", d.categories], ["Page views", d.page_views], ["Project views", d.project_views], ["Resume downloads", d.resume_downloads], ["Enquiries", `${d.enquiries}${d.unread ? ` · ${d.unread} new` : ""}`], ["Media storage", fmtBytes(d.storage_bytes)], ["Media files", d.media_count]];
  return (
    <div data-testid="admin-dashboard">
      <PageTitle title="Overview"><Link to="/admin/projects?upload=1" className="a-btn a-btn-p" data-testid="dash-bulk-upload">Bulk upload</Link><Link to="/admin/projects/new" className="a-btn">New project</Link></PageTitle>
      <div className="grid grid-cols-2 md:grid-cols-5 border-t border-l border-line">
        {stats.map(([k, v]) => <div key={k} className="border-r border-b border-line p-5"><p className="a-label">{k}</p><p className="font-display text-3xl tracking-tight mt-2 tnum" data-testid={`stat-${k.toLowerCase().replace(/\s/g, "-")}`}>{v}</p></div>)}
      </div>
      <div className="grid md:grid-cols-2 gap-8 mt-10">
        <section>
          <h2 className="a-label mb-3">Most viewed projects</h2>
          {d.top_projects.length ? d.top_projects.map((p) => <Link key={p.id} to={`/admin/projects/${p.id}`} className="flex justify-between py-2.5 border-b border-line hover:text-signal"><span>{p.title}</span><span className="meta tnum">{p.views}</span></Link>) : <p className="text-sm text-mute">Views appear once visitors open projects.</p>}
        </section>
        <section>
          <h2 className="a-label mb-3">Recent uploads</h2>
          <div className="grid grid-cols-4 gap-2">{d.recent_uploads.map((m) => <Link key={m.id} to="/admin/media" title={m.filename}><Thumb m={m} className="w-full aspect-square" /></Link>)}</div>
        </section>
      </div>
    </div>
  );
}

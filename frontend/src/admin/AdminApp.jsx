import { useEffect, useState } from "react";
import { Link, NavLink, Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { ExternalLink, FolderOpen, Inbox, LayoutGrid, LogOut, Settings as Cog, Gauge } from "lucide-react";
import { api, errMsg } from "../lib/api";
import { Monogram } from "../components/site/Monogram";
import Dashboard from "./Dashboard";
import Projects from "./Projects";
import Editor from "./Editor";
import MediaLibrary from "./MediaLibrary";
import Enquiries from "./Enquiries";
import Settings from "./Settings";

function Login({ onDone }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { document.title = "Admin — Nithish Prodduturi"; }, []);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr("");
    try { await api.post("/auth/login", { email, password }); onDone(); } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  };
  return (
    <div className="min-h-screen grid md:grid-cols-2" data-testid="admin-login-page">
      <div className="hidden md:flex bg-ink text-paper p-12 flex-col justify-between">
        <Monogram size={44} />
        <p className="font-display font-semibold tracking-[-0.045em] leading-[.9] text-7xl">Studio<br />control<span className="text-signal">.</span></p>
        <p className="meta opacity-60">Private — authorised access only</p>
      </div>
      <form onSubmit={submit} className="flex flex-col justify-center p-8 sm:p-16 max-w-lg w-full mx-auto">
        <Monogram size={36} className="md:hidden mb-10" />
        <h1 className="font-display text-4xl tracking-tight">Sign in</h1>
        <p className="text-mute mt-2">Manage projects, media, enquiries and site settings.</p>
        <label className="mt-10 block"><span className="a-label">Email</span><input className="field" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" data-testid="admin-email-input" /></label>
        <label className="mt-6 block"><span className="a-label">Password</span><input className="field" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" data-testid="admin-password-input" /></label>
        {err && <p className="text-[#d33] text-sm mt-4" role="alert" data-testid="admin-login-error">{err}</p>}
        <button disabled={busy} className="btn btn-solid mt-8 justify-center" data-testid="admin-login-submit">{busy ? "Signing in…" : "Sign in"}</button>
        <Link to="/" className="meta text-mute mt-8 ulink w-fit">← Back to site</Link>
      </form>
    </div>
  );
}

const NAV = [["", "Overview", Gauge], ["projects", "Projects", LayoutGrid], ["media", "Media", FolderOpen], ["enquiries", "Enquiries", Inbox], ["settings", "Settings", Cog]];

function Shell({ children, onLogout }) {
  const nav = useNavigate();
  const logout = async () => { await api.post("/auth/logout").catch(() => {}); onLogout(); nav("/admin/login", { replace: true }); };
  return (
    <div className="min-h-screen md:grid md:grid-cols-[220px_1fr]" data-testid="admin-shell">
      <aside className="md:sticky md:top-0 md:h-screen border-b md:border-b-0 md:border-r border-line p-4 md:p-5 flex md:flex-col gap-1 overflow-x-auto bg-paper z-10">
        <Link to="/admin" className="hidden md:flex items-center gap-2 mb-8"><Monogram size={30} /><span className="meta">Studio</span></Link>
        {NAV.map(([p, l, I]) => (
          <NavLink key={p} end={p === ""} to={`/admin${p ? `/${p}` : ""}`} className={({ isActive }) => `flex items-center gap-2.5 px-3 py-2 text-sm whitespace-nowrap ${isActive ? "bg-ink text-paper" : "hover:bg-surface"}`} data-testid={`admin-nav-${l.toLowerCase()}`}>
            <I size={15} />{l}
          </NavLink>
        ))}
        <div className="md:mt-auto flex md:flex-col gap-1">
          <a href="/" target="_blank" rel="noreferrer" className="flex items-center gap-2.5 px-3 py-2 text-sm hover:bg-surface whitespace-nowrap"><ExternalLink size={15} />View site</a>
          <button onClick={logout} className="flex items-center gap-2.5 px-3 py-2 text-sm hover:bg-surface whitespace-nowrap" data-testid="admin-logout"><LogOut size={15} />Sign out</button>
        </div>
      </aside>
      <main className="p-4 sm:p-8 min-w-0">{children}</main>
    </div>
  );
}

export default function AdminApp() {
  const [auth, setAuth] = useState(null);
  const check = () => api.get("/auth/me").then((r) => setAuth(!!r.data?.admin)).catch(() => setAuth(false));
  useEffect(() => { check(); document.title = "Admin — Nithish Prodduturi"; }, []);
  if (auth === null) return <div className="h-screen grid place-items-center meta text-mute">Loading</div>;
  return (
    <Routes>
      <Route path="login" element={auth ? <Navigate to="/admin" replace /> : <Login onDone={check} />} />
      <Route path="*" element={!auth ? <Navigate to="/admin/login" replace /> : (
        <Shell onLogout={() => setAuth(false)}>
          <Routes>
            <Route index element={<Dashboard />} />
            <Route path="projects" element={<Projects />} />
            <Route path="projects/:id" element={<Editor />} />
            <Route path="media" element={<MediaLibrary />} />
            <Route path="enquiries" element={<Enquiries />} />
            <Route path="settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Routes>
        </Shell>
      )} />
    </Routes>
  );
}

export function PageTitle({ title, children }) {
  return <div className="flex flex-wrap items-end justify-between gap-4 mb-8"><h1 className="font-display font-semibold text-4xl tracking-[-0.03em]">{title}<span className="text-signal">.</span></h1><div className="flex flex-wrap gap-2">{children}</div></div>;
}

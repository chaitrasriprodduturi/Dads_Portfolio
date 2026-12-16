import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { motion, useMotionValue, useSpring, AnimatePresence } from "framer-motion";
import { ArrowLeft, ArrowRight, Lock, Search, X } from "lucide-react";
import { mediaUrl, ratioOf } from "../../lib/api";
import { isFinePointer, useKey, useScrollRestore, useSwipe } from "../../lib/hooks";
import { useTransition } from "../site/Transition";
import { Img } from "../media/Img";
import { HoverVideo } from "../media/VideoPlayer";
import { Empty } from "../site/Bits";

export function FloatingPreview({ srcs, active }) {
  const x = useMotionValue(0), y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 120, damping: 20, mass: 0.6 }), sy = useSpring(y, { stiffness: 120, damping: 20, mass: 0.6 });
  const [k, setK] = useState(0);
  useEffect(() => { const f = (e) => { x.set(e.clientX); y.set(e.clientY); }; window.addEventListener("pointermove", f, { passive: true }); return () => window.removeEventListener("pointermove", f); }, [x, y]);
  useEffect(() => { setK(0); if (!active || srcs.length < 2) return undefined; const id = setInterval(() => setK((v) => (v + 1) % srcs.length), 900); return () => clearInterval(id); }, [active, srcs.length]);
  if (!isFinePointer()) return null;
  return createPortal(
    <motion.div className="fixed top-0 left-0 z-[60] pointer-events-none" style={{ x: sx, y: sy }}>
      <motion.div className="-translate-x-1/2 -translate-y-1/2 w-[300px] h-[380px] overflow-hidden bg-surface" animate={{ opacity: active && srcs.length ? 1 : 0, scale: active && srcs.length ? 1 : 0.85, rotate: active ? -2 : 0 }} transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}>
        <AnimatePresence initial={false}>
          {srcs[k] && <motion.img key={srcs[k]} src={srcs[k]} alt="" className="absolute inset-0 w-full h-full object-cover" initial={{ opacity: 0, scale: 1.08 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.5 }} />}
        </AnimatePresence>
      </motion.div>
    </motion.div>,
    document.body,
  );
}

function Card({ p, m, i, cat }) {
  const { expand } = useTransition();
  const ref = useRef(null);
  return (
    <motion.a layout href={`/project/${p.slug}`} onClick={(e) => { e.preventDefault(); expand(`/project/${p.slug}`, ref.current); }}
      initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: Math.min(i, 8) * 0.04, ease: [0.16, 1, 0.3, 1] }}
      className="group block break-inside-avoid mb-8 sm:mb-10" data-testid={`project-card-${p.slug}`} data-cursor="View">
      <div className="overflow-hidden">
        {p.locked && !m ? <div className="aspect-[4/5] bg-surface grid place-items-center"><Lock /></div> : m?.kind === "video" ? (
          <div className="relative"><HoverVideo m={m} /><span className="absolute top-3 left-3 meta !text-[10px] bg-ink text-paper px-2 py-1 flex items-center gap-1.5 pointer-events-none"><span className="w-1.5 h-1.5 rounded-full bg-signal" />Motion</span></div>
        ) :
          <div className="transition-transform duration-[1.1s] ease-cine group-hover:scale-[1.03]"><Img m={m} imgRef={ref} variant="thumb" sizes="(max-width:640px) 100vw, 33vw" /></div>}
      </div>
      <div className="grid grid-cols-[auto_1fr_auto] items-baseline gap-x-3 mt-3">
        <span className="meta text-mute tnum">{String(i + 1).padStart(2, "0")}</span>
        <h3 className="p-title transition-colors duration-500 group-hover:text-signal">{p.title}{p.locked && <Lock size={13} className="inline ml-2 -mt-1" />}</h3>
        <span className="meta text-mute shrink-0">{p.year}</span>
        {cat && <span className="meta text-mute col-start-2 mt-0.5">{cat}</span>}
      </div>
    </motion.a>
  );
}

function useCols() {
  const get = () => (window.innerWidth >= 1024 ? 3 : window.innerWidth >= 640 ? 2 : 1);
  const [n, setN] = useState(get);
  useEffect(() => { const f = () => setN(get()); window.addEventListener("resize", f); return () => window.removeEventListener("resize", f); }, []);
  return n;
}

function Masonry({ list, media, catName }) {
  const n = useCols();
  const cols = Array.from({ length: n }, () => []);
  const h = Array(n).fill(0);
  list.forEach((p, i) => {
    const m = media[p.cover_media_id];
    const r = m?.width && m?.height ? Math.min(2.2, Math.max(0.42, m.width / m.height)) : 0.8;
    const k = h.indexOf(Math.min(...h));
    cols[k].push([p, i]); h[k] += 1 / r + 0.18;
  });
  return (
    <div className="flex gap-6 lg:gap-10 items-start" data-testid="grid-view">
      {cols.map((c, k) => <div key={k} className="flex-1 min-w-0">{c.map(([p, i]) => <Card key={p.id} p={p} m={media[p.cover_media_id]} i={i} cat={catName(p)} />)}</div>)}
    </div>
  );
}

function IndexView({ list, media, catName }) {
  const [hover, setHover] = useState(null);
  const nav = useNavigate();
  return (
    <div onMouseLeave={() => setHover(null)} data-testid="index-view">
      <div className="hidden md:grid grid-cols-12 gap-4 meta text-mute pb-3 border-b border-line"><span className="col-span-1">No.</span><span className="col-span-4">Project</span><span className="col-span-3">Category</span><span className="col-span-2">Client</span><span className="col-span-1">Type</span><span className="col-span-1 text-right">Year</span></div>
      {list.map((p, i) => (
        <button key={p.id} onClick={() => nav(`/project/${p.slug}`)} onMouseEnter={() => setHover(p)} className="w-full text-left grid grid-cols-12 gap-x-4 gap-y-1 py-5 border-b border-line group hover:text-signal transition-colors" data-testid={`index-row-${p.slug}`} data-cursor="Open">
          <span className="col-span-2 md:col-span-1 meta text-mute tnum">{String(i + 1).padStart(3, "0")}</span>
          <span className="col-span-10 md:col-span-4 font-display text-xl md:text-2xl tracking-tight transition-transform duration-500 group-hover:translate-x-2">{p.title}</span>
          <span className="col-span-6 md:col-span-3 text-mute text-sm md:text-base col-start-3 md:col-start-auto">{catName(p)}</span>
          <span className="hidden md:block md:col-span-2 text-mute">{p.client || "—"}</span>
          <span className="hidden md:block md:col-span-1 meta text-mute">{p.project_type || p.template}</span>
          <span className="col-span-4 md:col-span-1 meta text-mute md:text-right text-right">{p.year || "—"}</span>
          <span className="md:hidden col-span-10 col-start-3 mt-2">{media[p.cover_media_id] && <img src={mediaUrl(media[p.cover_media_id], "thumb")} alt="" loading="lazy" className="h-24 w-auto" />}</span>
        </button>
      ))}
      <FloatingPreview srcs={hover && media[hover.cover_media_id] ? [mediaUrl(media[hover.cover_media_id], "thumb")] : []} active={!!hover} />
    </div>
  );
}

export function Immersive({ list, media, start, onClose, catName }) {
  const [i, setI] = useState(start);
  const nav = useNavigate();
  const n = list.length;
  const go = (d) => setI((v) => (v + d + n) % n);
  useKey((e) => { if (e.key === "Escape") onClose(i); if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); if (e.key === "Enter") nav(`/project/${list[i].slug}`); }, [i, n]);
  useEffect(() => { document.body.style.overflow = "hidden"; return () => { document.body.style.overflow = ""; }; }, []);
  const swipe = useSwipe(() => go(1), () => go(-1));
  const p = list[i];
  const m = media[p?.cover_media_id];
  if (!p) return null;
  return createPortal(
    <motion.div className="fixed inset-0 z-[70] bg-[#0c0c0c] text-[#F5F4F0] flex flex-col" initial={{ clipPath: "inset(100% 0 0 0)" }} animate={{ clipPath: "inset(0% 0 0 0)" }} transition={{ duration: 0.7, ease: [0.76, 0, 0.24, 1] }} data-lenis-prevent data-testid="immersive-view">
      <div className="flex justify-between items-center px-5 sm:px-8 py-5 meta">
        <span className="tnum">{String(i + 1).padStart(2, "0")} — {String(n).padStart(2, "0")}</span>
        <button onClick={() => onClose(i)} className="flex items-center gap-2 hover:text-signal" data-testid="immersive-close">Exit <X size={16} /></button>
      </div>
      <div className="relative flex-1 min-h-0 px-5 sm:px-8 touch-pan-y" {...swipe}>
        <AnimatePresence initial={false}>
          <motion.div key={p.id} className="absolute inset-0 px-5 sm:px-8 flex items-center justify-center" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}>
            {m && <img src={mediaUrl(m, m.kind === "svg" ? "original" : "preview")} alt={p.title} className="max-h-full max-w-full object-contain" draggable={false} />}
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="grid grid-cols-12 gap-4 items-end px-5 sm:px-8 py-6">
        <div className="col-span-12 md:col-span-7">
          <p className="meta text-[#a3a3a3]">{catName(p)} {p.year && `· ${p.year}`} {p.client && `· ${p.client}`}</p>
          <h2 className="font-display font-semibold tracking-[-0.04em] leading-none mt-2" style={{ fontSize: "clamp(2rem, 5vw, 4.5rem)" }}>{p.title}<span className="text-signal">.</span></h2>
        </div>
        <div className="col-span-12 md:col-span-5 flex md:justify-end gap-2">
          <button onClick={() => go(-1)} className="w-12 h-12 border border-white/25 grid place-items-center hover:border-signal hover:text-signal" aria-label="Previous project" data-testid="immersive-prev"><ArrowLeft size={18} /></button>
          <button onClick={() => go(1)} className="w-12 h-12 border border-white/25 grid place-items-center hover:border-signal hover:text-signal" aria-label="Next project" data-testid="immersive-next"><ArrowRight size={18} /></button>
          <Link to={`/project/${p.slug}`} className="btn !border-white/25 hover:!bg-signal hover:!border-signal" data-testid="immersive-open">Open project ↗</Link>
        </div>
      </div>
    </motion.div>,
    document.body,
  );
}

const MODES = [["grid", "Grid"], ["index", "Index"], ["immersive", "Immersive"]];

export const GROUPS = [
  ["branding", "Branding", ["logo-design", "brand-identity", "typography", "event-branding", "environmental-branding"]],
  ["advertising", "Advertising", ["advertising-campaigns", "social-media-designs", "posters"]],
  ["motion", "Motion & Video", ["motion-graphics", "video-editing"]],
  ["dooh", "DOOH & 3D", ["dooh-advertising", "3d-anamorphic-advertising", "outdoor-advertising"]],
  ["print", "Print & Packaging", ["print-design", "packaging-design", "brochures-catalogues", "calendars", "invitations", "corporate-presentations"]],
  ["digital", "Digital & Illustration", ["ui-digital-design", "illustrations", "photo-manipulation", "creative-experiments"]],
];

// Spread categories so visually similar work doesn't sit side by side in the default order.
function interleave(list) {
  const buckets = new Map();
  list.forEach((p) => { const k = p.category_ids?.[0] || "_"; if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(p); });
  const qs = [...buckets.values()].sort((a, b) => b.length - a.length);
  const out = [];
  while (out.length < list.length) qs.forEach((q) => { if (q.length) out.push(q.shift()); });
  return out;
}

export function Browser({ projects, media, categories, lockCategory, loading }) {
  const [sp, setSp] = useSearchParams();
  const nav = useNavigate();
  const [mode, setModeS] = useState(() => localStorage.getItem("np-view") || "grid");
  const [immersive, setImmersive] = useState(null);
  const q = sp.get("q") || "", g = sp.get("g") || "", cat = lockCategory || sp.get("cat") || "", sub = sp.get("sub") || "", client = sp.get("client") || "", year = sp.get("year") || "", sw = sp.get("sw") || "", sort = sp.get("sort") || "custom";
  const set = (k, v, extra) => { const n = new URLSearchParams(sp); v ? n.set(k, v) : n.delete(k); if (extra) Object.keys(extra).forEach((x) => n.delete(x)); setSp(n, { replace: true }); };
  const setMode = (m) => { if (m === "immersive") { setImmersive(0); return; } setModeS(m); localStorage.setItem("np-view", m); };
  const catById = useMemo(() => Object.fromEntries(categories.map((c) => [c.id, c])), [categories]);
  const catName = (p) => (p.category_ids || []).map((id) => catById[id]?.name).filter(Boolean).join(", ");
  const groupCats = (key) => { const slugs = GROUPS.find((x) => x[0] === key)?.[2] || []; return categories.filter((c) => slugs.includes(c.slug)); };
  const inGroup = (p, key) => { const ids = groupCats(key).map((c) => c.id); return (p.category_ids || []).some((id) => ids.includes(id)); };
  const scoped = cat ? projects.filter((p) => (p.category_ids || []).includes(cat)) : g ? projects.filter((p) => inGroup(p, g)) : projects;
  const uniq = (f) => [...new Set(scoped.flatMap(f).filter(Boolean))].sort();
  const clients = uniq((p) => [p.client]), years = uniq((p) => [p.year]).reverse(), softwares = uniq((p) => p.software || []), subs = uniq((p) => [p.subcategory]);
  const list = useMemo(() => {
    const t = q.toLowerCase();
    let l = scoped.filter((p) => (!t || [p.title, p.client, p.description, catName(p), (p.software || []).join(" ")].join(" ").toLowerCase().includes(t))
      && (!client || p.client === client) && (!year || p.year === year) && (!sw || (p.software || []).includes(sw)) && (!sub || p.subcategory === sub));
    const ts = (p) => p.published_at || p.created_at || "";
    if (sort === "newest") l = [...l].sort((a, b) => (b.year || "").localeCompare(a.year || "") || ts(b).localeCompare(ts(a)));
    if (sort === "oldest") l = [...l].sort((a, b) => (a.year || "9999").localeCompare(b.year || "9999") || ts(a).localeCompare(ts(b)));
    if (sort === "az") l = [...l].sort((a, b) => a.title.localeCompare(b.title));
    if (sort === "custom" && l.every((p) => !p.sort_order)) l = interleave(l);
    return l;
  }, [scoped, q, client, year, sw, sub, sort]); // eslint-disable-line react-hooks/exhaustive-deps
  useScrollRestore(window.location.pathname + window.location.search, !loading);
  useEffect(() => { sessionStorage.setItem("np-last-work", window.location.pathname + window.location.search); }, [sp]);
  useKey((e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || immersive !== null) return;
    const k = e.key.toLowerCase();
    if (k === "g") setMode("grid");
    if (k === "i") setMode("index");
    if (k === "m") setMode("immersive");
    if (k === "/") { e.preventDefault(); document.querySelector('[data-testid="search-input"]')?.focus(); }
  }, [list, immersive]);
  const subCats = g ? groupCats(g) : [];
  const Sel = ({ k, v, opts, label }) => opts.length > 0 && (
    <select value={v} onChange={(e) => set(k, e.target.value)} className="field !py-1.5 !text-[14px] !w-auto max-w-[180px] cursor-pointer" aria-label={label} data-testid={`filter-${k}`}>
      <option value="">{label}</option>{opts.map((o) => <option key={o.value ?? o} value={o.value ?? o}>{o.label ?? o}</option>)}
    </select>
  );

  return (
    <section className="mx" data-testid="project-browser">
      {!lockCategory && (
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-4 -mx-[var(--mx)] px-[var(--mx)]" role="tablist" aria-label="Filter by discipline" data-testid="category-chips">
          {[["", "All Work"], ...GROUPS.filter(([k]) => projects.some((p) => inGroup(p, k)))].map(([k, label]) => {
            const on = g === k;
            const n = k ? projects.filter((p) => inGroup(p, k)).length : projects.length;
            return (
              <button key={k || "all"} role="tab" aria-selected={on} onClick={() => set("g", k, { cat: 1 })} className={`relative shrink-0 px-4 py-2 text-[14px] font-medium border transition-colors duration-300 ${on ? "text-paper border-ink" : "border-line hover:border-ink"}`} data-testid={`chip-${k || "all"}`}>
                {on && <motion.span layoutId="chip-bg" className="absolute inset-0 bg-ink" transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }} />}
                <span className="relative">{label}<sup className="ml-1 text-[10px] opacity-70">{n}</sup></span>
              </button>
            );
          })}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-3 border-y border-line">
        <div className="flex gap-5 text-[14px] font-medium" role="tablist" aria-label="View mode">
          {MODES.map(([k, l]) => <button key={k} role="tab" aria-selected={mode === k} onClick={() => setMode(k)} className={`relative pb-0.5 transition-colors ${mode === k ? "text-ink" : "text-mute hover:text-ink"}`} data-testid={`view-mode-${k}`}>{l}{mode === k && <motion.span layoutId="mode-line" className="absolute left-0 right-0 -bottom-0.5 h-[2px] bg-signal" />}</button>)}
          <span className="text-mute hidden sm:inline" data-testid="result-count">{loading ? "" : `${list.length} project${list.length === 1 ? "" : "s"}`}</span>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <label className="relative flex items-center"><Search size={14} className="absolute left-0 text-mute" /><input value={q} onChange={(e) => set("q", e.target.value)} placeholder="Search" aria-label="Search projects" className="field !py-1.5 !pl-5 !text-[14px] w-32 sm:w-40" data-testid="search-input" /></label>
          {!lockCategory && subCats.length > 1 && Sel({ k: "cat", v: cat, label: "All categories", opts: subCats.map((c) => ({ value: c.id, label: c.name })) })}
          {Sel({ k: "client", v: client, label: "Client", opts: clients })}
          {Sel({ k: "year", v: year, label: "Year", opts: years })}
          {Sel({ k: "sw", v: sw, label: "Software", opts: softwares })}
          <select value={sort} onChange={(e) => set("sort", e.target.value === "custom" ? "" : e.target.value)} className="field !py-1.5 !text-[14px] !w-auto" aria-label="Sort" data-testid="sort-select">
            <option value="custom">Curated</option><option value="newest">Newest</option><option value="oldest">Oldest</option><option value="az">A–Z</option>
          </select>
        </div>
      </div>
      <div className="h-6 md:h-8" />
      {loading ? (
        <div className="columns-1 sm:columns-2 lg:columns-3 gap-8">{[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="skeleton mb-8" style={{ aspectRatio: i % 2 ? "4/5" : "1" }} />)}</div>
      ) : !list.length ? (
        <Empty title="No matching work" text="Try a different search or clear the filters."><button className="btn btn-ghost mt-6" onClick={() => setSp(new URLSearchParams(), { replace: true })} data-testid="clear-filters">Clear filters</button></Empty>
      ) : mode === "index" ? (
        <IndexView list={list} media={media} catName={catName} />
      ) : (
        <Masonry list={list} media={media} catName={catName} />
      )}
      {immersive !== null && list.length > 0 && <Immersive list={list} media={media} start={immersive} catName={catName} onClose={() => setImmersive(null)} />}
    </section>
  );
}

export { ratioOf };

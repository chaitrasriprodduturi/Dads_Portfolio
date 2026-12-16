import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { motion, useScroll, useSpring } from "framer-motion";
import { ArrowLeft, ArrowUpRight, Link2, Lock, Share2 } from "lucide-react";
import { api, errMsg, mediaUrl, useSite } from "../lib/api";
import { useCopy, useTitle } from "../lib/hooks";
import { Empty, Reveal, SiteFooter } from "../components/site/Bits";
import { Blocks } from "../components/media/Blocks";
import { Img, resLabel } from "../components/media/Img";
import { CaseStudy } from "../components/project/CaseStudy";

const SECTIONS = [["brief", "Creative brief"], ["direction", "Creative direction"], ["challenge", "Challenge"], ["research", "Research"], ["concept", "Concept development"], ["process", "Design process"], ["workflow", "Creative workflow"], ["solution", "Design solution"], ["execution", "Final execution"], ["application", "Real-world application"], ["results", "Results"], ["credits", "Credits"]];

function Locked({ p, onUnlock }) {
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const submit = async (e) => {
    e.preventDefault();
    try { const r = await api.post(`/projects/${p.slug}/unlock`, { password: pw }); sessionStorage.setItem(`pt:${p.slug}`, r.data.token); onUnlock(); } catch (x) { setErr(errMsg(x)); }
  };
  return (
    <div className="mx pt-40 pb-24 min-h-[80vh] grid place-items-center" data-testid="locked-project">
      <form onSubmit={submit} className="w-full max-w-md">
        <Lock className="text-signal mb-6" />
        <h1 className="h-sec">{p.title}</h1>
        <p className="text-mute mt-3">This project is private. Enter the password shared with you.</p>
        <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} className="field mt-8" placeholder="Password" data-testid="project-password-input" />
        {err && <p className="text-[#d33] text-sm mt-2">{err}</p>}
        <button className="btn btn-solid mt-6" data-testid="project-unlock-btn">Unlock project</button>
      </form>
    </div>
  );
}

function Adjacent({ label, p, media, align }) {
  if (!p) return <div />;
  return (
    <Link to={`/project/${p.slug}`} className={`group block py-10 ${align === "right" ? "md:text-right" : ""}`} data-testid={`${label.toLowerCase()}-project`} data-cursor={label}>
      <span className="meta text-mute">{label} project</span>
      <span className="block font-display font-medium tracking-[-0.035em] leading-none mt-3 transition-colors duration-500 group-hover:text-signal" style={{ fontSize: "clamp(1.75rem, 4vw, 3.5rem)" }}>{p.title}</span>
      {media[p.cover_media_id] && <img src={mediaUrl(media[p.cover_media_id], "thumb")} alt="" loading="lazy" className={`h-20 w-auto mt-5 opacity-80 group-hover:opacity-100 transition-opacity ${align === "right" ? "md:ml-auto" : ""}`} />}
    </Link>
  );
}

export default function Project() {
  const { slug } = useParams();
  const nav = useNavigate();
  const { categories } = useSite();
  const [data, setData] = useState(null);
  const [err, setErr] = useState(false);
  const [tick, setTick] = useState(0);
  const [, copy] = useCopy();
  const { scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 120, damping: 30 });
  useEffect(() => {
    setData(null); setErr(false);
    api.get(`/projects/${slug}`, { headers: { "X-Project-Token": sessionStorage.getItem(`pt:${slug}`) || "" } })
      .then((r) => { setData(r.data); if (!r.data?.project?.locked) api.post("/track", { type: "project", project_id: r.data.project.id }).catch(() => {}); })
      .catch(() => setErr(true));
  }, [slug, tick]);
  const p = data?.project;
  useTitle(p?.title || (err ? "Not found" : "Project"), p?.seo_description || p?.description);
  useEffect(() => {
    if (!p || p.locked) return undefined;
    const s = document.createElement("script");
    s.type = "application/ld+json";
    s.text = JSON.stringify({ "@context": "https://schema.org", "@type": "CreativeWork", name: p.title, creator: { "@type": "Person", name: "Nithish Prodduturi" }, dateCreated: p.year || undefined, about: p.description || undefined, url: window.location.href });
    document.head.appendChild(s);
    return () => s.remove();
  }, [p]);

  if (err) return <div className="pt-40"><Empty title="Project not found" text="It may have been moved or unpublished."><Link to="/work" className="btn btn-ghost mt-6">Back to all work</Link></Empty></div>;
  if (!data) return <div className="mx pt-40"><div className="skeleton h-[60vh]" /></div>;
  if (p.locked) return <Locked p={p} onUnlock={() => setTick((t) => t + 1)} />;

  const media = data.media || {};
  const cats = (p.category_ids || []).map((id) => categories.find((c) => c.id === id)).filter(Boolean);
  const dark = ["cinema", "screens"].includes(p.template);
  const full = p.template === "fullscreen";
  const cover = media[p.cover_media_id];
  const deliv = Array.isArray(p.deliverables) ? p.deliverables.join(", ") : p.deliverables;
  const cs = p.case || null;
  const catLabel = cs?.category || cats.map((c) => c.name).join(", ");
  const meta = [["Category", catLabel], ["Brand", p.client], ["Deliverable", deliv], ["Year", p.year], ["Role", p.role], ["Software", (p.software || []).join(", ")], ["Screen format", p.template === "screens" && cover?.width ? resLabel(cover) : ""]].filter(([, v]) => v);
  const sections = SECTIONS.filter(([k]) => p[k]);
  const share = async () => { if (navigator.share) { try { await navigator.share({ title: p.title, url: window.location.href }); } catch { /* cancelled */ } } else copy(window.location.href, "Project link copied"); };
  const back = () => nav(sessionStorage.getItem("np-last-work") || "/work");
  const hasHeroBlock = (p.blocks || []).some((b) => !b.hidden);

  return (
    <article className={dark ? "dark bg-[#0a0a0a] text-[#F5F4F0]" : ""} style={dark ? { "--bg": "#0a0a0a", "--fg": "#F5F4F0", "--muted": "#a3a3a3", "--line": "#262626", "--surface": "#151515" } : undefined} data-testid="project-page">
      <motion.div className="fixed top-0 left-0 right-0 h-[2px] bg-signal origin-left z-[55]" style={{ scaleX: progress }} />
      <header className="mx pt-28 md:pt-36">
        <div className="flex justify-between items-center meta">
          <button onClick={back} className="flex items-center gap-2 hover:text-signal" data-testid="back-to-gallery"><ArrowLeft size={14} /> Back to Work</button>
          <div className="flex gap-4">
            <button onClick={() => copy(window.location.href, "Project link copied")} className="flex items-center gap-2 hover:text-signal" data-testid="copy-project-link"><Link2 size={14} /> <span className="hidden sm:inline">Copy link</span></button>
            <button onClick={share} className="flex items-center gap-2 hover:text-signal" data-testid="share-project"><Share2 size={14} /> <span className="hidden sm:inline">Share</span></button>
          </div>
        </div>
        {p.status !== "published" && <p className="meta mt-6 text-signal">Preview — this project is a draft</p>}
        <h1 className="h-display mt-10 md:mt-14 max-w-[20ch]" style={{ fontSize: "clamp(2.25rem, 5.4vw, 5.5rem)", lineHeight: 0.98 }} data-testid="project-title">
          <span className="mask"><span className="ch" style={{ animationDelay: ".05s" }}>{p.title}<span className="text-signal">.</span></span></span>
        </h1>
        <div className="grid grid-cols-12 gap-x-6 gap-y-8 mt-10 md:mt-12 pb-10 md:pb-12 border-b border-line">
          {p.description && <p className="col-span-12 lg:col-span-6 text-[18px] md:text-[21px] leading-[1.55] tracking-[-0.005em] fade-up" style={{ animationDelay: ".3s" }} data-testid="project-overview">{p.description}</p>}
          <dl className={`col-span-12 ${p.description ? "lg:col-span-5 lg:col-start-8" : ""} grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-5 fade-up content-start`} style={{ animationDelay: ".4s" }} data-testid="project-meta">
            {meta.map(([k, v]) => <div key={k} className={k === "Category" ? "col-span-2 sm:col-span-3" : ""}><dt className="text-[12.5px] font-semibold text-mute">{k}</dt><dd className="mt-1 text-[15px]">{k === "Category" && !cs?.category ? cats.map((c, i) => <span key={c.id}>{i > 0 && ", "}<Link to={`/work/${c.slug}`} className="ulink">{c.name}</Link></span>) : v}</dd></div>)}
          </dl>
        </div>
      </header>

      {!hasHeroBlock && media[p.cover_media_id] && <div className="mx mt-10 md:mt-12"><Img m={media[p.cover_media_id]} fit="contain" /></div>}

      <section className={full ? "mt-10 md:mt-12 [&_.space-y-16>*]:!mt-2 md:[&_.space-y-16>*]:!mt-3" : "mx mt-10 md:mt-12"} data-testid="project-artwork"><Blocks blocks={p.blocks} media={media} /></section>

      <CaseStudy cs={cs} />

      {sections.length > 0 && (
        <section className="mx mt-16 md:mt-24">
          {sections.map(([k, l], i) => (
            <Reveal key={k} className="grid grid-cols-12 gap-6 py-10 border-b border-line">
              <h2 className="col-span-12 md:col-span-4 meta"><span className="text-signal mr-3">{String(i + 1).padStart(2, "0")}</span>{l}</h2>
              <p className="col-span-12 md:col-span-7 md:col-start-6 text-[17px] leading-relaxed whitespace-pre-line">{p[k]}</p>
            </Reveal>
          ))}
        </section>
      )}

      <nav className="mx grid md:grid-cols-2 border-t border-line" aria-label="More projects">
        <Adjacent label="Previous" p={data.prev} media={media} />
        <Adjacent label="Next" p={data.next} media={media} align="right" />
      </nav>
      <div className="mx border-t border-line py-6 flex justify-center"><button onClick={back} className="btn btn-ghost" data-testid="back-to-work-bottom"><ArrowLeft size={15} /> Back to Work</button></div>
      {data.related?.length > 0 && (
        <section className="mx mt-10">
          <p className="meta text-mute mb-6">Related work</p>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-6">
            {data.related.map((r) => <Link key={r.id} to={`/project/${r.slug}`} className="group" data-testid={`related-${r.slug}`} data-cursor="View"><Img m={media[r.cover_media_id]} variant="thumb" ratio={1} /><span className="flex justify-between mt-3 font-display">{r.title}<ArrowUpRight size={16} className="transition-transform group-hover:rotate-45" /></span></Link>)}
          </div>
        </section>
      )}
      <SiteFooter />
    </article>
  );
}

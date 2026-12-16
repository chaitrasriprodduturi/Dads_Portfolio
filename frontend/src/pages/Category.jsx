import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, X } from "lucide-react";
import { mediaUrl, ratioOf, useProjects, useSite } from "../lib/api";
import { useTitle } from "../lib/hooks";
import { Empty, PageHead, Reveal, SiteFooter } from "../components/site/Bits";
import { Browser } from "../components/work/Browser";
import { Img, resLabel } from "../components/media/Img";
import { Lightbox } from "../components/media/Lightbox";
import { HoverVideo } from "../components/media/VideoPlayer";
import { Reader } from "../components/media/Reader";

const STYLE_LABEL = { logos: "Interactive logo gallery", posters: "Virtual exhibition", social: "Campaign grid", publications: "Digital publication library", cinema: "Screening room", motion: "Motion library", screens: "Screen showcase", case: "Case studies", gallery: "Artwork gallery" };

function Caption({ p, dark }) {
  return (
    <div className="flex items-baseline justify-between gap-3 mt-3">
      <Link to={`/project/${p.slug}`} className={`font-display text-lg tracking-tight ulink ${dark ? "text-[#F5F4F0]" : ""}`}>{p.title}</Link>
      <span className={`meta ${dark ? "text-[#a3a3a3]" : "text-mute"}`}>{p.year}</span>
    </div>
  );
}

function Exhibit({ items, media, style }) {
  const [open, setOpen] = useState(null);
  const [bg, setBg] = useState("light");
  const [mono, setMono] = useState(false);
  const logos = style === "logos", social = style === "social";
  const ms = items.map((p) => media[p.cover_media_id]).filter(Boolean);
  return (
    <div className="mx">
      {logos && (
        <div className="flex gap-2 meta mb-6">
          {["light", "dark"].map((b) => <button key={b} onClick={() => setBg(b)} className={`px-3 py-2 border ${bg === b ? "border-signal text-signal" : "border-line"}`} data-testid={`logo-bg-${b}`}>{b} background</button>)}
          <button onClick={() => setMono(!mono)} className={`px-3 py-2 border ${mono ? "border-signal text-signal" : "border-line"}`} data-testid="logo-mono-toggle">{mono ? "Monochrome" : "Original colour"}</button>
        </div>
      )}
      <div className={logos || social ? "grid grid-cols-2 lg:grid-cols-3 gap-4 lg:gap-8" : "columns-1 sm:columns-2 lg:columns-3 gap-6 lg:gap-10"}>
        {items.map((p, i) => (
          <Reveal key={p.id} delay={(i % 3) * 0.06} className="break-inside-avoid mb-8">
            <button onClick={() => setOpen(ms.indexOf(media[p.cover_media_id]))} className={`block w-full group ${logos ? `${bg === "dark" ? "bg-[#101010]" : "bg-[#ECE9E2]"} p-8 lg:p-14` : ""}`} data-cursor="View" data-testid={`exhibit-${p.slug}`}>
              <div className="overflow-hidden"><div className="transition-transform duration-[1.1s] ease-cine group-hover:scale-[1.04]">
                <Img m={media[p.cover_media_id]} fit={logos || social ? "contain" : "cover"} ratio={logos || social ? 1 : undefined} variant="thumb" className={`${logos ? "!bg-transparent" : ""} transition-[filter] duration-500 ${mono ? "grayscale contrast-125" : ""}`} />
              </div></div>
            </button>
            <Caption p={p} />
          </Reveal>
        ))}
      </div>
      {open !== null && open >= 0 && <Lightbox items={ms.map((m) => ({ src: mediaUrl(m, m.kind === "svg" ? "original" : "preview"), hd: m.size < 25e6 ? mediaUrl(m, "original") : mediaUrl(m, "preview"), caption: m.title }))} index={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function Library({ items, media }) {
  const [open, setOpen] = useState(null);
  return (
    <div className="mx grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-6 gap-y-12">
      {items.map((p) => {
        const m = media[p.cover_media_id];
        return (
          <div key={p.id}>
            <button onClick={() => m?.kind === "pdf" ? setOpen(p) : null} className="block w-full group [perspective:1200px]" data-cursor="Open" data-testid={`publication-${p.slug}`}>
              <div className="transition-transform duration-700 ease-cine group-hover:[transform:rotateY(-14deg)] origin-left shadow-[8px_8px_0_rgba(0,0,0,.08)]"><Img m={m} variant="thumb" fit="cover" ratio={m?.pdf ? m.width / m.height : undefined} /></div>
            </button>
            <Caption p={p} />
            {m?.pdf && <p className="meta text-mute mt-1">{m.pdf.page_count} pages · {m.pdf.orientation}</p>}
          </div>
        );
      })}
      {open && createPortal(
        <div className="fixed inset-0 z-[70] bg-[#0c0c0c] flex flex-col fade-up" style={{ animationDuration: ".5s" }} data-lenis-prevent data-testid="publication-modal">
          <div className="flex justify-between items-center px-5 py-4 text-[#F5F4F0]"><span className="font-display text-xl">{open.title}</span>
            <div className="flex items-center gap-5"><Link to={`/project/${open.slug}`} className="meta hover:text-signal">Project page ↗</Link><button onClick={() => setOpen(null)} aria-label="Close publication" data-testid="publication-close"><X /></button></div></div>
          <div className="flex-1 min-h-0"><Reader media={media[open.cover_media_id]} title={open.title} /></div>
        </div>, document.body)}
    </div>
  );
}

function Screens({ items, media, dark }) {
  return (
    <div className={`mx grid gap-x-8 gap-y-14 ${dark ? "" : "md:grid-cols-2"}`}>
      {items.map((p) => {
        const m = media[p.cover_media_id];
        const tall = m && ratioOf(m) < 0.7;
        return (
          <Reveal key={p.id} className={tall ? "max-w-sm" : ""}>
            <Link to={`/project/${p.slug}`} className="block group" data-cursor={m?.kind === "video" ? "Play" : "View"} data-testid={`screen-${p.slug}`}>
              <div className={dark ? "bg-black p-2 sm:p-6" : "p-2 sm:p-3 bg-[#0d0d0d]"}>
                {m?.kind === "video" ? <HoverVideo m={m} /> : <Img m={m} fit="contain" className="!bg-[#0d0d0d]" />}
              </div>
            </Link>
            <Caption p={p} dark={dark} />
            {m && <p className={`meta mt-1 ${dark ? "text-[#a3a3a3]" : "text-mute"}`}>{resLabel(m)}</p>}
          </Reveal>
        );
      })}
    </div>
  );
}

export default function Category() {
  const { slug } = useParams();
  const nav = useNavigate();
  const { categories } = useSite();
  const { projects, media, loading } = useProjects();
  useEffect(() => { sessionStorage.setItem("np-last-work", window.location.pathname + window.location.search); }, [slug]);
  const c = categories.find((x) => x.slug === slug);
  const idx = categories.findIndex((x) => x.slug === slug);
  useTitle(c?.name || "Work", c?.description);
  const items = c ? projects.filter((p) => (p.category_ids || []).includes(c.id)) : [];
  if (!loading && categories.length && !c) {
    return <div className="pt-40"><Empty title="Category not found" text="This discipline has no published work yet."><Link to="/work" className="btn btn-ghost mt-6">Back to all work</Link></Empty></div>;
  }
  const style = c?.presentation || "gallery";
  const dark = style === "cinema";
  return (
    <div className={dark ? "bg-[#0a0a0a] text-[#F5F4F0] min-h-screen" : ""} data-testid="category-page">
      <PageHead index={String(idx + 1).padStart(2, "0")} label={STYLE_LABEL[style] || "Gallery"} title={`${(c?.name || " ").replace(/&/g, "&amp;")}<span style="color:var(--accent)">.</span>`} sub={c?.description}>
        <div className="flex items-center gap-6 mt-8">
          <button onClick={() => (window.history.length > 2 ? nav(-1) : nav("/work"))} className="meta flex items-center gap-2 hover:text-signal" data-testid="back-to-work"><ArrowLeft size={14} /> All work</button>
          <span className="meta text-mute">{items.length} project{items.length === 1 ? "" : "s"}</span>
        </div>
      </PageHead>
      <div className="pb-10">
        {loading ? <div className="mx skeleton h-96" /> :
          ["logos", "posters", "social"].includes(style) ? <Exhibit items={items} media={media} style={style} /> :
          style === "publications" ? <Library items={items} media={media} /> :
          ["screens", "cinema", "motion"].includes(style) ? <Screens items={items} media={media} dark={dark} /> :
          <Browser projects={projects} media={media} categories={categories} lockCategory={c?.id} loading={loading} />}
      </div>
      <SiteFooter />
    </div>
  );
}

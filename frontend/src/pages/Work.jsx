import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { mediaUrl, useProjects, useSite } from "../lib/api";
import { useTitle } from "../lib/hooks";
import { PageHead, SiteFooter } from "../components/site/Bits";
import { Browser, FloatingPreview } from "../components/work/Browser";

const WORDS = ["Brand Identity", "Posters", "Social Campaigns", "Packaging", "Print", "DOOH", "3D Anamorphic", "Motion Graphics", "Video Editing", "Public Spaces"];

export function Marquee() {
  const row = [...WORDS, ...WORDS];
  return (
    <div className="overflow-hidden border-y border-line py-4 my-10" aria-hidden>
      <div className="marquee">
        {row.map((w, i) => <span key={i} className="font-serif italic text-3xl md:text-4xl px-8 whitespace-nowrap flex items-center gap-8">{w}<span className="w-2 h-2 bg-signal inline-block" /></span>)}
      </div>
    </div>
  );
}

function Directory({ categories, media }) {
  const [hover, setHover] = useState(null);
  const srcs = hover ? (hover.previews || []).map((id) => media[id] && mediaUrl(media[id], "thumb")).filter(Boolean) : [];
  if (!categories.length) return null;
  return (
    <section className="mx pb-24" onMouseLeave={() => setHover(null)} data-testid="category-directory">
      <div className="flex justify-between meta text-mute pb-3"><span>Index of disciplines</span><span>{categories.length} categories</span></div>
      {categories.map((c, i) => (
        <Link key={c.id} to={`/work/${c.slug}`} onMouseEnter={() => setHover(c)} className="group block border-t border-line last:border-b py-5 md:py-6" data-testid={`category-row-${c.slug}`} data-cursor="Explore">
          <div className="grid grid-cols-12 items-baseline gap-4">
            <span className="col-span-2 md:col-span-1 meta text-mute tnum">{String(i + 1).padStart(2, "0")}</span>
            <span className="col-span-10 md:col-span-9 font-display font-medium tracking-[-0.035em] leading-[.95] transition-[transform,color] duration-700 ease-cine group-hover:translate-x-4 group-hover:text-signal" style={{ fontSize: "clamp(1.9rem, 5.2vw, 4.75rem)" }}>
              {c.name}<sup className="meta text-mute ml-2 align-top text-[12px]">({c.count})</sup>
            </span>
            <span className="hidden md:flex col-span-2 justify-end"><ArrowUpRight className="transition-transform duration-500 group-hover:rotate-45" /></span>
          </div>
          <div className="md:hidden flex gap-2 mt-3 pl-[16.66%] overflow-hidden">
            {(c.previews || []).slice(0, 3).map((id) => media[id] && <img key={id} src={mediaUrl(media[id], "thumb")} alt="" loading="lazy" className="h-16 w-16 object-cover" />)}
          </div>
        </Link>
      ))}
      <FloatingPreview srcs={srcs} active={!!hover} />
    </section>
  );
}

export default function Work() {
  const { categories } = useSite();
  const { projects, media, loading } = useProjects();
  useTitle("The Work", "Explore branding, posters, social campaigns, packaging, print, DOOH, 3D anamorphic, motion and video work by Nithish Prodduturi.");
  return (
    <div data-testid="work-page">
      <PageHead index="02" label="Work" title={'THE WORK<span style="color:var(--accent)">.</span>'} sub="Different mediums. One creative perspective.">
        <p className="meta text-mute mt-8">{projects.length} projects · {categories.length} disciplines</p>
      </PageHead>
      <Marquee />
      <Directory categories={categories} media={media} />
      <Browser projects={projects} media={media} categories={categories} loading={loading} />
      <SiteFooter />
    </div>
  );
}

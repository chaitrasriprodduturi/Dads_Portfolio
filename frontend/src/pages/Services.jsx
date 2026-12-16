import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Plus } from "lucide-react";
import { api, mediaUrl, useProjects, useSite } from "../lib/api";
import { useTitle } from "../lib/hooks";
import { PageHead, SiteFooter } from "../components/site/Bits";

export default function Services() {
  const { categories } = useSite();
  const { projects, media } = useProjects();
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(0);
  useTitle("Services", "Brand identity, logo design, advertising campaigns, social media, motion graphics, video editing, DOOH and 3D anamorphic advertising.");
  useEffect(() => { api.get("/services").then((r) => setItems(Array.isArray(r.data) ? r.data : [])).catch(() => {}); }, []);
  return (
    <div data-testid="services-page">
      <PageHead index="03" label="Services" title={'What I make<span style="color:var(--accent)">.</span>'} sub="From a single mark to a screen the size of a building." />
      <section className="mx pb-10">
        {items.map((s, i) => {
          const rel = categories.filter((c) => (s.category_slugs || []).includes(c.slug));
          const relIds = rel.map((c) => c.id);
          const work = projects.filter((p) => !p.locked && (p.category_ids || []).some((id) => relIds.includes(id))).slice(0, 4);
          const isOpen = open === i;
          return (
            <div key={s.id} className="border-t border-line last:border-b">
              <button onClick={() => setOpen(isOpen ? -1 : i)} className="w-full grid grid-cols-12 gap-4 items-baseline py-6 md:py-7 text-left group" aria-expanded={isOpen} data-testid={`service-${i}`}>
                <span className="col-span-2 md:col-span-1 meta text-mute tnum">{String(i + 1).padStart(2, "0")}</span>
                <span className={`col-span-9 md:col-span-10 font-display font-medium tracking-[-0.035em] leading-[.95] transition-colors duration-500 ${isOpen ? "text-signal" : "group-hover:text-signal"}`} style={{ fontSize: "clamp(1.75rem, 4.6vw, 4.25rem)" }}>{s.title}</span>
                <Plus className={`col-span-1 justify-self-end transition-transform duration-500 ${isOpen ? "rotate-45" : ""}`} />
              </button>
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }} className="overflow-hidden">
                    <div className="grid grid-cols-12 gap-6 pb-10">
                      <p className="col-span-12 md:col-span-5 md:col-start-2 text-lg leading-relaxed">{s.description}</p>
                      <div className="col-span-12 md:col-span-3">
                        <p className="meta text-mute mb-3">Deliverables</p>
                        <ul className="space-y-1.5">{(s.deliverables || []).map((d) => <li key={d} className="flex gap-2"><span className="text-signal">—</span>{d}</li>)}</ul>
                        {s.price && <p className="meta mt-5">From {s.price}</p>}
                      </div>
                      <div className="col-span-12 md:col-span-3 flex flex-col gap-3 md:items-end">
                        {rel.map((c) => <Link key={c.id} to={`/work/${c.slug}`} className="meta ulink">See {c.name} ↗</Link>)}
                        <Link to={`/contact?service=${encodeURIComponent(s.title)}`} className="btn btn-solid mt-2" data-testid={`service-enquire-${i}`}>Enquire ↗</Link>
                      </div>
                      {work.length > 0 && (
                        <div className="col-span-12 md:col-start-2 md:col-span-11 grid grid-cols-2 sm:grid-cols-4 gap-4 mt-4">
                          {work.map((p) => (
                            <Link key={p.id} to={`/project/${p.slug}`} className="group" data-testid={`service-project-${p.slug}`}>
                              <div className="aspect-[4/3] bg-surface overflow-hidden">{media[p.cover_media_id] && <img src={mediaUrl(media[p.cover_media_id], "thumb")} alt={p.title} loading="lazy" className="w-full h-full object-contain transition-transform duration-700 ease-cine group-hover:scale-[1.04]" />}</div>
                              <p className="text-[14px] font-medium mt-2 group-hover:text-signal transition-colors">{p.title}</p>
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </section>
      <SiteFooter />
    </div>
  );
}

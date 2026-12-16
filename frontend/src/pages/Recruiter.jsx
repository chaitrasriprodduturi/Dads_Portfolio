import { Link } from "react-router-dom";
import { useProjects, useSite, telHref } from "../lib/api";
import { useTitle } from "../lib/hooks";
import { Availability, CopyEmail, SiteFooter } from "../components/site/Bits";
import { Img } from "../components/media/Img";
import { Actions } from "./About";

export default function Recruiter() {
  const { site, categories } = useSite();
  const { projects, media } = useProjects();
  useTitle("Recruiter view", site.recruiter?.overview);
  const ids = site.recruiter?.project_ids || [];
  const curated = ids.length ? ids.map((id) => projects.find((p) => p.id === id)).filter(Boolean) : projects.filter((p) => p.recruiter);
  const list = (curated.length ? curated : projects).filter((p) => !p.locked).slice(0, 10);
  const catName = (p) => categories.find((c) => (p.category_ids || []).includes(c.id))?.name;
  const facts = [["Role", site.title], ["Experience", site.experience], ["Currently", `${site.designation} at ${site.company}`], ["Education", site.education_summary], ["Location", site.location]];
  return (
    <div data-testid="recruiter-page">
      <header className="mx pt-32 md:pt-40 pb-12 grid grid-cols-12 gap-6">
        <div className="col-span-12 md:col-span-8">
          <p className="meta text-mute">(05) For recruiters & hiring managers — a 60-second overview</p>
          <h1 className="font-display font-semibold tracking-[-0.045em] leading-[.92] mt-6" style={{ fontSize: "clamp(2.75rem, 7vw, 6.5rem)" }}>{site.full_name}<span className="text-signal">.</span></h1>
          <p className="text-xl md:text-2xl leading-snug mt-6 max-w-3xl">{site.recruiter?.overview}</p>
        </div>
        <div className="col-span-12 md:col-span-4 flex flex-col md:items-end justify-end gap-3">
          <Availability />
          <CopyEmail className="text-lg" />
          <a href={telHref(site.phone)} className="ulink">{site.phone}</a>
        </div>
      </header>
      <section className="mx"><div className="pb-12 border-b border-line"><Actions site={site} /></div></section>
      <section className="mx grid grid-cols-2 md:grid-cols-5 gap-6 py-10 border-b border-line">
        {facts.filter(([, v]) => v).map(([k, v]) => <div key={k}><p className="meta text-mute">{k}</p><p className="mt-2 text-lg leading-snug">{v}</p></div>)}
      </section>
      <section className="mx grid grid-cols-12 gap-6 py-12 border-b border-line">
        <div className="col-span-12 md:col-span-6">
          <p className="meta text-mute mb-4">Core competencies</p>
          <ul className="grid grid-cols-2 gap-y-2 gap-x-4">{(site.competencies || []).map((c) => <li key={c} className="flex gap-2"><span className="text-signal">■</span>{c}</li>)}</ul>
        </div>
        <div className="col-span-12 md:col-span-3">
          <p className="meta text-mute mb-4">Software</p>
          <ul className="space-y-2">{(site.software || []).map((s) => <li key={s}>{s}</li>)}</ul>
        </div>
        <div className="col-span-12 md:col-span-3">
          <p className="meta text-mute mb-4">Experience</p>
          <ul className="space-y-3">{(site.experience_list || []).map((e, i) => <li key={i}><span className="block">{e.role}, {e.company}</span><span className="meta text-mute">{e.period}</span></li>)}</ul>
        </div>
      </section>
      <section className="mx py-12">
        <div className="flex justify-between items-baseline mb-8"><h2 className="h-sec">Selected for you</h2><Link to="/work" className="meta ulink">All work ↗</Link></div>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-x-4 gap-y-8">
          {list.map((p, i) => (
            <Link key={p.id} to={`/project/${p.slug}`} className="group" data-testid={`recruiter-project-${p.slug}`} data-cursor="View">
              <Img m={media[p.cover_media_id]} variant="thumb" ratio={4 / 5} />
              <p className="meta text-mute mt-3">{String(i + 1).padStart(2, "0")} · {catName(p)}</p>
              <p className="font-display tracking-tight mt-1 group-hover:text-signal transition-colors">{p.title}</p>
            </Link>
          ))}
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}

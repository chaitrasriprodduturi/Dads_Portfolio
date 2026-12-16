import { Link } from "react-router-dom";
import { BASE, mediaUrl, telHref, useSite, waHref } from "../lib/api";
import { useTitle } from "../lib/hooks";
import { CopyEmail, Magnetic, PageHead, Reveal, SiteFooter, SocialLinks, Availability } from "../components/site/Bits";
import { Marquee } from "./Work";

export function Row({ label, children, i }) {
  return (
    <Reveal className="grid grid-cols-12 gap-6 py-10 border-t border-line">
      <h2 className="col-span-12 md:col-span-4 meta"><span className="text-signal mr-3">{String(i).padStart(2, "0")}</span>{label}</h2>
      <div className="col-span-12 md:col-span-8">{children}</div>
    </Reveal>
  );
}

export function Actions({ site, interview = true }) {
  return (
    <div className="flex flex-wrap gap-3">
      {site.resume_media_id && <Magnetic><a href={`${BASE}/api/resume`} className="btn btn-solid" data-testid="download-resume-btn">Download Resume ↓</a></Magnetic>}
      <Magnetic><Link to="/work" className="btn btn-ghost" data-testid="explore-work-btn">Explore My Work ↗</Link></Magnetic>
      <Magnetic><a href={`mailto:${site.email}`} className="btn btn-ghost" data-testid="email-me-btn">Email Me</a></Magnetic>
      <Magnetic><a href={waHref(site.whatsapp, "Hi Nithish, I came across your portfolio.")} target="_blank" rel="noreferrer" className="btn btn-ghost" data-testid="whatsapp-me-btn">WhatsApp Me</a></Magnetic>
      {interview && <Magnetic><Link to="/contact?type=Interview%20invitation" className="btn btn-ghost" data-testid="interview-enquiry-btn">Interview Enquiry</Link></Magnetic>}
    </div>
  );
}

export default function About() {
  const { site } = useSite();
  const a = site.about || {};
  useTitle("About", a.intro?.[0]);
  const portrait = site.portrait_media_id && site.media?.[site.portrait_media_id];
  let i = 0;
  return (
    <div data-testid="about-page">
      <PageHead index="03" label="About" title={(a.headline || "Behind the pixels.").replace(/\.$/, '<span style="color:var(--accent)">.</span>')} />
      <section className="mx grid grid-cols-12 gap-6 pb-20">
        <div className="col-span-12 md:col-span-5">
          {portrait ? (
            <Reveal className="overflow-hidden"><img src={mediaUrl(portrait)} alt={`Portrait of ${site.full_name}`} className="w-full object-cover grayscale hover:grayscale-0 transition-[filter] duration-1000" style={{ aspectRatio: "4/5" }} /></Reveal>
          ) : (
            <Reveal className="aspect-[4/5] bg-ink text-paper p-8 flex flex-col justify-between" data-testid="portrait-placeholder">
              <span className="meta opacity-70">17.3850° N, 78.4867° E</span>
              <span className="font-display font-semibold tracking-[-0.05em] leading-[.85]" style={{ fontSize: "clamp(4rem, 12vw, 10rem)" }}>NP<span className="text-signal">.</span></span>
              <span className="meta opacity-70">Hyderabad, India</span>
            </Reveal>
          )}
        </div>
        <div className="col-span-12 md:col-span-6 md:col-start-7 flex flex-col justify-end">
          <Availability className="mb-8" />
          {(a.intro || []).map((t, k) => (
            <Reveal key={k} delay={k * 0.1}><p className={k === 0 ? "font-serif text-[clamp(1.6rem,2.8vw,2.5rem)] leading-[1.12]" : "text-lg leading-relaxed text-mute mt-8"}>{t}</p></Reveal>
          ))}
          <div className="mt-10"><Actions site={site} /></div>
        </div>
      </section>
      <Marquee />
      <section className="mx">
        {a.approach && <Row label="Creative approach" i={++i}><p className="text-xl leading-relaxed whitespace-pre-line">{a.approach}</p></Row>}
        {site.experience_list?.length > 0 && (
          <Row label="Experience" i={++i}>
            {site.experience_list.map((e, k) => (
              <div key={k} className="grid grid-cols-8 gap-4 py-4 border-b border-line last:border-0">
                <span className="col-span-8 sm:col-span-5 font-display text-2xl tracking-tight">{e.role}<span className="text-mute"> — {e.company}</span></span>
                <span className="col-span-8 sm:col-span-3 meta text-mute sm:text-right">{e.period}</span>
                {e.text && <p className="col-span-8 text-mute">{e.text}</p>}
              </div>
            ))}
          </Row>
        )}
        {site.education?.length > 0 && (
          <Row label="Education" i={++i}>{site.education.map((e, k) => <p key={k} className="font-display text-2xl tracking-tight">{e.degree}{e.school && <span className="text-mute"> — {e.school}</span>}{e.year && <span className="meta text-mute ml-3">{e.year}</span>}</p>)}</Row>
        )}
        {site.software?.length > 0 && (
          <Row label="Software expertise" i={++i}>
            <ul className="grid sm:grid-cols-2 gap-x-6">{site.software.map((s) => <li key={s} className="font-display text-2xl md:text-3xl tracking-tight py-3 border-b border-line">{s}</li>)}</ul>
          </Row>
        )}
        {site.clients?.length > 0 && <Row label="Clients" i={++i}><p className="text-2xl leading-snug">{site.clients.join(" · ")}</p></Row>}
        <Row label="Contact" i={++i}>
          <div className="flex flex-col gap-3 text-lg">
            <CopyEmail /><a href={telHref(site.phone)} className="ulink w-fit">{site.phone}</a><SocialLinks /><span className="text-mute">{site.location}</span>
          </div>
        </Row>
      </section>
      <SiteFooter />
    </div>
  );
}

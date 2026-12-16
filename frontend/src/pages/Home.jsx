import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { BASE, useSite, waHref } from "../lib/api";
import { isFinePointer, prefersReduced, useTitle } from "../lib/hooks";
import { useTransition } from "../components/site/Transition";
import { Availability, CopyEmail, LocalTime, Magnetic, SocialLinks } from "../components/site/Bits";

function Word({ text, delay, withPeriod, periodRef }) {
  return (
    <span className="mask whitespace-nowrap">
      {[...text].map((c, i) => (
        <span key={i} className="ch" style={{ animationDelay: `${delay + i * 0.035}s` }}><span data-ch className="inline-block">{c}</span></span>
      ))}
      {withPeriod && (
        <span className="ch" style={{ animationDelay: `${delay + text.length * 0.035 + 0.12}s` }}>
          <span ref={periodRef} data-period className="inline-block text-signal transition-transform duration-700 ease-cine hover:scale-125" data-testid="hero-period">.</span>
        </span>
      )}
    </span>
  );
}

export default function Home() {
  const { site } = useSite();
  const h = site.home || {};
  useTitle(null, site.seo?.description);
  const { go } = useTransition();
  const stage = useRef(null);
  const period = useRef(null);
  const base = Number(h.weight) || 600;

  useEffect(() => {
    if (!isFinePointer() || prefersReduced() || !stage.current) return undefined;
    const el = stage.current;
    const chars = [...el.querySelectorAll("[data-ch]")];
    let mx = -9999, my = -9999, rx = 0, ry = 0, tx = 0, ty = 0, raf;
    const onMove = (e) => { mx = e.clientX; my = e.clientY; tx = e.clientX / window.innerWidth - 0.5; ty = e.clientY / window.innerHeight - 0.5; };
    const tick = () => {
      rx += (tx - rx) * 0.06; ry += (ty - ry) * 0.06;
      el.style.transform = `perspective(1600px) rotateY(${(rx * 6).toFixed(3)}deg) rotateX(${(-ry * 5).toFixed(3)}deg)`;
      for (const c of chars) {
        const r = c.getBoundingClientRect();
        const dx = mx - (r.left + r.width / 2), dy = my - (r.top + r.height / 2);
        const f = Math.max(0, 1 - Math.hypot(dx, dy) / 340);
        c.style.fontVariationSettings = `'wght' ${Math.round(base - f * (base - 300))}`;
        c.style.transform = f ? `translate(${(-dx * f * 0.035).toFixed(2)}px, ${(-dy * f * 0.05).toFixed(2)}px)` : "";
      }
      const p = period.current;
      if (p) {
        const r = p.getBoundingClientRect();
        const dx = mx - (r.left + r.width / 2), dy = my - (r.top + r.height / 2);
        const f = Math.max(0, 1 - Math.hypot(dx, dy) / 220);
        p.style.translate = `${(dx * f * 0.25).toFixed(1)}px ${(dy * f * 0.25).toFixed(1)}px`;
      }
      raf = requestAnimationFrame(tick);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("pointermove", onMove); };
  }, [base]);

  const explore = (e) => {
    e.preventDefault();
    const r = period.current?.getBoundingClientRect();
    go("/work", r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null, "The Work.");
  };
  const resume = (e) => {
    if (site.resume_media_id) return;
    e.preventDefault();
    toast("Resume available on request", { description: `Write to ${site.email}` });
  };

  return (
    <section className="relative h-[100svh] min-h-[600px] mx flex flex-col pt-24 sm:pt-28 pb-5 overflow-hidden" data-testid="home-hero">
      <div className="flex justify-between items-start gap-4 fade-up" style={{ animationDelay: ".1s" }}>
        <span className="meta text-mute">(Portfolio) — {new Date().getFullYear()}<span className="hidden sm:inline"> / {site.title}</span></span>
        <Availability className="text-right" />
      </div>

      <div className="flex-1 flex flex-col justify-center min-h-0">
        <h1 ref={stage} className="h-display select-none will-change-transform hero-name" style={{ fontVariationSettings: `'wght' ${base}`, fontWeight: base, transformStyle: "preserve-3d" }} aria-label={`${h.first} ${h.last}.`} data-testid="hero-name">
          <Word text={h.first || "NITHISH"} delay={0.25} />
          <Word text={h.last || "PRODDUTURI"} delay={0.42} withPeriod periodRef={period} />
        </h1>
      </div>

      <div className="grid grid-cols-12 gap-x-6 gap-y-5 items-end pb-6">
        <p className="col-span-12 md:col-span-5 font-serif italic leading-[1.02] fade-up" style={{ fontSize: "clamp(1.9rem, 3.6vw, 3.4rem)", animationDelay: "1.05s" }} data-testid="hero-tagline">{h.tagline}</p>
        <div className="col-span-12 sm:col-span-6 md:col-span-4 fade-up" style={{ animationDelay: "1.15s" }}>
          <p className="meta">{h.roles}</p>
          <p className="text-mute text-[15px] mt-2">{h.location_line}</p>
        </div>
        <div className="col-span-12 sm:col-span-6 md:col-span-3 flex flex-wrap sm:flex-col md:items-end gap-3 fade-up" style={{ animationDelay: "1.25s" }}>
          <Magnetic><Link to="/work" onClick={explore} className="btn btn-solid" data-testid="hero-explore-btn" data-cursor="Explore">Explore My Work ↗</Link></Magnetic>
          <Magnetic><a href={`${BASE}/api/resume`} onClick={resume} className="btn btn-ghost" data-testid="hero-resume-btn">Download Resume ↓</a></Magnetic>
        </div>
      </div>

      <footer className="rule pt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-[13px] fade-up" style={{ animationDelay: "1.35s" }} data-testid="home-footer">
        <CopyEmail className="meta" />
        <SocialLinks className="meta" />
        <span className="flex gap-6 text-mute"><LocalTime /><span className="meta hidden lg:inline">© {new Date().getFullYear()} {site.full_name}</span></span>
        <a href={waHref(site.whatsapp)} className="sr-only" aria-label="WhatsApp">WhatsApp</a>
      </footer>
    </section>
  );
}

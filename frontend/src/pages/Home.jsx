import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { BASE, useSite, waHref } from "../lib/api";
import { isFinePointer, prefersReduced, useTitle } from "../lib/hooks";
import { useTransition } from "../components/site/Transition";
import { Availability, CopyEmail, LocalTime, Magnetic, SocialLinks } from "../components/site/Bits";

function Word({ text, delay, withPeriod, periodRef, pix }) {
  const cls = pix ? "inline-block" : "ch";
  return (
    <span className="mask whitespace-nowrap">
      {[...text].map((c, i) => (
        <span key={i} className={cls} style={{ animationDelay: `${delay + i * 0.035}s` }}><span data-ch className="inline-block">{c}</span></span>
      ))}
      {withPeriod && (
        <span className={cls} style={{ animationDelay: `${delay + text.length * 0.035 + 0.12}s` }}>
          <span ref={periodRef} data-period className="inline-block text-signal transition-transform duration-700 ease-cine hover:scale-125" data-testid="hero-period">.</span>
        </span>
      )}
    </span>
  );
}

/* Signature intro: the name assembles from scattered pixels into type — "from pixels to public spaces". */
function usePixelIntro(ref, enabled, onDone) {
  useEffect(() => {
    if (!enabled) return undefined;
    let raf, cancelled = false, cv;
    const finish = () => { onDone(); if (cv) { cv.style.opacity = "0"; setTimeout(() => cv?.remove(), 500); } };
    const run = async () => {
      try { await document.fonts.ready; } catch { /* ignore */ }
      const h1 = ref.current;
      if (cancelled || !h1) return;
      const box = h1.getBoundingClientRect();
      const W = box.width, H = box.height, dpr = Math.min(2, window.devicePixelRatio || 1);
      cv = document.createElement("canvas");
      cv.width = W * dpr; cv.height = H * dpr; cv.setAttribute("aria-hidden", "true");
      const host = h1.parentElement;
      host.style.position = "relative";
      const hb = host.getBoundingClientRect();
      Object.assign(cv.style, { position: "absolute", left: `${box.left - hb.left}px`, top: `${box.top - hb.top}px`, width: `${W}px`, height: `${H}px`, pointerEvents: "none", transition: "opacity .45s ease" });
      host.appendChild(cv);
      const off = document.createElement("canvas");
      off.width = cv.width; off.height = cv.height;
      const o = off.getContext("2d", { willReadFrequently: true });
      o.scale(dpr, dpr); o.textBaseline = "middle";
      h1.querySelectorAll("[data-ch],[data-period]").forEach((el) => {
        const cs = getComputedStyle(el), r = el.getBoundingClientRect();
        o.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        o.fillStyle = el.hasAttribute("data-period") ? "#ff0000" : "#000000";
        o.fillText(el.textContent, r.left - box.left, r.top - box.top + r.height / 2);
      });
      const img = o.getImageData(0, 0, off.width, off.height).data;
      const fs = parseFloat(getComputedStyle(h1).fontSize);
      const s = Math.max(4, Math.round(fs / 15));
      const blocks = [];
      for (let y = 0; y < H; y += s) for (let x = 0; x < W; x += s) {
        const i = (Math.floor((y + s / 2) * dpr) * off.width + Math.floor((x + s / 2) * dpr)) * 4;
        if (img[i + 3] > 110) blocks.push({ x, y, red: img[i] > 128, sx: x + (Math.random() - 0.5) * W * 0.6, sy: y + (Math.random() - 0.5) * H * 1.4, d: (x / W) * 0.38 + Math.random() * 0.14 });
      }
      const ctx = cv.getContext("2d");
      ctx.scale(dpr, dpr);
      const fg = getComputedStyle(h1).color;
      const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#FF4D00";
      const t0 = performance.now();
      const frame = (t) => {
        const e = (t - t0) / 1000;
        ctx.clearRect(0, 0, W, H);
        let done = true;
        for (const b of blocks) {
          const p = Math.min(1, Math.max(0, (e - 0.15 - b.d) / 0.85));
          if (p < 1) done = false;
          const k = 1 - Math.pow(1 - p, 4);
          const sz = (s - 1) * (0.35 + 0.65 * k);
          ctx.globalAlpha = Math.min(1, p * 3);
          ctx.fillStyle = b.red ? accent : fg;
          ctx.fillRect(b.sx + (b.x - b.sx) * k, b.sy + (b.y - b.sy) * k, sz, sz);
        }
        if (done) return finish();
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    };
    run();
    return () => { cancelled = true; cancelAnimationFrame(raf); cv?.remove(); };
  }, [enabled]); // eslint-disable-line react-hooks/exhaustive-deps
}

export default function Home() {
  const { site } = useSite();
  const h = site.home || {};
  useTitle(null, site.seo?.description);
  const { go } = useTransition();
  const stage = useRef(null);
  const period = useRef(null);
  const base = Number(h.weight) || 600;
  const [pix] = useState(() => !prefersReduced() && !sessionStorage.getItem("np-intro"));
  const [revealed, setRevealed] = useState(!pix);
  usePixelIntro(stage, pix, () => { setRevealed(true); sessionStorage.setItem("np-intro", "1"); });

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
        <span className="meta text-mute hidden sm:inline">(Portfolio) — {new Date().getFullYear()} / {site.title}</span>
        <Availability className="text-right" />
      </div>

      <div className="flex-1 flex flex-col justify-center min-h-0">
        <h1 ref={stage} className="relative h-display select-none will-change-transform hero-name" style={{ letterSpacing: "-0.045em", opacity: revealed || !pix ? 1 : 0.001, transition: "opacity .5s ease", fontVariationSettings: `'wght' ${base}`, fontWeight: base, transformStyle: "preserve-3d" }} aria-label={`${h.first} ${h.last}.`} data-testid="hero-name">
          <Word text={h.first || "NITHISH"} delay={0.25} pix={pix} />
          <Word text={h.last || "PRODDUTURI"} delay={0.42} withPeriod periodRef={period} pix={pix} />
        </h1>
      </div>

      <div className="grid grid-cols-12 gap-x-6 gap-y-5 items-end pb-6">
        <p className="col-span-12 lg:col-span-5 font-serif italic leading-[1.02] fade-up" style={{ fontSize: "clamp(2rem, 3.4vw, 3.25rem)", animationDelay: "1.05s" }} data-testid="hero-tagline">{h.tagline}</p>
        <div className="col-span-12 sm:col-span-6 lg:col-span-3 fade-up lg:pb-1" style={{ animationDelay: "1.15s" }}>
          <p className="text-[15px] font-semibold leading-snug">{(h.roles || "").split("·").map((r, i, a) => <span key={i}><span className="whitespace-nowrap">{r.trim()}{i < a.length - 1 && <span className="text-signal mx-1.5">·</span>}</span>{i < a.length - 1 && " "}</span>)}</p>
          <p className="text-mute text-[15px] mt-1">{h.location_line}</p>
        </div>
        <div className="col-span-12 sm:col-span-6 lg:col-span-4 flex flex-wrap sm:justify-end gap-3 fade-up" style={{ animationDelay: "1.25s" }}>
          <Magnetic><Link to="/work" onClick={explore} className="btn btn-solid" data-testid="hero-explore-btn" data-cursor="Explore">Explore My Work ↗</Link></Magnetic>
          <Magnetic><a href={`${BASE}/api/resume`} onClick={resume} className="btn btn-ghost" data-testid="hero-resume-btn">Download Résumé ↓</a></Magnetic>
        </div>
      </div>

      <footer className="rule pt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-[14px] fade-up" style={{ animationDelay: "1.35s" }} data-testid="home-footer">
        <CopyEmail className="meta" />
        <SocialLinks className="meta" />
        <span className="flex gap-6 text-mute"><LocalTime /><span className="meta hidden lg:inline">© {new Date().getFullYear()} {site.full_name}</span></span>
        <a href={waHref(site.whatsapp)} className="sr-only" aria-label="WhatsApp">WhatsApp</a>
      </footer>
    </section>
  );
}

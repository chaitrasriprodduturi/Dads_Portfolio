import { useEffect, useRef, useState } from "react";
import { motion, useMotionValue, useSpring } from "framer-motion";
import { Link } from "react-router-dom";
import { ArrowUpRight, Check, Copy } from "lucide-react";
import { isFinePointer, useCopy, useHydTime } from "../../lib/hooks";
import { useSite, waHref, telHref } from "../../lib/api";

export function Magnetic({ children, strength = 0.35, className = "" }) {
  const ref = useRef(null);
  const x = useMotionValue(0), y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 220, damping: 18 }), sy = useSpring(y, { stiffness: 220, damping: 18 });
  const move = (e) => {
    if (!isFinePointer() || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    x.set((e.clientX - r.left - r.width / 2) * strength); y.set((e.clientY - r.top - r.height / 2) * strength);
  };
  const leave = () => { x.set(0); y.set(0); };
  return <motion.span ref={ref} onPointerMove={move} onPointerLeave={leave} style={{ x: sx, y: sy, display: "inline-flex" }} className={className}>{children}</motion.span>;
}

export function Availability({ className = "" }) {
  const { site } = useSite();
  const a = site.availability || {};
  if (!a.enabled) return null;
  return (
    <span className={`meta inline-flex items-center gap-2 ${className}`} data-testid="availability-indicator">
      <span className="relative flex w-2 h-2"><span className="absolute inset-0 rounded-full bg-[#1fb45a] animate-ping opacity-60" /><span className="relative w-2 h-2 rounded-full bg-[#1fb45a]" /></span>
      {a.label}
    </span>
  );
}

export function LocalTime({ className = "" }) {
  const t = useHydTime();
  return <span className={`meta tnum ${className}`} data-testid="hyd-local-time">HYD {t} IST</span>;
}

export function CopyEmail({ className = "", label }) {
  const { site } = useSite();
  const [copied, copy] = useCopy();
  return (
    <button type="button" onClick={() => copy(site.email, "Email copied")} data-cursor="Copy" data-testid="copy-email-btn"
      className={`group inline-flex items-center gap-2 ${className}`} aria-label={`Copy email ${site.email}`}>
      <span className="relative overflow-hidden inline-block">
        <motion.span className="block" animate={{ y: copied ? "-110%" : "0%" }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}>{label || site.email}</motion.span>
        <motion.span className="absolute inset-0 block text-signal" initial={{ y: "110%" }} animate={{ y: copied ? "0%" : "110%" }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}>Copied to clipboard</motion.span>
      </span>
      {copied ? <Check size={14} className="text-signal" /> : <Copy size={13} className="opacity-50 group-hover:opacity-100 transition-opacity" />}
    </button>
  );
}

export function Reveal({ children, delay = 0, className = "", as = "div" }) {
  const C = motion[as];
  return (
    <C className={className} initial={{ opacity: 0, y: 28 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.1 }}
      transition={{ duration: 0.9, delay, ease: [0.16, 1, 0.3, 1] }}>{children}</C>
  );
}

export function SocialLinks({ className = "", withContact = true }) {
  const { site } = useSite();
  const s = site.socials || {};
  const links = [
    withContact && site.whatsapp && ["WhatsApp", waHref(site.whatsapp)],
    s.linkedin && ["LinkedIn", s.linkedin], s.instagram && ["Instagram", s.instagram], s.behance && ["Behance", s.behance],
  ].filter(Boolean);
  return (
    <span className={`flex flex-wrap gap-x-5 gap-y-2 ${className}`}>
      {links.map(([l, h]) => <a key={l} href={h} target="_blank" rel="noreferrer" className="ulink" data-testid={`social-${l.toLowerCase()}`}>{l}</a>)}
    </span>
  );
}

export function SiteFooter({ cta = true }) {
  const { site } = useSite();
  return (
    <footer className="mx pt-24 pb-8" data-testid="site-footer">
      {cta && <div className="rule pt-10 grid grid-cols-12 gap-6">
        <div className="col-span-12 md:col-span-7">
          <p className="text-[14px] font-medium text-mute mb-4">Have something in mind?</p>
          <Link to="/contact" className="group inline-flex items-start gap-3 font-display font-semibold tracking-[-0.04em] leading-[.9]" style={{ fontSize: "clamp(2.5rem, 7vw, 6rem)" }} data-testid="footer-contact-link" data-cursor="Talk">
            <span>Let’s talk<span className="text-signal">.</span></span><ArrowUpRight className="mt-2 transition-transform duration-500 group-hover:rotate-45" size={36} />
          </Link>
        </div>
        <div className="col-span-12 md:col-span-5 flex flex-col gap-3 md:items-end md:text-right text-[15px]">
          <CopyEmail />
          <a href={telHref(site.phone)} className="ulink" data-testid="footer-phone">{site.phone}</a>
          <SocialLinks className="md:justify-end" />
        </div>
      </div>}
      <div className={`${cta ? "mt-14" : "rule pt-6"} flex flex-wrap justify-between gap-3 text-mute`}>
        <span className="meta">© {new Date().getFullYear()} {site.full_name}</span>
        <span className="meta">{site.footer?.note || "From pixels to public spaces."}</span>
        <LocalTime />
      </div>
    </footer>
  );
}

export function PageHead({ index, label, title, sub, children }) {
  return (
    <header className="mx pt-32 md:pt-40 pb-10">
      <div className="flex justify-between meta text-mute mb-8 fade-up"><span>({index}) {label}</span><span className="hidden sm:block">Nithish Prodduturi — Hyderabad</span></div>
      <h1 className="h-page" data-testid="page-title">
        {title.split("\n").map((l, i) => (
          <span key={i} className="mask"><span className="ch" style={{ animationDelay: `${0.08 + i * 0.1}s` }} dangerouslySetInnerHTML={{ __html: l }} /></span>
        ))}
      </h1>
      {sub && <p className="font-serif italic text-mute mt-6 fade-up" style={{ fontSize: "clamp(1.25rem, 2.4vw, 2rem)", animationDelay: ".35s" }}>{sub}</p>}
      {children}
    </header>
  );
}

export function useInterval(fn, ms, active) {
  const saved = useRef(fn);
  saved.current = fn;
  useEffect(() => { if (!active) return undefined; const id = setInterval(() => saved.current(), ms); return () => clearInterval(id); }, [ms, active]);
}

export function Empty({ title = "Nothing here yet", text, children }) {
  return (
    <div className="py-24 text-center" data-testid="empty-state">
      <p className="font-display text-3xl tracking-tight">{title}<span className="text-signal">.</span></p>
      {text && <p className="text-mute mt-3 max-w-md mx-auto">{text}</p>}
      {children}
    </div>
  );
}

export function useHover() {
  const [h, setH] = useState(false);
  return [h, { onMouseEnter: () => setH(true), onMouseLeave: () => setH(false) }];
}

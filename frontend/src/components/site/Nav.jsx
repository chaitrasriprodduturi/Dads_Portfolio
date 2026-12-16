import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link, NavLink, useLocation } from "react-router-dom";
import { Moon, Sun } from "lucide-react";
import { Monogram } from "./Monogram";
import { Magnetic, LocalTime, CopyEmail, SocialLinks } from "./Bits";
import { useSite } from "../../lib/api";

const DEFAULT_NAV = [{ label: "Work", path: "/work" }, { label: "About", path: "/about" }, { label: "Services", path: "/services" }];

export function useTheme() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));
  const toggle = () => {
    const next = !dark; setDark(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("np-theme", next ? "dark" : "light");
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", next ? "#101010" : "#F5F4F0");
  };
  return [dark, toggle];
}

export function Nav() {
  const { site } = useSite();
  const [dark, toggle] = useTheme();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const loc = useLocation();
  const items = (site.nav?.length ? site.nav.filter((n) => n.visible !== false && n.path !== "/recruiter") : DEFAULT_NAV);
  useEffect(() => { setOpen(false); }, [loc.pathname]);
  useEffect(() => {
    const f = () => setScrolled(window.scrollY > 40);
    window.addEventListener("scroll", f, { passive: true });
    return () => window.removeEventListener("scroll", f);
  }, []);
  useEffect(() => { document.body.style.overflow = open ? "hidden" : ""; return () => { document.body.style.overflow = ""; }; }, [open]);

  return (
    <>
      <header className={`fixed top-0 inset-x-0 z-50 mx transition-[background-color,border-color,padding] duration-500 border-b ${scrolled && !open ? "bg-paper border-line py-3" : "border-transparent py-5"}`}
        style={{ animation: "fadeUp .8s var(--ease) both" }} data-testid="site-nav">
        <div className="flex items-center justify-between">
          <Link to="/" className="flex items-center gap-3 group" aria-label="Home" data-testid="nav-logo">
            <Monogram size={34} className="transition-transform duration-500 group-hover:-rotate-6" />
            <span className="meta hidden sm:inline text-mute group-hover:text-ink transition-colors">Nithish Prodduturi</span>
          </Link>
          <nav className="hidden md:flex items-center gap-8 text-[15px] font-medium" aria-label="Primary">
            {items.map((n, i) => (
              <NavLink key={n.path} to={n.path} className="relative group" data-testid={`nav-${n.label.toLowerCase()}`}>
                {({ isActive }) => (
                  <span className="flex items-baseline gap-1">
                    <span className="meta text-[10px] text-mute">0{i + 1}</span>
                    <span className="ulink" aria-current={isActive ? "page" : undefined}>{n.label}</span>
                    {isActive && <motion.span layoutId="nav-dot" className="absolute -right-2.5 top-0 w-1.5 h-1.5 bg-signal" />}
                  </span>
                )}
              </NavLink>
            ))}
            <Magnetic><NavLink to="/contact" className="btn btn-solid !py-2.5 !px-4" data-testid="nav-lets-talk">Let’s Talk ↗</NavLink></Magnetic>
            <button onClick={toggle} aria-label="Toggle colour theme" className="w-9 h-9 grid place-items-center border border-line hover:border-ink transition-colors" data-testid="theme-toggle">
              {dark ? <Sun size={15} /> : <Moon size={15} />}
            </button>
          </nav>
          <div className="flex md:hidden items-center gap-2">
            <button onClick={toggle} aria-label="Toggle colour theme" className="w-10 h-10 grid place-items-center border border-line" data-testid="theme-toggle-mobile">{dark ? <Sun size={15} /> : <Moon size={15} />}</button>
            <button onClick={() => setOpen(!open)} className="h-10 px-3 border border-line meta" aria-expanded={open} data-testid="mobile-menu-toggle">{open ? "Close" : "Menu"}</button>
          </div>
        </div>
      </header>
      <AnimatePresence>
        {open && (
          <motion.div className="fixed inset-0 z-40 bg-paper mx pt-28 pb-8 flex flex-col md:hidden" data-testid="mobile-menu"
            initial={{ clipPath: "inset(0 0 100% 0)" }} animate={{ clipPath: "inset(0 0 0% 0)" }} exit={{ clipPath: "inset(0 0 100% 0)" }} transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}>
            <nav className="flex flex-col">
              {[...items, { label: "Let’s Talk", path: "/contact" }].map((n, i) => (
                <motion.div key={n.path} initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.15 + i * 0.06, duration: 0.6, ease: [0.16, 1, 0.3, 1] }} className="rule py-3 flex items-baseline gap-4">
                  <span className="meta text-mute">0{i + 1}</span>
                  <NavLink to={n.path} className={({ isActive }) => `font-display font-semibold tracking-[-0.04em] text-5xl ${isActive ? "text-signal" : ""}`} data-testid={`mobile-nav-${i}`}>{n.label}</NavLink>
                </motion.div>
              ))}
            </nav>
            <div className="mt-auto flex flex-col gap-3 text-[15px]"><CopyEmail /><SocialLinks /><LocalTime className="text-mute" /></div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

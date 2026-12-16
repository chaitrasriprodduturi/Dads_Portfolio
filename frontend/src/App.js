import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import Lenis from "lenis";
import { Toaster } from "sonner";
import { SiteProvider } from "./lib/api";
import { prefersReduced } from "./lib/hooks";
import { Nav } from "./components/site/Nav";
import { TransitionProvider, Cursor } from "./components/site/Transition";
import Home from "./pages/Home";

const Work = lazy(() => import("./pages/Work"));
const Category = lazy(() => import("./pages/Category"));
const Project = lazy(() => import("./pages/Project"));
const About = lazy(() => import("./pages/About"));
const Services = lazy(() => import("./pages/Services"));
const Contact = lazy(() => import("./pages/Contact"));
const NotFound = lazy(() => import("./pages/NotFound"));
const AdminApp = lazy(() => import("./admin/AdminApp"));

function useLenis() {
  useEffect(() => {
    if (prefersReduced()) return undefined;
    const lenis = new Lenis({ lerp: 0.11, smoothWheel: true });
    window.__lenis = lenis;
    let id;
    const raf = (t) => { lenis.raf(t); id = requestAnimationFrame(raf); };
    id = requestAnimationFrame(raf);
    return () => { cancelAnimationFrame(id); lenis.destroy(); window.__lenis = null; };
  }, []);
}

function PublicShell() {
  const loc = useLocation();
  useLenis();
  useEffect(() => {
    if (!sessionStorage.getItem(`scroll:${loc.pathname}${loc.search}`)) window.__lenis ? window.__lenis.scrollTo(0, { immediate: true }) : window.scrollTo(0, 0);
  }, [loc.pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] bg-ink text-paper px-3 py-2">Skip to content</a>
      <Nav />
      <Cursor />
      <motion.main id="main" key={loc.pathname} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}>
        <Suspense fallback={<div className="h-screen" />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/work" element={<Work />} />
            <Route path="/work/:slug" element={<Category />} />
            <Route path="/project/:slug" element={<Project />} />
            <Route path="/about" element={<About />} />
            <Route path="/services" element={<Services />} />
            <Route path="/recruiter" element={<Navigate to="/about" replace />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </motion.main>
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <SiteProvider>
        <TransitionProvider>
          <Toaster position="bottom-center" toastOptions={{ style: { borderRadius: 0, fontFamily: "Manrope", fontSize: 14, background: "var(--fg)", color: "var(--bg)", border: 0 } }} />
          <Routes>
            <Route path="/admin/*" element={<Suspense fallback={<div className="h-screen" />}><AdminApp /></Suspense>} />
            <Route path="/*" element={<PublicShell />} />
          </Routes>
        </TransitionProvider>
      </SiteProvider>
    </BrowserRouter>
  );
}

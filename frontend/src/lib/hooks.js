import { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import { api } from "./api";

export function useTitle(title, description) {
  useEffect(() => {
    document.title = title ? `${title} — Nithish Prodduturi` : "Nithish Prodduturi — Graphic Designer, Motion Designer & Video Editor";
    if (description) document.querySelector('meta[name="description"]')?.setAttribute("content", description);
    const c = document.getElementById("canonical");
    if (c) c.setAttribute("href", window.location.origin + window.location.pathname);
    api.post("/track", { type: "page", path: window.location.pathname }).catch(() => {});
  }, [title, description]);
}

export const isFinePointer = () => typeof window !== "undefined" && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
export const prefersReduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function useHydTime() {
  const fmt = () => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).format(new Date());
  const [t, setT] = useState(fmt());
  useEffect(() => { const id = setInterval(() => setT(fmt()), 1000); return () => clearInterval(id); }, []);
  return t;
}

export function useCopy() {
  const [copied, setCopied] = useState(false);
  const copy = useCallback(async (text, label = "Copied") => {
    try { await navigator.clipboard.writeText(text); } catch {
      const ta = document.createElement("textarea"); ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove();
    }
    setCopied(true); toast(label, { description: text });
  }, []);
  useEffect(() => { if (!copied) return undefined; const t = setTimeout(() => setCopied(false), 1800); return () => clearTimeout(t); }, [copied]);
  return [copied, copy];
}

export function useKey(handler, deps) {
  useEffect(() => {
    const h = (e) => { if (["INPUT", "TEXTAREA", "SELECT"].includes(e.target?.tagName)) return; handler(e); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

export function useScrollRestore(key, ready) {
  useEffect(() => {
    if (!ready) return undefined;
    const y = Number(sessionStorage.getItem(`scroll:${key}`) || 0);
    if (y) requestAnimationFrame(() => { window.__lenis ? window.__lenis.scrollTo(y, { immediate: true }) : window.scrollTo(0, y); });
    let t;
    const onScroll = () => { clearTimeout(t); t = setTimeout(() => sessionStorage.setItem(`scroll:${key}`, String(window.scrollY)), 120); };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { clearTimeout(t); window.removeEventListener("scroll", onScroll); };
  }, [key, ready]);
}

export function useSwipe(onLeft, onRight) {
  const [start, setStart] = useState(null);
  return {
    onPointerDown: (e) => setStart({ x: e.clientX, y: e.clientY }),
    onPointerUp: (e) => {
      if (!start) return;
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) (dx < 0 ? onLeft : onRight)();
      setStart(null);
    },
  };
}

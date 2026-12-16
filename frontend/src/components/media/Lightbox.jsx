import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight, Maximize, Minus, Plus, X } from "lucide-react";
import { useKey, useSwipe } from "../../lib/hooks";

/* items: [{src, hd, alt, caption}] */
export function Lightbox({ items, index = 0, onClose, onIndex }) {
  const [i, setI] = useState(index);
  const [z, setZ] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const drag = useRef(null);
  const root = useRef(null);
  const n = items.length;
  const go = (d) => { setI((v) => (v + d + n) % n); setZ(1); setPan({ x: 0, y: 0 }); };
  useEffect(() => { onIndex?.(i); }, [i, onIndex]);
  useEffect(() => { document.body.style.overflow = "hidden"; return () => { document.body.style.overflow = ""; }; }, []);
  useKey((e) => {
    if (e.key === "Escape") onClose();
    if (e.key === "ArrowRight") go(1);
    if (e.key === "ArrowLeft") go(-1);
    if (e.key === "+" || e.key === "=") setZ((v) => Math.min(6, v + 0.5));
    if (e.key === "-") setZ((v) => Math.max(1, v - 0.5));
  }, [n]);
  const swipe = useSwipe(() => z === 1 && go(1), () => z === 1 && go(-1));
  const it = items[i] || {};
  const zoomed = z > 1;
  const pts = useRef(new Map());
  const pinch = useRef(null);
  const onDown = (e) => {
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.current.size === 2) { const [a, b] = [...pts.current.values()]; pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), z }; drag.current = null; return; }
    swipe.onPointerDown(e); if (zoomed) drag.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
  };
  const onMove = (e) => {
    if (pts.current.has(e.pointerId)) pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && pts.current.size === 2) { const [a, b] = [...pts.current.values()]; const nz = Math.min(6, Math.max(1, pinch.current.z * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.current.d))); setZ(nz); if (nz === 1) setPan({ x: 0, y: 0 }); return; }
    if (drag.current) setPan({ x: e.clientX - drag.current.x, y: e.clientY - drag.current.y });
  };
  const onUp = (e) => { pts.current.delete(e.pointerId); if (pinch.current) { if (pts.current.size < 2) pinch.current = null; return; } drag.current = null; swipe.onPointerUp(e); };
  const wheel = (e) => setZ((v) => { const nz = Math.min(6, Math.max(1, v - e.deltaY * 0.002)); if (nz === 1) setPan({ x: 0, y: 0 }); return nz; });
  const fs = () => (document.fullscreenElement ? document.exitFullscreen() : root.current?.requestFullscreen?.());

  return createPortal(
    <motion.div ref={root} className="fixed inset-0 z-[70] bg-[#0b0b0b] text-[#F5F4F0] flex flex-col" data-lenis-prevent role="dialog" aria-modal="true" aria-label="Artwork viewer"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.35 }} data-testid="lightbox">
      <div className="flex items-center justify-between px-5 py-4 meta">
        <span className="tnum">{String(i + 1).padStart(2, "0")} / {String(n).padStart(2, "0")}</span>
        <span className="hidden sm:block truncate max-w-[40vw] text-[#bdbdbd]">{it.caption}</span>
        <div className="flex gap-1">
          <button className="w-10 h-10 grid place-items-center hover:text-signal" onClick={() => setZ((v) => Math.max(1, v - 0.75))} aria-label="Zoom out" data-testid="lightbox-zoom-out"><Minus size={16} /></button>
          <button className="w-10 h-10 grid place-items-center hover:text-signal" onClick={() => setZ((v) => Math.min(6, v + 0.75))} aria-label="Zoom in" data-testid="lightbox-zoom-in"><Plus size={16} /></button>
          <button className="w-10 h-10 grid place-items-center hover:text-signal" onClick={fs} aria-label="Full screen" data-testid="lightbox-fullscreen"><Maximize size={15} /></button>
          <button className="w-10 h-10 grid place-items-center hover:text-signal" onClick={onClose} aria-label="Close viewer" data-testid="lightbox-close"><X size={18} /></button>
        </div>
      </div>
      <div className="relative flex-1 overflow-hidden touch-none select-none" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onPointerLeave={() => { drag.current = null; }}
        onWheel={wheel} onDoubleClick={() => { setZ(zoomed ? 1 : 2.5); setPan({ x: 0, y: 0 }); }} data-cursor={zoomed ? "Drag" : "Zoom"} style={{ cursor: zoomed ? "grab" : "zoom-in" }}>
        <img key={i} src={zoomed && it.hd ? it.hd : it.src} alt={it.alt || ""} draggable={false}
          className="absolute inset-0 m-auto max-w-[calc(100%-2rem)] max-h-[calc(100%-1rem)] object-contain transition-transform duration-200 ease-out"
          style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${z})` }} />
      </div>
      {n > 1 && (
        <div className="flex justify-between items-center px-5 py-4">
          <button onClick={() => go(-1)} className="flex items-center gap-2 meta hover:text-signal" data-testid="lightbox-prev"><ChevronLeft size={16} /> Prev</button>
          <span className="meta text-[#9a9a9a] hidden sm:block">Scroll / double-click to zoom · ← → to browse</span>
          <button onClick={() => go(1)} className="flex items-center gap-2 meta hover:text-signal" data-testid="lightbox-next">Next <ChevronRight size={16} /></button>
        </div>
      )}
    </motion.div>,
    document.body,
  );
}

import { useCallback, useEffect, useRef, useState } from "react";
import { PageFlip } from "page-flip";
import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Download, Grid2x2, Maximize, Volume2, VolumeX, ZoomIn } from "lucide-react";
import { api, mediaUrl, pageUrl } from "../../lib/api";
import { useSwipe } from "../../lib/hooks";
import { Lightbox } from "./Lightbox";

let audioCtx;
function flipSound() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const len = audioCtx.sampleRate * 0.32, buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.5) * 0.5;
    const src = audioCtx.createBufferSource(), f = audioCtx.createBiquadFilter();
    f.type = "bandpass"; f.frequency.value = 1800; f.Q.value = 0.6;
    src.buffer = buf; src.connect(f).connect(audioCtx.destination); src.start();
  } catch { /* audio unavailable */ }
}

function usePdfMedia(initial) {
  const [m, setM] = useState(initial);
  useEffect(() => { setM(initial); }, [initial]);
  useEffect(() => {
    if (!m || m.pdf?.status !== "processing") return undefined;
    const t = setTimeout(() => api.get(`/media-info/${m.id}`).then((r) => setM(r.data)).catch(() => setM((x) => ({ ...x }))), 2500);
    return () => clearTimeout(t);
  }, [m]);
  return m;
}

const MODES = [["flipbook", "Flipbook"], ["slideshow", "Slideshow"], ["standard", "Standard PDF"]];

export function Reader({ media: initial, mode: initialMode = "flipbook", allowDownload, title }) {
  const m = usePdfMedia(initial);
  const n = m?.pdf?.page_count || 1;
  const ready = m?.pdf?.status === "ready" || (m?.pdf?.rendered || 0) >= n;
  const [mode, setMode] = useState(n === 1 && initialMode === "flipbook" ? "single" : initialMode);
  const [page, setPage] = useState(0);
  const [portrait, setPortrait] = useState(false);
  const [thumbs, setThumbs] = useState(false);
  const [sound, setSound] = useState(false);
  const [zoom, setZoom] = useState(null);
  const [vw, setVw] = useState(window.innerWidth);
  useEffect(() => {
    let t;
    const f = () => { clearTimeout(t); t = setTimeout(() => setVw(window.innerWidth), 250); };
    window.addEventListener("resize", f);
    document.addEventListener("fullscreenchange", f);
    return () => { clearTimeout(t); window.removeEventListener("resize", f); document.removeEventListener("fullscreenchange", f); };
  }, []);
  const host = useRef(null), root = useRef(null), pf = useRef(null), soundRef = useRef(false);
  soundRef.current = sound;
  const dims = m?.pdf?.pages?.[0] || { w: 595, h: 842 };
  const ratio = dims.h / dims.w;

  useEffect(() => {
    if (mode !== "flipbook" || !ready || !host.current) return undefined;
    const container = host.current;
    const book = document.createElement("div");
    container.appendChild(book);
    const pages = [];
    for (let i = 0; i < n; i++) {
      const d = document.createElement("div");
      d.className = "fb-page";
      d.dataset.density = i === 0 || i === n - 1 ? "hard" : "soft";
      const img = document.createElement("img");
      img.dataset.src = pageUrl(m, i); img.alt = `Page ${i + 1}`; img.draggable = false; img.decoding = "async";
      d.appendChild(img); book.appendChild(d); pages.push(d);
    }
    const load = (idx) => pages.forEach((p, i) => {
      const img = p.firstChild, dist = Math.abs(i - idx);
      if (dist <= 4 && !img.getAttribute("src")) img.src = img.dataset.src;
      else if (dist > 14 && img.getAttribute("src")) img.removeAttribute("src");
    });
    load(0);
    const availH = Math.max(260, (root.current?.clientHeight || window.innerHeight) - 150);
    const parentW = (container.parentElement?.clientWidth || window.innerWidth) - 24;
    const single = parentW < 560 || n === 1;
    const fitW = Math.floor(availH / ratio);
    const bookW = single ? Math.min(parentW, fitW) : Math.min(parentW, fitW * 2);
    const pageW = single ? bookW : Math.floor(bookW / 2);
    const pageH = Math.round(pageW * ratio);
    container.style.width = `${single ? pageW : pageW * 2}px`;
    container.style.height = `${pageH}px`;
    const flip = new PageFlip(book, {
      width: pageW, height: pageH, size: "fixed", showCover: n > 2, usePortrait: true, drawShadow: true,
      maxShadowOpacity: 0.42, flippingTime: 900, swipeDistance: 24, mobileScrollSupport: false, autoSize: false, showPageCorners: true, startPage: 0,
    });
    flip.loadFromHTML(pages);
    flip.on("flip", (e) => { setPage(e.data); load(e.data); if (soundRef.current) flipSound(); });
    setPortrait(single);
    pf.current = flip;
    return () => { try { flip.destroy(); } catch { /* noop */ } pf.current = null; container.innerHTML = ""; };
  }, [mode, ready, m?.id, n, ratio, vw]); // eslint-disable-line react-hooks/exhaustive-deps

  const goto = useCallback((i) => {
    const t = Math.max(0, Math.min(n - 1, i));
    if (mode === "flipbook" && pf.current) pf.current.flip(t); else setPage(t);
  }, [mode, n]);
  const next = () => (mode === "flipbook" && pf.current ? pf.current.flipNext() : goto(page + 1));
  const prev = () => (mode === "flipbook" && pf.current ? pf.current.flipPrev() : goto(page - 1));

  useEffect(() => {
    const h = (e) => {
      if (!root.current?.contains(document.activeElement) && document.activeElement !== document.body) return;
      if (["INPUT", "SELECT"].includes(e.target?.tagName)) return;
      if (e.key === "ArrowRight") next();
      if (e.key === "ArrowLeft") prev();
      if (e.key === "Home") goto(0);
      if (e.key === "End") goto(n - 1);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });
  const swipe = useSwipe(next, prev);
  const fs = () => (document.fullscreenElement ? document.exitFullscreen() : root.current?.requestFullscreen?.());
  if (!m) return null;

  const spread = mode === "flipbook" && !portrait && page > 0 && n > 2 && page < n - 1;
  const indicator = spread ? `${page + 1}–${Math.min(n, page + 2)}` : `${page + 1}`;
  const zoomItems = Array.from({ length: n }, (_, i) => ({ src: pageUrl(m, i), hd: pageUrl(m, i, "hd"), caption: `${title || m.title} — page ${i + 1}` }));

  return (
    <div ref={root} tabIndex={-1} className="relative bg-[#141414] text-[#F5F4F0] flex flex-col outline-none" style={{ height: "min(88vh, 980px)", minHeight: 420 }} data-testid="pdf-reader" data-lenis-prevent>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-white/10">
        <div className="flex gap-1">
          {(n > 1 ? MODES : [["single", "Artwork"], ["standard", "Standard PDF"]]).map(([k, l]) => (
            <button key={k} onClick={() => setMode(k)} className={`meta !text-[11px] px-2.5 py-1.5 border ${mode === k ? "border-signal text-signal" : "border-white/15 text-[#cfcfcf] hover:border-white/50"}`} data-testid={`reader-mode-${k}`}>{l}</button>
          ))}
        </div>
        <div className="flex items-center gap-1 text-[#e5e5e5]">
          {mode === "flipbook" && <button onClick={() => setSound(!sound)} className="w-9 h-9 grid place-items-center hover:text-signal" aria-label="Toggle page-turn sound" data-testid="reader-sound">{sound ? <Volume2 size={16} /> : <VolumeX size={16} />}</button>}
          {mode !== "standard" && <button onClick={() => setZoom(page)} className="w-9 h-9 grid place-items-center hover:text-signal" aria-label="Zoom page" data-testid="reader-zoom"><ZoomIn size={16} /></button>}
          {n > 1 && mode !== "standard" && <button onClick={() => setThumbs(!thumbs)} className="w-9 h-9 grid place-items-center hover:text-signal" aria-label="Thumbnails" data-testid="reader-thumbs"><Grid2x2 size={16} /></button>}
          {allowDownload && <a href={mediaUrl(m, "original") + "&download=1"} className="w-9 h-9 grid place-items-center hover:text-signal" aria-label="Download PDF" data-testid="reader-download"><Download size={16} /></a>}
          <button onClick={fs} className="w-9 h-9 grid place-items-center hover:text-signal" aria-label="Full screen" data-testid="reader-fullscreen"><Maximize size={15} /></button>
        </div>
      </div>

      <div className="relative flex-1 min-h-0 grid place-items-center overflow-hidden px-3 py-4" {...(mode === "slideshow" ? swipe : {})} data-cursor={mode === "flipbook" ? "Flip" : undefined}>
        {!ready && mode === "flipbook" && (
          <div className="text-center"><img src={mediaUrl(m, "preview")} alt="" className="max-h-[50vh] mx-auto opacity-60" />{m.pdf?.status === "processing" ? <p className="meta mt-4 text-[#cfcfcf]">Preparing pages · {m.pdf?.rendered || 0}/{n}</p> : <p className="meta mt-4 text-[#cfcfcf]" data-testid="flipbook-unavailable">The flipbook isn’t available right now. <button className="ulink text-white" onClick={() => setMode("standard")}>Open the standard PDF view</button></p>}</div>
        )}
        {mode === "flipbook" && ready && <div ref={host} className="mx-auto" data-testid="flipbook" />}
        {(mode === "slideshow" || mode === "single") && (
          <img key={page} src={pageUrl(m, mode === "single" ? 0 : page)} onError={(e) => { e.currentTarget.src = mediaUrl(m, "preview"); }} alt={`Page ${page + 1}`} className="max-w-full max-h-full object-contain bg-white fade-up" style={{ animationDuration: ".5s" }} onClick={() => setZoom(page)} data-cursor="Zoom" />
        )}
        {mode === "standard" && (
          <div className="w-full h-full flex flex-col">
            <iframe src={mediaUrl(m, "original")} title={title || "PDF document"} className="flex-1 w-full bg-white" />
            <a href={mediaUrl(m, "original")} target="_blank" rel="noreferrer" className="meta text-center py-2 text-[#cfcfcf] hover:text-signal">Open PDF in a new tab ↗</a>
          </div>
        )}
      </div>

      {thumbs && mode !== "standard" && (
        <div className="flex gap-2 overflow-x-auto no-scrollbar px-4 py-3 border-t border-white/10" data-testid="reader-thumb-strip">
          {Array.from({ length: n }, (_, i) => (
            <button key={i} onClick={() => goto(i)} className={`shrink-0 border ${i === page || (spread && i === page + 1) ? "border-signal" : "border-transparent"}`} aria-label={`Go to page ${i + 1}`}>
              <img src={pageUrl(m, i)} loading="lazy" alt="" className="h-20 w-auto bg-white" />
            </button>
          ))}
        </div>
      )}

      {mode !== "standard" && mode !== "single" && (
        <div className="flex items-center justify-center gap-1 sm:gap-3 px-4 py-3 border-t border-white/10 meta !text-[11px]">
          <button onClick={() => goto(0)} className="w-9 h-9 grid place-items-center hover:text-signal" aria-label="First page" data-testid="reader-first"><ChevronFirst size={16} /></button>
          <button onClick={prev} className="w-9 h-9 grid place-items-center hover:text-signal" aria-label="Previous page" data-testid="reader-prev"><ChevronLeft size={18} /></button>
          <span className="tnum min-w-[88px] text-center" data-testid="reader-page-indicator">{indicator} / {n}</span>
          <button onClick={next} className="w-9 h-9 grid place-items-center hover:text-signal" aria-label="Next page" data-testid="reader-next"><ChevronRight size={18} /></button>
          <button onClick={() => goto(n - 1)} className="w-9 h-9 grid place-items-center hover:text-signal" aria-label="Last page" data-testid="reader-last"><ChevronLast size={16} /></button>
          <form onSubmit={(e) => { e.preventDefault(); goto(Number(e.currentTarget.p.value) - 1); }} className="hidden sm:flex items-center gap-2 ml-3">
            <label htmlFor="jump" className="text-[#a3a3a3]">Go to</label>
            <input id="jump" name="p" type="number" min={1} max={n} className="w-14 bg-transparent border border-white/20 px-2 py-1 text-white" data-testid="reader-jump-input" />
          </form>
        </div>
      )}
      {zoom !== null && <Lightbox items={zoomItems} index={zoom} onClose={() => setZoom(null)} />}
    </div>
  );
}

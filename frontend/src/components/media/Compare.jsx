import { useRef, useState } from "react";
import { Maximize } from "lucide-react";
import { mediaUrl, ratioOf } from "../../lib/api";
import { Lightbox } from "./Lightbox";

export function Compare({ media, labels = [] }) {
  const stages = media.filter(Boolean);
  const [a, setA] = useState(0);
  const [b, setB] = useState(Math.max(1, stages.length - 1));
  const [pos, setPos] = useState(50);
  const [full, setFull] = useState(false);
  const box = useRef(null);
  const drag = useRef(false);
  if (stages.length < 2) return null;
  const set = (x) => { const r = box.current.getBoundingClientRect(); setPos(Math.min(100, Math.max(0, ((x - r.left) / r.width) * 100))); };
  const label = (i) => labels[i] || (i === 0 ? "Before" : i === stages.length - 1 ? "After" : `Stage ${i}`);
  return (
    <div data-testid="compare-slider">
      <div ref={box} className="relative select-none touch-none overflow-hidden bg-surface" style={{ aspectRatio: ratioOf(stages[a]) }} data-cursor="Drag"
        onPointerDown={(e) => { drag.current = true; e.currentTarget.setPointerCapture(e.pointerId); set(e.clientX); }}
        onPointerMove={(e) => drag.current && set(e.clientX)} onPointerUp={() => { drag.current = false; }}>
        <img src={mediaUrl(stages[b])} alt={label(b)} className="absolute inset-0 w-full h-full object-contain" draggable={false} />
        <img src={mediaUrl(stages[a])} alt={label(a)} className="absolute inset-0 w-full h-full object-contain" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }} draggable={false} />
        <div className="absolute inset-y-0 w-px bg-white mix-blend-difference" style={{ left: `${pos}%` }} />
        <div role="slider" tabIndex={0} aria-label="Comparison position" aria-valuenow={Math.round(pos)} aria-valuemin={0} aria-valuemax={100}
          onKeyDown={(e) => { if (e.key === "ArrowLeft") setPos((p) => Math.max(0, p - 4)); if (e.key === "ArrowRight") setPos((p) => Math.min(100, p + 4)); }}
          className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-12 h-12 rounded-full bg-signal text-white grid place-items-center meta !text-[10px]" style={{ left: `${pos}%` }} data-testid="compare-handle">⟷</div>
        <span className="absolute top-3 left-3 meta bg-black/70 text-white px-2 py-1">{label(a)}</span>
        <span className="absolute top-3 right-3 meta bg-black/70 text-white px-2 py-1">{label(b)}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2 mt-3">
        {stages.length > 2 && stages.map((_, i) => (
          <button key={i} onClick={() => (i < b ? setA(i) : setB(i))} className={`meta px-2.5 py-1.5 border ${i === a || i === b ? "border-signal text-signal" : "border-line"}`} data-testid={`compare-stage-${i}`}>{label(i)}</button>
        ))}
        <button onClick={() => setFull(true)} className="ml-auto meta flex items-center gap-2 hover:text-signal" data-testid="compare-fullscreen"><Maximize size={13} /> Inspect</button>
      </div>
      {full && <Lightbox items={stages.map((m, i) => ({ src: mediaUrl(m), hd: mediaUrl(m, "original"), caption: label(i) }))} onClose={() => setFull(false)} />}
    </div>
  );
}

export function ProcessViewer({ items, media }) {
  const stages = items.map((it) => ({ ...it, m: media[it.media_id] })).filter((s) => s.m);
  const [i, setI] = useState(stages.length - 1);
  if (!stages.length) return null;
  return (
    <div data-testid="process-viewer">
      <div className="relative bg-surface" style={{ aspectRatio: ratioOf(stages[0].m) }}>
        {stages.map((s, k) => (
          <img key={k} src={mediaUrl(s.m)} alt={s.label} loading="lazy" className="absolute inset-0 w-full h-full object-contain transition-opacity duration-700" style={{ opacity: k === i ? 1 : 0 }} />
        ))}
      </div>
      <div className="mt-5 grid gap-3" style={{ gridTemplateColumns: `repeat(${stages.length}, minmax(0,1fr))` }}>
        {stages.map((s, k) => (
          <button key={k} onClick={() => setI(k)} className="text-left group" data-testid={`process-stage-${k}`}>
            <span className={`block h-[2px] transition-colors duration-500 ${k <= i ? "bg-signal" : "bg-line"}`} />
            <span className={`meta block mt-2 ${k === i ? "text-ink" : "text-mute"}`}>{String(k + 1).padStart(2, "0")} {s.label}</span>
          </button>
        ))}
      </div>
      <input type="range" min={0} max={stages.length - 1} value={i} onChange={(e) => setI(Number(e.target.value))} className="w-full mt-3 accent-[#FF4D00]" aria-label="Process stage" />
    </div>
  );
}
